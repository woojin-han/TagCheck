-- =====================================================================
-- 005_grants.sql : 웹이 쓰는 권한을 명시적으로 준다 (004_security.sql 다음에 실행, 여러 번 실행해도 안전)
-- 최근 Supabase 프로젝트는 새 테이블·뷰에 웹 역할(anon, authenticated) 권한을 자동으로 주지 않는다.
-- 그래서 웹에 필요한 것만 골라서 준다. 004 에서 막은 것(알림 만들기, 상품 수정 등)은 다시 열지 않는다.
-- =====================================================================
grant usage on schema public to anon, authenticated, service_role;

-- 누구나 읽기: 상품, 가격, 통계 (목록·상세 화면)
grant select on public.models, public.products, public.price_history, public.product_stats,
                public.product_list, public.product_cards
  to anon, authenticated;

-- 로그인 사용자: 내 찜, 내 관심 상품 (어떤 행을 볼 수 있는지는 RLS 가 정한다)
grant select, insert, update, delete on public.wishlists, public.watchlists to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- 로그인 사용자: 내 알림 읽기, 읽음 표시만
grant select on public.notifications to authenticated;
grant update (is_read) on public.notifications to authenticated;

-- 로그인 사용자: 내 프로필 읽기, 닉네임만 수정 / 내가 관리자인지 확인
grant select on public.profiles to authenticated;
grant update (nickname) on public.profiles to authenticated;
grant select on public.app_admins to authenticated;

-- 하루 지나기 (함수 안에서 관리자인지 다시 확인한다)
grant execute on function public.sim_next_day() to authenticated;

-- 서버(API 라우트)의 service_role: AI 요약 저장, 품번 정규화
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
