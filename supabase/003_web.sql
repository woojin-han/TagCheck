-- =====================================================================
-- 003_web.sql : 웹 화면용 뷰 (002_simulator.sql 다음에 실행, 여러 번 실행해도 안전)
-- =====================================================================

-- 목록 카드용: 상품 + 통계 + 가격 스티커 정보
--   sticker_count : 가격이 바뀐 구간 수 (= 가격택에 붙은 스티커 장수)
--   cur_since     : 지금 가격이 시작된 날
--   prev_price    : 바로 전 가격, prev_since : 그 가격이 시작된 날
--   last_date     : 마지막 기록일
-- product_list 에 열이 늘면 이 뷰의 열 순서가 바뀌므로 지웠다가 다시 만든다
drop view if exists public.product_cards;
create view public.product_cards
with (security_invoker = true) as
with h as (
  select product_id, collected_date, sale_price,
         lag(sale_price) over (partition by product_id order by collected_date) as prev
  from public.price_history
),
seg as (
  select product_id, collected_date, sale_price,
         row_number() over (partition by product_id order by collected_date desc) as rn
  from h
  where prev is null or prev <> sale_price
),
st as (
  select product_id,
         count(*)                                         as sticker_count,
         max(collected_date) filter (where rn = 1)        as cur_since,
         max(sale_price)     filter (where rn = 2)        as prev_price,
         max(collected_date) filter (where rn = 2)        as prev_since
  from seg group by product_id
),
ld as (
  select product_id, max(collected_date) as last_date from public.price_history group by product_id
)
select l.*, st.sticker_count, st.cur_since, st.prev_price, st.prev_since, ld.last_date
from public.product_list l
join st on st.product_id = l.id
join ld on ld.product_id = l.id;

-- 다시 만들면 권한이 사라지므로 다시 준다
grant select on public.product_cards to anon, authenticated;
