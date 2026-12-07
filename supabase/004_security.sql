-- =====================================================================
-- 004_security.sql : 공개 배포 전 권한 잠금 (003_web.sql 다음에 실행, 여러 번 실행해도 안전)
-- RLS(행 수준 보안)에 더해, 웹 역할(anon, authenticated)이 할 필요가 없는 쓰기 권한을 테이블 단위로 뺀다.
-- 시뮬레이터, 통계, 알림 함수는 소유자 권한(security definer)으로 동작하므로 영향이 없다.
-- =====================================================================

-- 프로필: 본인 행만 수정, id 는 바꿀 수 없다
drop policy if exists "own profile u" on public.profiles;
create policy "own profile u" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    -- 비로그인 사용자는 어떤 테이블에도 쓸 수 없다
    revoke insert, update, delete on all tables in schema public from anon;

    -- 상품·가격·통계·관리자 목록은 읽기만 (쓰기는 SQL Editor 와 함수만)
    revoke insert, update, delete on public.models, public.products, public.price_history,
                                     public.product_stats, public.app_admins from authenticated;

    -- 시뮬레이터 내부 테이블과 수집 기록은 읽기도 불가 (정답 데이터가 들어 있다)
    revoke all on public.sim_state, public.sim_products, public.crawl_runs from anon, authenticated;

    -- 프로필: 닉네임 수정만 (만들기는 회원가입 트리거가 한다)
    revoke insert, delete on public.profiles from authenticated;

    -- 알림: 읽음 표시(is_read)만 바꿀 수 있다 (만들기는 알림 함수가 한다)
    revoke insert, update, delete on public.notifications from authenticated;
    grant update (is_read) on public.notifications to authenticated;
  end if;
end $$;
