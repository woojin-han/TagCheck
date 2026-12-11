-- =====================================================================
-- 002_simulator.sql : 가격 시뮬레이터 (schema.sql 다음에 실행, 여러 번 실행해도 안전)
--
--   select sim_seed(90, true);  -- 데모 데이터를 지우고 과거 90일치 기록과 함께 새로 만든다
--   select sim_seed(1, true);   -- 과거 기록 없이 오늘 하루치만 만들고 시작한다
--   select sim_tick();          -- 마지막 기록일 다음 날부터 오늘(한국 날짜)까지 가격을 채운다
--                                  매일 자동 실행은 006_cron.sql 이 등록한다
--
-- 판매자 유형(시나리오) 6가지. 가격은 실제 날짜로 정해지므로 언제 실행해도 같은 날은 같은 값이 나온다.
--   real      정직형      : 평소엔 정가. 40~69일마다 8~17일 세일(정가의 72~85%), 시즌오프(1·2·7·8월)와
--                           블랙프라이데이·연말(11/20~11/30, 12/20~12/31)엔 더 깊게
--   inflated  뻥튀기형    : 정가를 시장가의 2~3배로 적고, 실제로는 늘 시장가 ±3%에 판다 (2주마다 조금 바뀜)
--   sawtooth  톱니형      : 80~109일 주기. 21~30일 동안 가격을 30~50% 올렸다가(미리 올려두기)
--                           원래 가격으로 되돌리며 "할인"이라고 표시한다 (10~15일)
--   coupon    쿠폰 중첩형 : 표시 할인은 3~8%뿐이지만, 주기의 35% 동안 쿠폰으로 15~20% 더 싸진다
--   steady    보통        : 정가의 96.5~98.5%에서 1주마다 조금씩 흔들린다
--   flash     타임세일    : 평소엔 정가. 25일마다 이틀 동안만 35~45% 특가 (유효 최저가에서는 빠진다)
--
-- 모든 상품, 브랜드, 쇼핑몰 이름은 가상이다. 실제 쇼핑몰의 가격이 아니다.
-- =====================================================================

-- ---------- 1. 시뮬레이터 상태와 상품별 설정 (웹에서는 접근 불가: RLS 켜고 정책 없음) ----------
create table if not exists public.sim_state (
  id        int primary key default 1 check (id = 1),
  anchor    date not null,                 -- sim_seed 를 실행한 날
  last_date date not null,                 -- 가격을 마지막으로 만든 날
  seeded_at timestamptz not null default now()
);
create table if not exists public.sim_products (
  product_id bigint primary key references public.products(id) on delete cascade,
  scn        text not null,
  seed       int  not null,
  market     int  not null,                -- 이 모델이 실제로 팔리는 가격
  true_model_id bigint references public.models(id) on delete cascade  -- 정답 모델 (AI 정규화 정확도 채점용)
);
alter table public.sim_products drop constraint if exists sim_products_scn_check;
alter table public.sim_products add constraint sim_products_scn_check
  check (scn in ('real','inflated','sawtooth','coupon','steady','flash'));
alter table public.sim_state    enable row level security;
alter table public.sim_products enable row level security;

-- 관리자 목록: 웹에서 "AI 품번 정규화"를 쓸 수 있는 사용자.
-- 추가는 SQL Editor 에서만 한다:  insert into app_admins (user_id) select id from auth.users where email = '내 이메일';
create table if not exists public.app_admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;
drop policy if exists "own admin row" on public.app_admins;
create policy "own admin row" on public.app_admins for select using (user_id = auth.uid());

-- 예전 버전 함수 정리 (하루 지나기는 매일 자동 갱신으로 바뀌었다)
drop function if exists public.sim_next_day();
drop function if exists public.sim_sale_price(text, int, int, int, int);

-- ---------- 2. 같은 입력이면 같은 값이 나오는 난수 (0 이상 1 미만) ----------
create or replace function public.sim_noise(a bigint, b bigint)
returns numeric language sql immutable as $$
  select (abs(hashtext(a::text || ':' || b::text)::bigint) % 10000) / 10000.0
$$;

-- 음수에도 0..m-1 을 돌려주는 나머지
create or replace function public.sim_mod(a int, m int)
returns int language sql immutable as $$ select ((a % m) + m) % m $$;

-- ---------- 3. 그날의 가격: 판매가, 정가, 쿠폰가 ----------
create or replace function public.sim_price(p_scn text, p_seed int, p_date date, p_market int,
                                            out sale int, out list int, out coupon int)
language plpgsql immutable as $$
declare
  t   int := p_date - date '2026-01-01';
  m   int := extract(month from p_date)::int;
  dom int := extract(day from p_date)::int;
  c int; ph int; pos int; r numeric; up int;
begin
  coupon := null;
  if p_scn = 'real' then
    list := p_market;
    c := 40 + p_seed % 30;  ph := floor(sim_noise(p_seed, 11) * c)::int;  pos := sim_mod(t + ph, c);
    r := 1.0;
    if pos < 8 + p_seed % 10 then r := 0.72 + 0.13 * sim_noise(p_seed, 12); end if;                -- 정기 세일
    if m in (1, 2, 7, 8) and dom >= 10 then r := least(r, 0.60 + 0.10 * sim_noise(p_seed, 13)); end if; -- 시즌오프
    if m in (11, 12) and dom >= 20 then r := least(r, 0.75 + 0.05 * sim_noise(p_seed, 14)); end if;     -- 블프·연말
    sale := round(list * r / 100) * 100;

  elsif p_scn = 'inflated' then
    list := round(p_market * (2.0 + sim_noise(p_seed, 5)) / 1000) * 1000;
    sale := round(p_market * (0.97 + 0.06 * sim_noise(p_seed, floor(t / 14.0)::int)) / 100) * 100;

  elsif p_scn = 'sawtooth' then
    c := 80 + p_seed % 30;  ph := floor(sim_noise(p_seed, 11) * c)::int;  pos := sim_mod(t + ph, c);
    up := round(p_market * (1.30 + 0.20 * sim_noise(p_seed, 16)) / 1000) * 1000;
    if pos < 21 + p_seed % 10 then                       -- 미리 올려두기
      sale := up;  list := up;
    elsif pos < 21 + p_seed % 10 + 10 + p_seed % 6 then  -- 원래 가격으로 되돌리며 "할인" 표시
      sale := p_market;  list := up;
    else
      sale := p_market;  list := p_market;
    end if;

  elsif p_scn = 'coupon' then
    list := round(p_market * (1.05 + 0.10 * sim_noise(p_seed, 5)) / 1000) * 1000;
    sale := round(list * (0.92 + 0.05 * sim_noise(p_seed, 17)) / 100) * 100;
    c := 30 + p_seed % 15;  ph := floor(sim_noise(p_seed, 11) * c)::int;  pos := sim_mod(t + ph, c);
    if pos < floor(c * 0.35) then coupon := round(sale * (0.80 + 0.05 * sim_noise(p_seed, 18)) / 100) * 100; end if;

  elsif p_scn = 'steady' then
    list := round(p_market * (1.0 + 0.1 * sim_noise(p_seed, 5)) / 1000) * 1000;
    sale := round(list * (0.965 + 0.02 * sim_noise(p_seed, floor(t / 7.0)::int)) / 100) * 100;

  else -- flash
    list := p_market;
    ph := floor(sim_noise(p_seed, 11) * 25)::int;
    pos := sim_mod(t + ph, 25);
    c := floor(sim_noise(p_seed, 1000 + floor((t + ph) / 25.0)::int) * 23)::int;   -- 이번 25일 안의 특가 시작일
    if pos in (c, c + 1) then sale := round(list * (0.55 + 0.10 * sim_noise(p_seed, 15)) / 100) * 100;
    else sale := list; end if;
  end if;
end $$;

-- ---------- 4. 데모 데이터 만들기 ----------
create or replace function public.sim_seed(p_days int default 90, p_reset boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_models int; v_products int; v_rows int;
begin
  if p_days < 1 or p_days > 365 then
    raise exception 'p_days 는 1~365 사이로 넣어 주세요';
  end if;
  if exists (select 1 from products where is_demo) then
    if not p_reset then
      return '이미 데모 데이터가 있습니다. 처음부터 다시 만들려면: select sim_seed(90, true);';
    end if;
    delete from products where is_demo;          -- 가격 기록, 통계, 찜, 관심 상품, 알림도 함께 지워진다
    delete from models   where is_demo;
    delete from sim_state where id = 1;
  end if;

  -- (1) 모델: 품목 23종 x 색 3가지 = 69개
  create temp table _sim_models on commit drop as
  with stems(idx, cat, ko, en, code, lo, hi, brands) as (values
    ( 1,'shoes','에어 러너','Air Runner','SH01', 89000,159000, array['STRIDEON','KICKLAB','TRAILHAUS']),
    ( 2,'shoes','클라우드 스니커','Cloud Sneaker','SH02', 99000,179000, array['KICKLAB','TRAILHAUS','STRIDEON']),
    ( 3,'shoes','트레일 하이커','Trail Hiker','SH03',119000,219000, array['TRAILHAUS','STRIDEON','KICKLAB']),
    ( 4,'shoes','코트 클래식','Court Classic','SH04', 79000,139000, array['STRIDEON','TRAILHAUS','KICKLAB']),
    ( 5,'shoes','캔버스 로우','Canvas Low','SH05', 59000,109000, array['KICKLAB','STRIDEON','TRAILHAUS']),
    ( 6,'shoes','칠 슬라이드','Chill Slide','SH06', 39000, 79000, array['TRAILHAUS','KICKLAB','STRIDEON']),
    ( 7,'top','오버핏 후드','Oversized Hoodie','TP01', 49000, 99000, array['BASIC FIT','MODERNE','LINENCO']),
    ( 8,'top','케이블 니트','Cable Knit','TP02', 69000,129000, array['MODERNE','LINENCO','BASIC FIT']),
    ( 9,'top','헤비 코튼 티','Heavy Cotton Tee','TP03', 29000, 59000, array['BASIC FIT','LINENCO','MODERNE']),
    (10,'top','옥스포드 셔츠','Oxford Shirt','TP04', 59000,109000, array['LINENCO','MODERNE','BASIC FIT']),
    (11,'top','기모 맨투맨','Fleece Sweatshirt','TP05', 45000, 89000, array['BASIC FIT','MODERNE','LINENCO']),
    (12,'top','스트라이프 롱슬리브','Stripe Long Sleeve','TP06', 39000, 79000, array['MODERNE','BASIC FIT','LINENCO']),
    (13,'bottom','와이드 데님','Wide Denim','BT01', 59000,119000, array['DENIMLAB','SLACKS ROOM','BASIC FIT']),
    (14,'bottom','원턱 슬랙스','One-tuck Slacks','BT02', 69000,129000, array['SLACKS ROOM','DENIMLAB','MODERNE']),
    (15,'bottom','카고 팬츠','Cargo Pants','BT03', 55000,109000, array['DENIMLAB','BASIC FIT','SLACKS ROOM']),
    (16,'bottom','조거 스웨트팬츠','Jogger Sweatpants','BT04', 39000, 79000, array['BASIC FIT','DENIMLAB','SLACKS ROOM']),
    (17,'bottom','코듀로이 팬츠','Corduroy Pants','BT05', 59000,109000, array['SLACKS ROOM','MODERNE','DENIMLAB']),
    (18,'outer','구스다운 숏패딩','Goose Down Short Puffer','OT01',189000,389000, array['NORTHLINE','PEAK&PINE','ATELIER K']),
    (19,'outer','캐시미어 코트','Cashmere Coat','OT02',289000,489000, array['ATELIER K','NORTHLINE','PEAK&PINE']),
    (20,'outer','윈드브레이커','Windbreaker','OT03', 89000,169000, array['PEAK&PINE','ATELIER K','NORTHLINE']),
    (21,'outer','울 블루종','Wool Blouson','OT04',149000,289000, array['ATELIER K','PEAK&PINE','NORTHLINE']),
    (22,'outer','플리스 자켓','Fleece Jacket','OT05', 79000,149000, array['NORTHLINE','ATELIER K','PEAK&PINE']),
    (23,'outer','트렌치 코트','Trench Coat','OT06',169000,329000, array['PEAK&PINE','NORTHLINE','ATELIER K'])
  ),
  colors(cidx, ko, en, code) as (values
    (1,'블랙','Black','BLK'),(2,'화이트','White','WHT'),(3,'네이비','Navy','NVY'),
    (4,'그레이','Grey','GRY'),(5,'베이지','Beige','BGE'),(6,'카키','Khaki','KHK')
  )
  select row_number() over (order by s.idx, c.cidx)::int as mid,
         s.cat, s.ko as stem_ko, s.en as stem_en, c.ko as col_ko, c.en as col_en,
         s.brands[1 + (s.idx + c.cidx) % 3] as brand,
         'DM-' || s.code || '-' || c.code    as style_code,
         (round((s.lo + sim_noise(s.idx * 10 + c.cidx, 7) * (s.hi - s.lo)) / 1000) * 1000)::int as market
  from stems s join colors c on (s.idx + c.cidx) % 2 = 0;

  insert into models (brand, model_name, style_code, category, is_demo)
  select brand, stem_ko || ' ' || col_ko, style_code, cat, true from _sim_models;
  get diagnostics v_models = row_count;

  -- (2) 상품: 모델마다 가상 쇼핑몰 2~3곳, 상품마다 판매자 유형 하나
  create temp table _sim_products on commit drop as
  select x.*,
         case when x.r < 0.30 then 'real'   when x.r < 0.50 then 'inflated'
              when x.r < 0.62 then 'sawtooth' when x.r < 0.72 then 'coupon'
              when x.r < 0.90 then 'steady' else 'flash' end as scn
  from (
    select m.mid, k.k as pk, m.mid * 10 + k.k as seed, m.brand, m.cat, m.stem_ko, m.stem_en,
           m.col_ko, m.col_en, m.style_code, m.market, sim_noise(m.mid * 10 + k.k, 99) as r
    from _sim_models m cross join (values (1),(2),(3)) as k(k)
    where k.k = (m.mid % 3) + 1 or k.k = ((m.mid + 1) % 3) + 1 or sim_noise(m.mid, k.k) < 0.4
  ) x;

  -- 쇼핑몰마다 상품명 표기가 다르다. 데모몰C는 품번이 없어서 model_id 를 비워 둔다 (AI 정규화 대상)
  insert into products (platform, external_id, model_id, name, brand, category, list_price, current_price,
                        image_url, product_url, is_soldout, first_seen_at, last_seen_at, is_demo)
  select '데모몰' || chr(64 + p.pk),
         format('demo-%s-%s', p.pk, p.mid),
         case when p.pk = 3 then null else (select id from models where style_code = p.style_code) end,
         case p.pk
           when 1 then format('[%s] %s %s %s', p.brand, p.stem_ko, p.col_ko, p.style_code)
           when 2 then format('%s %s %s (%s)', p.brand, p.stem_en, p.col_en, p.style_code)
           else        format('%s %s %s', p.brand, p.stem_ko, upper(p.col_en))
         end,
         p.brand, p.cat, x.list, x.sale,
         null, format('https://example.com/demo/%s/%s', p.pk, p.mid),
         (p.seed % 23 = 0),
         now() - make_interval(days => p_days - 1), now(), true
  from _sim_products p
  cross join lateral sim_price(p.scn, p.seed, v_today, p.market) x;
  get diagnostics v_products = row_count;

  insert into sim_products (product_id, scn, seed, market, true_model_id)
  select pr.id, p.scn, p.seed, p.market, (select id from models where style_code = p.style_code)
  from _sim_products p
  join products pr on pr.platform = '데모몰' || chr(64 + p.pk) and pr.external_id = format('demo-%s-%s', p.pk, p.mid);

  -- (3) 과거 기록: 오늘 포함 p_days 일
  insert into price_history (product_id, collected_date, sale_price, list_price, coupon_price, is_soldout)
  select s.product_id, v_today - g, x.sale, x.list, x.coupon, false
  from sim_products s
  join products pr on pr.id = s.product_id and pr.is_demo
  cross join generate_series(0, p_days - 1) as g
  cross join lateral sim_price(s.scn, s.seed, v_today - g, s.market) x;
  get diagnostics v_rows = row_count;

  insert into sim_state (id, anchor, last_date) values (1, v_today, v_today);
  perform refresh_product_stats();

  return format('데모 데이터 생성 완료: 모델 %s개, 상품 %s개, 가격 기록 %s건 (%s일, %s까지)',
                v_models, v_products, v_rows, p_days, v_today);
end $$;

-- ---------- 5. 매일 가격 채우기 ----------
-- 마지막 기록일 다음 날부터 오늘(한국 날짜)까지 빠진 날을 모두 채운다. 이미 있는 날은 건너뛴다.
-- p_until 은 테스트용(미래 날짜까지 미리 만들기). 운영에서는 비워 둔다.
create or replace function public.sim_tick(p_until date default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_until date := coalesce(p_until, (now() at time zone 'Asia/Seoul')::date);
  v_last  date;
  v_rows  int := 0;
  v_notis int;
begin
  select max(h.collected_date) into v_last
  from price_history h join products p on p.id = h.product_id where p.is_demo;
  if v_last is null then
    raise exception '먼저 select sim_seed(90, true); 를 실행하세요';
  end if;
  if v_until - v_last > 120 then              -- 오래 멈춰 있었다면 최근 120일만 채운다
    v_last := v_until - 120;
  end if;

  if v_until > v_last then
    insert into price_history (product_id, collected_date, sale_price, list_price, coupon_price, is_soldout)
    select s.product_id, d::date, x.sale, x.list, x.coupon, p.is_soldout
    from sim_products s
    join products p on p.id = s.product_id
    cross join generate_series(v_last + 1, v_until, interval '1 day') as d
    cross join lateral sim_price(s.scn, s.seed, d::date, s.market) x
    on conflict (product_id, collected_date) do nothing;
    get diagnostics v_rows = row_count;

    update products p set current_price = h.sale_price, list_price = h.list_price, last_seen_at = now()
    from price_history h
    where h.product_id = p.id and p.is_demo
      and h.collected_date = (select max(collected_date) from price_history where product_id = p.id);

    update sim_state set last_date = v_until where id = 1;
  end if;

  perform refresh_product_stats();
  v_notis := generate_notifications();
  return jsonb_build_object('from', v_last + 1, 'to', v_until, 'rows', v_rows, 'notifications', v_notis);
end $$;

-- ---------- 6. 실행 권한: 시뮬레이터 함수는 웹에서 부를 수 없다 (SQL Editor 와 예약 작업만) ----------
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.sim_seed(int, boolean)   from public, anon, authenticated;
    revoke all on function public.sim_tick(date)           from public, anon, authenticated;
    revoke all on function public.refresh_product_stats()  from public, anon, authenticated;
    revoke all on function public.generate_notifications() from public, anon, authenticated;
  end if;
end $$;
