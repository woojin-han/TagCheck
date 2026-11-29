import type { PricePoint } from '@/lib/types';
import { md, won } from '@/lib/format';

/** 날짜별 가격 그래프 (계단식). 정가는 점선, 역대 최저가는 보라 점 */
export default function PriceChart({ h, list, w = 720, ht = 240 }: { h: PricePoint[]; list: number; w?: number; ht?: number }) {
  if (h.length === 0) return <p className="empty">가격 기록이 없어요.</p>;
  const pad = 40;
  const prices = h.map((d) => d.sale_price);
  const max = Math.max(...prices, list) * 1.05;
  const min = Math.min(...prices) * 0.85;
  const n = h.length;
  const x = (i: number) => pad + (n === 1 ? 0 : (i / (n - 1)) * (w - pad * 1.5));
  const y = (v: number) => 12 + (1 - (v - min) / (max - min)) * (ht - pad - 12);
  let step = `M${x(0)},${y(prices[0])}`;
  for (let i = 1; i < n; i++) step += ` H${x(i).toFixed(1)} V${y(prices[i]).toFixed(1)}`;
  const area = `${step} V${ht - pad} H${x(0)} Z`;
  const atl = Math.min(...prices);
  const ai = prices.lastIndexOf(atl);
  const ticks = [min + (max - min) * 0.15, (min + max) / 2, max * 0.97];
  const labels = Array.from(new Set([0, Math.floor((n - 1) / 3), Math.floor(((n - 1) * 2) / 3), n - 1]));
  return (
    <svg viewBox={`0 0 ${w} ${ht}`} className="chart" role="img" aria-label="날짜별 가격 그래프">
      <defs>
        <linearGradient id="cfill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--c-line)" stopOpacity=".18" /><stop offset="1" stopColor="var(--c-line)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad} x2={w - pad / 2} y1={y(t)} y2={y(t)} stroke="var(--c-grid)" />
          <text x={pad - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill="var(--c-text)">{Math.round(t / 1000)}k</text>
        </g>
      ))}
      <line x1={pad} x2={w - pad / 2} y1={y(list)} y2={y(list)} stroke="var(--c-list)" strokeDasharray="5 4" strokeWidth="1.5" />
      <text x={w - pad / 2} y={y(list) - 6} textAnchor="end" fontSize="11" fill="var(--c-list)">정가 {won(list)}</text>
      <path d={area} fill="url(#cfill)" />
      <path d={step} fill="none" stroke="var(--c-line)" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx={x(ai)} cy={y(atl)} r="5" fill="var(--c-low)" stroke="#fff" strokeWidth="2" />
      <text x={Math.min(x(ai), w - 100)} y={y(atl) - 12} fontSize="11" fill="var(--c-low)" fontWeight="700">★ 최저 {won(atl)}</text>
      {labels.map((i) => (
        <text key={i} x={x(i)} y={ht - pad + 16} textAnchor="middle" fontSize="10" fill="var(--c-text)">{md(h[i].collected_date)}</text>
      ))}
    </svg>
  );
}
