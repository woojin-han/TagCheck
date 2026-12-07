---
name: tagcheck-supabase-change
description: 택체크의 Supabase(PostgreSQL) 테이블, 뷰, 함수, 권한(RLS, grant)을 추가하거나 바꿀 때 쓴다. 이 프로젝트에서 실제로 겪은 배포 오류를 피하는 SQL 작성 규칙, 로컬 검증 방법, 함께 고칠 문서를 안내한다.
---

# 택체크 DB 변경

DB 코드는 `supabase/`에 번호 순서대로 있다. 사용자는 이 파일을 Supabase SQL Editor에 붙여 넣어 실행한다.

| 파일 | 내용 |
|---|---|
| `schema.sql` | 테이블, 통계·알림 함수, RLS |
| `002_simulator.sql` | 데모 가격 시뮬레이터, 관리자 목록 |
| `003_web.sql` | 목록용 `product_cards` 뷰 |
| `004_security.sql` | 웹 역할의 불필요한 쓰기 권한 제거 |
| `005_grants.sql` | 웹에 필요한 권한만 명시적으로 부여 |

## 작성 규칙 (모두 이 프로젝트에서 실제로 난 오류에서 나왔다)
1. **새 변경은 새 번호 파일**(`006_설명.sql`)로 만든다. 이미 사용자가 실행한 파일은 버그 수정이 아니면 고치지 않는다.
2. **여러 번 실행해도 안전하게** 쓴다: `create table if not exists`, `create or replace function/view`, `drop policy if exists` 후 `create policy`, `add column if not exists`.
3. `create table if not exists`는 **이미 있는 테이블에 새 열을 만들지 않는다.** 새 열은 반드시 `alter table … add column if not exists`로 추가한다.
   - 실제 오류: `column p.is_demo does not exist`
4. 새 테이블·뷰는 **웹 역할 권한을 직접 grant** 한다. 최근 Supabase 프로젝트는 자동으로 주지 않는다. `005_grants.sql` 형식을 따르고, 필요한 열·동작만 준다.
   - 실제 오류: `permission denied for view product_cards`
5. 웹에서 호출되는 함수 안의 `UPDATE`/`DELETE`에는 **반드시 WHERE**를 쓴다. Supabase는 API 요청에서 WHERE 없는 수정을 막는다(SQL Editor에서는 안 막혀서 테스트로 안 잡힌다).
   - 실제 오류: `UPDATE requires a WHERE clause`
6. 새 테이블은 `enable row level security` 후 정책을 만든다. 사용자 데이터는 `user_id = auth.uid()` 조건으로 `using`과 `with check`를 둘 다 쓴다.
7. `security definer` 함수는 `set search_path = public`을 붙이고, `anon`/`authenticated`의 실행 권한을 `revoke`한 뒤 필요한 역할에만 `grant`한다. 관리자 전용 동작은 함수 안에서 `app_admins`를 다시 확인한다.
8. 뷰는 `with (security_invoker = true)`로 만들어 RLS를 따르게 한다. `create or replace view`로 열을 추가할 때는 **맨 끝에만** 추가할 수 있다.

## 로컬 검증 (Supabase 없이)
이 환경에 PostgreSQL 16이 있으면 `references/stub.sql`로 Supabase 역할 구조를 흉내 낸 뒤 전체 파일을 순서대로 실행한다.
1. 빈 DB에 `references/stub.sql` → `schema.sql` → `002` → `003` → `004` → `005` → 새 파일
2. **같은 순서로 한 번 더** 실행해서 재실행 안전성을 확인
3. `select sim_seed(90, true);` 후 `select count(*) from product_cards;`가 171
4. 역할별로 확인: `set role anon;` / `set role authenticated; set app.uid = '<uuid>';`
   - 비로그인은 읽기만 되는지, 일반 사용자는 자기 데이터만, 관리자 동작은 관리자만 되는지
5. 검증하지 못한 부분(실제 Supabase에서만 생기는 동작)은 사용자에게 그대로 말한다.

## 함께 고칠 문서
- `docs/05_DB설계.md`: 테이블 정의, 권한 표, 실행 파일 목록
- `README.md`의 "데이터베이스 준비", `web/README.md`의 "Supabase 준비" 실행 순서
- 사용자에게 줄 안내: 어떤 파일을 SQL Editor에서 실행해야 하는지, 실행 후 확인 쿼리와 기대값
