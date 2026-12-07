# 택체크 웹 (Next.js)

## 1. Supabase 준비 (한 번만)
SQL Editor에서 차례로 실행합니다. 이미 실행한 파일도 다시 실행해도 안전합니다.
1. `supabase/schema.sql`
2. `supabase/002_simulator.sql`
3. `supabase/003_web.sql`
4. `supabase/004_security.sql` (공개 배포 전 권한 잠금)
5. `supabase/005_grants.sql` (웹에 필요한 권한만 명시적으로 부여)
6. `select sim_seed(90, true);`
7. 확인: `select count(*) from product_cards;` → **171**

Authentication 설정:
- **Sign In / Providers → Email**: 비밀번호 최소 길이를 **8**로 맞춥니다.
- **Sign In / Providers → Email**: 시연에서 가입 후 바로 로그인하려면 **Confirm email**을 끕니다.
- **URL Configuration → Site URL**: 배포한 Vercel 주소를 넣습니다.

## 2. 관리자 등록 (시연할 계정)
"하루 지나기"와 "AI 품번 정규화"는 관리자만 쓸 수 있습니다. 웹에서 회원가입한 뒤 SQL Editor에서 실행합니다.
```sql
insert into app_admins (user_id) select id from auth.users where email = '내 이메일';
```
다른 사람은 회원가입해도 목록, 상세, 찜, 관심 상품만 쓸 수 있고 공용 데이터를 바꿀 수 없습니다.

## 3. Vercel 배포
1. Vercel → **Add New → Project** → GitHub 저장소 `TagCheck` 선택
2. **Root Directory**를 `web`으로 지정 (Framework는 Next.js 자동 인식)
3. **Environment Variables**에 아래 값을 넣고 Deploy

| 이름 | 어디서 | 공개 여부 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL | 공개 가능 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 같은 화면의 `anon` `public` 키 | 공개 가능 |
| `SUPABASE_SERVICE_ROLE_KEY` | 같은 화면의 `service_role` 키 | **비밀** |
| `OPENAI_API_KEY` | OpenAI 대시보드 → API keys | **비밀** |
| `OPENAI_MODEL` (선택) | 비우면 `gpt-5-mini` | |

OpenAI 대시보드(Settings → Limits)에서 **월 사용 한도**를 걸어 두세요. 비밀 키는 Vercel에만 넣고, 채팅이나 코드, GitHub에 올리지 마세요. OpenAI 키가 없어도 사이트는 동작하며, AI 요약 자리에 규칙으로 만든 문장이 나옵니다.

## 4. 로컬 실행 (선택)
```bash
cd web
cp .env.example .env.local   # 값 채우기
npm install
npm run dev                  # http://localhost:3000
```

## 5. 시연 순서 (약 3분, 관리자 계정으로)
1. 홈: 스티커 가격택 목록. "부풀림 의심" 택은 정가 판매 기록 없이 할인 스티커가 붙어 있다
2. 부풀림 상품 상세: 줄자의 빗금(쇼핑몰이 말하는 할인)과 "실제로 내려간 만큼 0%", 다른 쇼핑몰이 더 싼 경우
3. 진짜 할인 상품 상세: 초록 구간, 역대 최저가, AI 한 줄 요약
4. 로그인 → 반짝 특가 상품(판정 "보통", 스티커 1장)에 목표가 알림 저장
5. ☰ 메뉴 → **하루 지나기** → 종에 알림이 뜨고, 상품은 "진짜 할인"으로 바뀐다
6. 마이 → **AI 품번 정규화 실행** → 데모몰C 상품이 다른 쇼핑몰과 연결되고 정답률이 나온다

시연 전에 `select sim_seed(90, true);`로 초기화하세요. 하루 지나기는 4번째까지 새 최저가가 나옵니다.
