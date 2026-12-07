# 택체크 (TagCheck) 작업 안내

신발·의류 할인이 진짜인지 가격 기록으로 판정하는 웹 서비스입니다. 상품과 가격은 모두 **시연용 가상 데이터**(Supabase 안의 SQL 시뮬레이터)입니다.

## 구조
| 폴더 | 내용 |
|---|---|
| `web/` | Next.js 15 웹 (Vercel 배포, Root Directory `web`) |
| `supabase/` | DB SQL. `schema.sql` → `002` → `003` → `004` → `005` 순서로 SQL Editor에서 실행 |
| `docs/` | 기획·설계 문서 (01~09) |
| `mockups/` | 디자인 목업. 확정안은 `d-mix.html` |

## 명령
```bash
cd web && npm install && npm run build
```

## 규칙
- 상품, 브랜드, 쇼핑몰은 가상 이름만 쓴다. 실제 업체의 가격처럼 보이게 하지 않는다.
- 비밀 키(Supabase secret, OpenAI)는 코드, 문서, 채팅에 넣지 않는다. Vercel 환경변수에만 둔다.
- 사용자가 실행해야 하는 SQL이나 설정은 정확한 값과 확인 방법까지 함께 안내한다.
- 실행하거나 확인하지 않은 결과를 확인한 것처럼 말하지 않는다.

## 스킬 (`.claude/skills/`)
| 스킬 | 언제 |
|---|---|
| `/tagcheck-demo-reset` | 시연 전 데이터 초기화와 시연 흐름 점검 |
| `/tagcheck-supabase-change` | 테이블, 함수, 권한 변경 |
| `/tagcheck-ui-component` | 웹 화면, 컴포넌트 추가·수정 |
