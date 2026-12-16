-- =====================================================================
-- 택체크 (TagCheck) DB 스키마 · Supabase(PostgreSQL)
-- Supabase 대시보드 → SQL Editor 에 통째로 붙여넣고 실행 (여러 번 실행해도 안전)
-- =====================================================================

-- ---------- 1. 회원 프로필 (auth.users 는 Supabase 가 관리) ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  nickname    text not null check (char_length(nickname) between 2 and 20),
  created_at  timestamptz not null default now()
);

-- ---------- 2. 모델 (플랫폼이 달라도 같은 상품을 묶는 단위) ----------
create table if not exists public.models (
  id          bigint generated always as identity primary key,
  is_demo     boolean not null default false,       -- 시뮬레이터가 만든 가상 데이터
  brand       text not null,
  model_name  text not null,
  style_code  text unique,                 -- 품번 예: DM-SH01-BLK (가상)
  category    text not null,
  created_at  timestamptz not null default now()
);

-- ---------- 3. 상품 (플랫폼별 판매 상품) ----------
create table if not exists public.products (
  id             bigint generated always as identity primary key,
  is_demo        boolean not null default false,    -- 시뮬레이터가 만든 가상 데이터
  platform       text not null,             -- 쇼핑몰 이름 (지금은 데모몰A/B/C)
  external_id    text not null,             -- 쇼핑몰 상품번호
  model_id       bigint references public.models(id) on delete set null,
  name           text not null,
  brand          text not null,
  category       text not null check (category in ('shoes','top','bottom','outer','etc')),
  list_price     integer not null check (list_price > 0),   -- 정가
  current_price  integer not null check (current_price > 0),-- 현재가
  image_url      text,
  product_url    text not null,
  is_soldout     boolean not null default false,
  first_seen_at  timestamptz not null default now(),
  last_seen_at   timestamptz not null default now(),
  unique (platform, external_id)
);
create index if not exists products_category_idx on public.products (category);
create index if not exists products_brand_idx    on public.products (brand);
create index if not exists products_model_idx    on public.products (model_id);

-- ---------- 4. 가격 기록 (상품 × 날짜 = 1행, 그날의 최저 판매가) ----------
create table if not exists public.price_history (
  product_id      bigint not null references public.products(id) on delete cascade,
  collected_date  date   not null,
  sale_price      integer not null,
  list_price      integer not null,
  is_soldout      boolean not null default false,
  coupon_price    integer,                          -- 누구나 받을 수 있는 쿠폰 적용가 (없으면 null)
  collected_at    timestamptz not null default now(),
  primary key (product_id, collected_date)
);

-- ---------- 5. 상품 통계 (수집 후 refresh_product_stats() 로 갱신) ----------
create table if not exists public.product_stats (
  product_id            bigint primary key references public.products(id) on delete cascade,
  all_time_low          integer not null,
  all_time_low_date     date    not null,
  is_new_low            boolean not null default false,  -- 이번 갱신에서 최저가가 새로 내려갔는가
  base_price            integer not null,                -- 기준 가격 (할인 직전 20일 실효 최저가, 04_시스템설계.md 4절)
  display_discount      numeric(5,4) not null,           -- 표시 할인율 0~1
  real_discount         numeric(5,4) not null,           -- 실질 할인율
  list_price_day_ratio  numeric(5,4) not null,           -- 정가 판매일 비율
  days_collected        integer not null,
  first_collected_date  date    not null,
  trust_grade           text not null check (trust_grade in ('real','normal','inflated','insufficient')),
  ai_summary            text,
  ai_summary_at         timestamptz,
  median_90             integer,                         -- 최근 90일 지불가 중앙값
  real_discount_median  numeric(5,4),                    -- 90일 중앙값 대비 할인율
  pct_rank_90           numeric(5,4),                    -- 90일 가격 중 지금 위치 (0 = 가장 쌈)
  raised_before_sale    boolean not null default false,  -- 할인 직전 35일 안에 가격을 올렸다가 내림
  raised_peak           integer,                         -- 할인 직전 35일의 최고 지불가
  ref_source            text,                            -- 기준가 출처: effective(연속 3일 유효 최저가) | p5(폴백) | before_raise(올리기 전 가격)
  pay_price             integer,                         -- 지금 실제로 내는 돈 (쿠폰가가 있으면 쿠폰가)
  coupon_price          integer,                         -- 지금 쿠폰가
  updated_at            timestamptz not null default now()
);
create index if not exists stats_grade_idx on public.product_stats (trust_grade);

-- ---------- 6. 찜 ----------
create table if not exists public.wishlists (
  user_id        uuid   not null references auth.users(id) on delete cascade,
  product_id     bigint not null references public.products(id) on delete cascade,
  price_at_wish  integer not null,
  created_at     timestamptz not null default now(),
  primary key (user_id, product_id)
);

-- ---------- 7. 관심 상품 (목표가 알림) ----------
create table if not exists public.watchlists (
  id             bigint generated always as identity primary key,
  user_id        uuid   not null references auth.users(id) on delete cascade,
  product_id     bigint not null references public.products(id) on delete cascade,
  target_price   integer not null check (target_price > 0),
  notify_target  boolean not null default true,   -- 목표가 이하
  notify_low     boolean not null default true,   -- 역대 최저가 갱신
  created_at     timestamptz not null default now(),
  unique (user_id, product_id)
);

-- ---------- 8. 알림 ----------
create table if not exists public.notifications (
  id          bigint generated always as identity primary key,
  user_id     uuid   not null references auth.users(id) on delete cascade,
  product_id  bigint not null references public.products(id) on delete cascade,
  type        text   not null check (type in ('target_price','all_time_low')),
  message     text   not null,
  price       integer not null,
  is_read     boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists noti_user_idx on public.notifications (user_id, is_read, created_at desc);

-- ---------- 9. 수집 실행 기록 ----------
create table if not exists public.crawl_runs (
  id             bigint generated always as identity primary key,
  platform       text not null,
  started_at     timestamptz not null default now(),
  finished_at    timestamptz,
  status         text not null default 'running' check (status in ('running','success','failed')),
  product_count  integer not null default 0,
  error          text
);

-- 예전 버전의 schema.sql 로 이미 만든 테이블에도 새 열을 붙인다
alter table public.models   add column if not exists is_demo boolean not null default false;
alter table public.products add column if not exists is_demo boolean not null default false;
alter table public.price_history add column if not exists coupon_price integer;
alter table public.product_stats add column if not exists median_90 integer;
alter table public.product_stats add column if not exists real_discount_median numeric(5,4);
alter table public.product_stats add column if not exists pct_rank_90 numeric(5,4);
alter table public.product_stats add column if not exists raised_before_sale boolean not null default false;
alter table public.product_stats add column if not exists raised_peak integer;
alter table public.product_stats add column if not exists ref_source text;
alter table public.product_stats add column if not exists pay_price integer;
alter table public.product_stats add column if not exists coupon_price integer;

-- =====================================================================
-- 목록 화면용 뷰 (상품 + 통계)
-- =====================================================================
create or replace view public.product_list
with (security_invoker = true) as
select p.id, p.platform, p.name, p.brand, p.category, p.list_price, p.current_price,
       p.image_url, p.product_url, p.is_soldout, p.model_id,
       s.all_time_low, s.all_time_low_date, s.base_price,
       s.display_discount, s.real_discount, s.list_price_day_ratio,
       s.days_collected, s.first_collected_date, s.trust_grade, s.ai_summary,
       (coalesce(s.pay_price, p.current_price) <= s.all_time_low) as is_all_time_low,
       p.is_demo,
       s.median_90, s.real_discount_median, s.pct_rank_90, s.raised_before_sale, s.raised_peak,
       s.ref_source, s.pay_price, s.coupon_price
from public.products p
join public.product_stats s on s.product_id = p.id;

-- =====================================================================
-- 통계 계산 함수 (계산식: docs/04_시스템설계.md 4절)
-- =====================================================================
create or replace function public.refresh_product_stats()
returns void language sql security definer set search_path = public as $$
  -- 지불가(pay) = 쿠폰가가 있으면 쿠폰가, 없으면 판매가. 버킷(bk) = 지불가를 1,000원 단위로 반올림
  with hh as (
    select h.product_id, h.collected_date as d, h.sale_price, h.list_price, h.coupon_price,
           coalesce(h.coupon_price, h.sale_price) as pay,
           (round(coalesce(h.coupon_price, h.sale_price) / 1000.0) * 1000)::int as bk,
           max(h.collected_date) over (partition by h.product_id) as ld
    from price_history h
  ),
  runs as (       -- 같은 1,000원 단위 가격이 끊기지 않고 이어진 구간
    select product_id, bk, min(d) as rs, max(d) as re
    from (select product_id, d, bk,
                 d - (row_number() over (partition by product_id, bk order by d))::int as grp
          from hh) x
    group by product_id, bk, grp
  ),
  cur as (        -- 마지막 기록일의 값, 지금 가격이 시작된 날(run_start)
    select h.product_id, h.sale_price as cur_sale, h.list_price as cur_list, h.coupon_price as cur_coupon,
           h.pay as cur_pay, r.rs as run_start
    from hh h
    join runs r on r.product_id = h.product_id and r.bk = h.bk and h.d between r.rs and r.re
    where h.d = h.ld
  ),
  agg as (
    select product_id,
           min(pay)                                                              as atl,
           count(*)                                                              as days,
           min(d)                                                                as first_date,
           (count(*) filter (where sale_price >= list_price * 0.98))::numeric / count(*) as lp_ratio,
           percentile_cont(0.5)  within group (order by pay) filter (where d > ld - 90) as med90,
           percentile_cont(0.05) within group (order by pay) filter (where d > ld - 90) as p5_90
    from hh group by product_id
  ),
  rank90 as (     -- 최근 90일 가격 중 지금보다 싼 날의 비율
    select h.product_id, (count(*) filter (where h.pay < c.cur_pay))::numeric / count(*) as pct
    from hh h join cur c on c.product_id = h.product_id
    where h.d > h.ld - 90
    group by h.product_id
  ),
  eff as (        -- 기준가: 지금 가격이 시작되기 직전 20일 중 연속 3일 이상 유지된 가격의 최저 (1,000원 단위)
    select c.product_id,
           min(r.bk) filter (where least(r.re, c.run_start - 1) - greatest(r.rs, c.run_start - 20) + 1 >= 3) as eff_low
    from cur c join runs r on r.product_id = c.product_id
    where r.re >= c.run_start - 20 and r.rs <= c.run_start - 1
    group by c.product_id
  ),
  peak as (       -- 지금 가격이 시작되기 직전 35일의 최고 지불가 (미리 올려두기 확인용)
    select c.product_id, max(h.pay) as peak35
    from cur c join hh h on h.product_id = c.product_id and h.d between c.run_start - 35 and c.run_start - 1
    group by c.product_id
  ),
  before as (     -- 올리기 전 가격: 지금 가격이 시작되기 36~90일 전의 중앙값과 상위 25% 가격
    select c.product_id,
           percentile_cont(0.5)  within group (order by h.pay) as med_before,
           percentile_cont(0.75) within group (order by h.pay) as p75_before,
           count(*) as n_before
    from cur c join hh h on h.product_id = c.product_id and h.d between c.run_start - 90 and c.run_start - 36
    group by c.product_id
  ),
  usual as (      -- 평소 가격: 지금 가격이 시작되기 36일 전까지 가장 많은 날 팔린 가격 (1,000원 단위)
    select c.product_id, mode() within group (order by h.bk) as usual_bk
    from cur c join hh h on h.product_id = c.product_id and h.d <= c.run_start - 36
    group by c.product_id
  ),
  atl_date as (
    select distinct on (h.product_id) h.product_id, h.d
    from hh h join agg a on a.product_id = h.product_id and h.pay = a.atl
    order by h.product_id, h.d desc
  ),
  calc as (
    select c.product_id, a.atl, ad.d as atl_date, a.days, a.first_date, a.lp_ratio,
           c.cur_sale, c.cur_list, c.cur_coupon, c.cur_pay,
           round(a.med90)::int                                        as med90,
           coalesce(e.eff_low, round(a.p5_90)::int, c.cur_pay)        as ref20,
           case when e.eff_low is not null then 'effective' else 'p5' end as ref_source,
           coalesce(r9.pct, 0)                                        as pct,
           pk.peak35, b.med_before, b.p75_before, coalesce(b.n_before, 0) as n_before, u.usual_bk,
           greatest(0, (c.cur_list - c.cur_sale)::numeric / c.cur_list) as disp
    from cur c
    join agg a       on a.product_id = c.product_id
    join atl_date ad on ad.product_id = c.product_id
    left join eff e     on e.product_id = c.product_id
    left join rank90 r9 on r9.product_id = c.product_id
    left join peak pk   on pk.product_id = c.product_id
    left join before b  on b.product_id = c.product_id
    left join usual u   on u.product_id = c.product_id
  ),
  calc1 as (      -- 미리 올려두기: 직전 35일 최고가가 그전에 자주 팔리던 가격(상위 25%)보다도 15% 이상 높았고,
                  -- 지금은 올리기 전 가격(중앙값) 근처로 돌아옴. 정직형의 정가처럼 전에도 팔리던 가격은 걸리지 않는다.
                  -- 또 최고가가 평소 가격(가장 많은 날 팔린 가격)보다도 15% 이상 높아야 한다.
                  -- 긴 할인 기간 뒤 원래 정가로 돌아온 것을 "올렸다"로 잘못 보지 않게 한다
    select calc.*,
           coalesce(n_before >= 10 and peak35 >= p75_before * 1.15 and cur_pay <= med_before * 1.05
                    and peak35 >= usual_bk * 1.15, false) as raised
    from calc
  ),
  calc1b as (     -- 미리 올려두기가 보이면 기준가를 올리기 전 가격으로 바꾼다 (20일 기준의 빈틈을 막는다)
    select calc1.*,
           case when raised then (round(med_before / 1000.0) * 1000)::int else ref20 end as ref,
           case when raised then 'before_raise' else ref_source end as ref_src
    from calc1
  ),
  calc2 as (
    select calc1b.*,
           greatest(-1, least(1, (ref - cur_pay)::numeric / ref))     as real20,
           greatest(-1, least(1, (med90 - cur_pay)::numeric / med90)) as real_med
    from calc1b
  )
  insert into product_stats as ps (product_id, all_time_low, all_time_low_date, is_new_low, base_price,
         display_discount, real_discount, list_price_day_ratio, days_collected, first_collected_date,
         trust_grade, median_90, real_discount_median, pct_rank_90, raised_before_sale, raised_peak,
         ref_source, pay_price, coupon_price, updated_at)
  -- 할인 없음 = 쇼핑몰이 할인을 표시하지 않았고(판매가가 정가의 99% 이상) 쿠폰도 없음.
  -- 판정할 할인이 없으므로 "진짜 할인"이 될 수 없고, 실제 할인율도 0% 위로는 잡지 않는다
  -- (기록이 짧아 미리 올려두기를 못 잡은 상품이, 할인이 끝난 뒤에도 올려 둔 가격과 비교되는 것을 막는다)
  select product_id, atl, atl_date, false, ref, disp,
         case when cur_sale >= cur_list * 0.99 and cur_coupon is null then least(real20, 0) else real20 end,
         lp_ratio, days, first_date,
         case
           when days < 7 then 'insufficient'
           when raised and disp >= 0.10 then 'inflated'                           -- 미리 올려두고 할인 표시
           when disp >= 0.30 and lp_ratio < 0.10 and real20 < 0.05 then 'inflated' -- 정가 부풀리기
           when cur_sale >= cur_list * 0.99 and cur_coupon is null then 'normal'  -- 할인 없음
           when real20 >= 0.10 or (cur_pay <= atl * 1.02 and real20 >= 0.03) then 'real'
           else 'normal'
         end,
         med90, real_med, pct, raised, peak35, ref_src, cur_pay, cur_coupon, now()
  from calc2
  on conflict (product_id) do update set
    is_new_low           = excluded.all_time_low < ps.all_time_low,
    all_time_low         = excluded.all_time_low,
    all_time_low_date    = excluded.all_time_low_date,
    base_price           = excluded.base_price,
    display_discount     = excluded.display_discount,
    real_discount        = excluded.real_discount,
    list_price_day_ratio = excluded.list_price_day_ratio,
    days_collected       = excluded.days_collected,
    first_collected_date = excluded.first_collected_date,
    trust_grade          = excluded.trust_grade,
    median_90            = excluded.median_90,
    real_discount_median = excluded.real_discount_median,
    pct_rank_90          = excluded.pct_rank_90,
    raised_before_sale   = excluded.raised_before_sale,
    raised_peak          = excluded.raised_peak,
    ref_source           = excluded.ref_source,
    pay_price            = excluded.pay_price,
    coupon_price         = excluded.coupon_price,
    updated_at           = now();
$$;

-- =====================================================================
-- 알림 생성 함수 (수집 + 통계 갱신 직후 호출, 같은 알림은 24시간에 1번)
-- =====================================================================
create or replace function public.generate_notifications()
returns integer language plpgsql security definer set search_path = public as $$
declare n1 integer; n2 integer;
begin
  insert into notifications (user_id, product_id, type, message, price)
  select w.user_id, p.id, 'target_price',
         format('%s 가격이 %s원으로 내려가 목표가 %s원 이하가 되었어요', p.name,
                to_char(coalesce(s.pay_price, p.current_price), 'FM999,999,999'), to_char(w.target_price, 'FM999,999,999')),
         coalesce(s.pay_price, p.current_price)
  from watchlists w join products p on p.id = w.product_id
  left join product_stats s on s.product_id = p.id
  where w.notify_target and not p.is_soldout and coalesce(s.pay_price, p.current_price) <= w.target_price
    and not exists (select 1 from notifications n
                    where n.user_id = w.user_id and n.product_id = p.id
                      and n.type = 'target_price' and n.created_at > now() - interval '24 hours');
  get diagnostics n1 = row_count;

  insert into notifications (user_id, product_id, type, message, price)
  select w.user_id, p.id, 'all_time_low',
         format('%s 가격이 역대 최저가 %s원을 기록했어요', p.name, to_char(s.all_time_low, 'FM999,999,999')),
         s.all_time_low
  from watchlists w
  join products p      on p.id = w.product_id
  join product_stats s on s.product_id = p.id
  where w.notify_low and s.is_new_low
    and not exists (select 1 from notifications n
                    where n.user_id = w.user_id and n.product_id = p.id
                      and n.type = 'all_time_low' and n.created_at > now() - interval '24 hours');
  get diagnostics n2 = row_count;
  return n1 + n2;
end $$;

-- 회원가입 시 프로필 자동 생성 (닉네임은 가입 폼의 metadata 에서)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, nickname)
  values (new.id, coalesce(
    nullif(left(trim(new.raw_user_meta_data->>'nickname'), 20), ''),
    case when char_length(split_part(new.email, '@', 1)) between 2 and 20 then split_part(new.email, '@', 1) end,
    'user_' || left(new.id::text, 8)));   -- 닉네임 규칙(2~20자)에 맞지 않으면 기본값
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- =====================================================================
-- 행 수준 보안 (RLS)
-- =====================================================================
alter table public.profiles      enable row level security;
alter table public.models        enable row level security;
alter table public.products      enable row level security;
alter table public.price_history enable row level security;
alter table public.product_stats enable row level security;
alter table public.wishlists     enable row level security;
alter table public.watchlists    enable row level security;
alter table public.notifications enable row level security;
alter table public.crawl_runs    enable row level security;

-- 상품 데이터: 누구나 읽기 (쓰기는 service_role 키를 쓰는 수집기만, RLS 우회)
drop policy if exists "public read" on public.models;
create policy "public read" on public.models        for select using (true);
drop policy if exists "public read" on public.products;
create policy "public read" on public.products      for select using (true);
drop policy if exists "public read" on public.price_history;
create policy "public read" on public.price_history for select using (true);
drop policy if exists "public read" on public.product_stats;
create policy "public read" on public.product_stats for select using (true);

-- 내 데이터만
drop policy if exists "own profile" on public.profiles;
create policy "own profile"  on public.profiles for select using (id = auth.uid());
drop policy if exists "own profile u" on public.profiles;
create policy "own profile u" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "own wish" on public.wishlists;
create policy "own wish"   on public.wishlists  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "own watch" on public.watchlists;
create policy "own watch"  on public.watchlists for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "own noti r" on public.notifications;
create policy "own noti r" on public.notifications for select using (user_id = auth.uid());
drop policy if exists "own noti u" on public.notifications;
create policy "own noti u" on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 실시간 알림 구독
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
