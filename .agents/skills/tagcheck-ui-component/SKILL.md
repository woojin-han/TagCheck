---
name: tagcheck-ui-component
description: 택체크 웹(Next.js, web/ 폴더)의 화면이나 컴포넌트를 만들거나 고칠 때 쓴다. 확정 디자인(스티커 가격택 목록 + 가격 줄자 상세)의 색, 글꼴, CSS 클래스, 문구, 보안 규칙을 지키고 빌드로 확인한다.
---

# 택체크 화면 만들기

## 구조
- `web/app/`: 화면. `page.tsx`(목록), `products/[id]/page.tsx`(상세), `login`, `signup`, `me`(관심 상품·찜·알림), `api/`(OpenAI 서버 라우트)
- `web/components/`: `TagCard`(가격택·스티커·판정 동그라미), `Tape`(가격 줄자), `PriceChart`(SVG 그래프), `Header`, `AppState`(세션·찜·알림)
- `web/lib/`: `format.ts`(금액 표기, 판정 문구 `GRADE`, `verdict`), `types.ts`, `supabase.ts`(브라우저용), `supabase-server.ts`(서버 전용)
- 기준 디자인: `mockups/d-mix.html`, 디자인 규칙: `docs/07_디자인시스템.md` 0절

## 디자인 규칙
- 새 스타일은 `web/app/globals.css`의 **기존 클래스와 CSS 변수를 먼저 재사용**한다: `.card`, `.btn`(`.orange`, `.line`), `.tag`, `.st`, `.dot`, `.tape`, `.chips`, `.f`
- 색은 변수로만 쓴다: `--wall` 배경, `--tag` 카드, `--ink`/`--ink-2` 글자, `--st-sale` 주황(주요 버튼, 지금 가격), `--st-low` 노랑(최저가), `--tape` 줄자, `--real` 진짜 할인, `--inflated` 부풀림, `--low` 최저가 숫자
- 글꼴: 제목과 스티커 가격은 `var(--marker)`(도현), 본문은 `var(--body)`(Gothic A1), 숫자 눈금은 `var(--num)`
- 반응형: 640px 이하는 모바일(가격택 2열, 필터는 버튼 줄), 1024px 이하는 3열. **가로 스크롤이 생기면 안 된다.** 그리드 칸에는 `minmax(0, 1fr)`를 쓴다.
- 판정 이름과 문장은 `lib/format.ts`의 `GRADE`, `verdict()`를 쓰고 새로 하드코딩하지 않는다. 금액은 `won()`, `num()`, 날짜는 `md()`.

## 문구 규칙
- 한국어 존댓말 "~요"체, 짧은 문장. 오류 문구는 무엇이 잘못됐고 어떻게 고치는지 말한다.
- "가상 데이터" 표시(헤더 칩, 하단 문구)는 지우지 않는다. 데이터는 모두 시연용 가상 데이터다.
- 버튼 글자는 누르면 일어나는 일 그대로 쓴다 ("알림 저장", "하루 지나기").

## 보안 규칙
- 브라우저 코드는 `lib/supabase.ts`(공개 anon 키)만 쓴다. `service_role`·OpenAI 키는 `lib/supabase-server.ts`와 `app/api/` 안에서만 읽는다.
- `dangerouslySetInnerHTML`을 쓰지 않는다. DB 값과 사용자 입력은 React가 글자로 출력하게 둔다.
- 관리자 기능(하루 지나기, AI 정규화)은 `useApp().isAdmin`일 때만 보이게 하고, 서버나 DB 함수에서도 다시 확인한다.
- 데이터가 바뀌는 동작 뒤에는 `window.dispatchEvent(new Event(DATA_EVENT))`로 다른 화면이 다시 불러오게 한다.

## 확인
```bash
cd web && npm run build
```
- 타입 오류 없이 빌드가 끝나야 한다.
- 화면을 바꿨으면 PC(1280px)와 모바일(390px) 폭에서 가로 스크롤이 없는지, 로그인 전후 화면이 다 나오는지 확인한다.
- 확인하지 못한 부분(실제 Supabase 연결, OpenAI 호출)은 사용자에게 그대로 말한다.
