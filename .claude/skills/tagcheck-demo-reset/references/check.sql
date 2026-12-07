-- 택체크 시연 전 상태 확인 (Supabase SQL Editor 에서 실행)
select count(*) as products from product_cards;                          -- 기대값 171
select trust_grade, count(*) from product_stats group by 1 order by 1;   -- inflated 46, normal 60, real 65
select anchor, last_date from sim_state;                                  -- 두 날짜가 같아야 함
select count(*) as admins from app_admins;                                -- 1 이상
