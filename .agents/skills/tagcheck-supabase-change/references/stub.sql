-- 로컬 PostgreSQL 에서 Supabase 를 흉내 내는 준비 파일 (빈 DB 에 가장 먼저 실행)
-- 최근 Supabase 프로젝트처럼 새 테이블·뷰에 웹 역할 권한을 자동으로 주지 않는다.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb);
-- 실제 Supabase 의 auth.uid() 대신 세션 설정값을 읽는다:  set app.uid = '<uuid>';
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('app.uid', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;

create publication supabase_realtime;
grant usage on schema public to anon, authenticated, service_role;
