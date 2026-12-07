import type { Category, Grade, ProductCard } from './types';

export const won = (n: number) => Math.round(n).toLocaleString('ko-KR') + '원';
export const num = (n: number) => Math.round(n).toLocaleString('ko-KR');
export const pct = (r: number) => Math.round(r * 100) + '%';
/** '2026-11-21' → '11/21' */
export const md = (d: string | null | undefined) => {
  if (!d) return '';
  const [, m, day] = d.split('-');
  return `${Number(m)}/${Number(day)}`;
};

export const GRADE: Record<Grade, { label: string; dot: string }> = {
  real: { label: '진짜 할인', dot: '진짜<br>할인' },
  normal: { label: '보통', dot: '평소<br>가격' },
  inflated: { label: '부풀림 의심', dot: '부풀림<br>의심' },
  insufficient: { label: '데이터 부족', dot: '측정<br>중' },
};

export const CATEGORY: Record<string, string> = {
  all: '전체', shoes: '신발', top: '상의', bottom: '하의', outer: '아우터',
};

const EMOJI: Record<Category, string> = { shoes: '👟', top: '👕', bottom: '👖', outer: '🧥', etc: '🛍️' };
const BG = ['#dfe7ef', '#e9e4da', '#efe2d0', '#d6e2f0', '#e3e8e1', '#eceff3', '#d9cbbd', '#e6dfe9'];
export const emoji = (c: Category) => EMOJI[c] ?? '🛍️';
export const tint = (id: number) => BG[id % BG.length];
/** 택이 살짝 기울어진 각도 */
export const tilt = (i: number) => [-2, 1.5, -1, 2, -1.5, 1, -2.5, 1.8][i % 8];

/** 판정 이유를 한 문장으로 (DB 계산값만 사용) */
export function verdict(p: ProductCard): string {
  const lpDays = Math.round(p.list_price_day_ratio * p.days_collected);
  const real = Math.max(0, p.real_discount);
  switch (p.trust_grade) {
    case 'insufficient':
      return `기록이 ${p.days_collected}일뿐이에요. 판단하려면 최소 7일이 필요해요.`;
    case 'inflated':
      return `${p.days_collected}일 동안 정가(${won(p.list_price)})로 팔린 날이 ${lpDays}일이에요. ${pct(p.display_discount)} 할인은 사실상 평소 가격이에요.`;
    case 'real':
      return p.is_all_time_low
        ? `평소(${won(p.base_price)})보다 ${pct(real)} 싸고, 기록 중 역대 최저가예요.`
        : `평소(${won(p.base_price)})보다 ${pct(real)} 싸요.`;
    default:
      return `평소 가격(${won(p.base_price)})과 비슷해요. 급하지 않다면 기다려 보세요.`;
  }
}

/** 로그인 오류 메시지를 한국어로 */
export function authError(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return '이메일 또는 비밀번호가 맞지 않아요.';
  if (/already registered|already been registered/i.test(msg)) return '이미 가입된 이메일이에요.';
  if (/email not confirmed/i.test(msg)) return '메일함에서 인증 링크를 먼저 눌러 주세요.';
  if (/password should be/i.test(msg)) return '비밀번호가 너무 짧아요.';
  if (/rate limit/i.test(msg)) return '요청이 너무 많아요. 잠시 뒤에 다시 해 주세요.';
  return msg;
}
