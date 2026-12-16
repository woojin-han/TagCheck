'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import type { PricePoint } from '@/lib/types';
import { md, won } from '@/lib/format';

/** 글자 폭 어림 (px): 한글은 글자 크기만큼, 숫자·기호는 0.6배 */
const textW = (t: string, fs: number) => [...t].reduce((s, c) => s + (/[가-힣★]/.test(c) ? fs : fs * 0.62), 0);

/** 날짜별 가격 그래프 (계단식). 쿠폰이 있던 날은 쿠폰가(실제로 내는 돈)로 그린다. 정가는 점선, 역대 최저가는 보라 점.
 *  최저가 라벨이 정가 라벨과 겹치면 점 아래로 옮긴다.
 *  그래프 폭을 실제 화면 폭에 맞춰 그려서, 휴대폰에서도 글자가 작아지지 않게 한다. */
export default function PriceChart({ h, list, w: w0 = 720, ht = 240 }: { h: PricePoint[]; list: number; w?: number; ht?: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const [w, setW] = useState(w0);
  useLayoutEffect(() => {
    const box = ref.current?.parentElement;
    if (!box) return;
    const fit = () => setW(Math.max(300, Math.round(box.clientWidth)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    return () => ro.disconnect();
  }, [h.length === 0]); // 기록이 늦게 오면 그때 svg가 생기므로 다시 잰다
  if (h.length === 0) return <p className="empty">가격 기록이 없어요.</p>;
  const pad = 40;
  const prices = h.map((d) => d.coupon_price ?? d.sale_price); // 판정·역대 최저가와 같은 기준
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
  // 정가 라벨: 오른쪽 끝, 점선 위 (글자 아래쪽 기준선 y)
  const listText = `정가 ${won(list)}`, listR = w - pad / 2, listY = y(list) - 6;
  const listBox = { l: listR - textW(listText, 11), r: listR, t: listY - 11, b: listY + 2 };
  // 최저가 라벨: 점 위. 정가 라벨과 겹치면 점 아래
  const lowText = `★ 최저 ${won(atl)}`, lowL = Math.min(x(ai), w - 100);
  const lowW = textW(lowText, 11);
  const lowUpY = y(atl) - 12;
  const lowHit = lowL < listBox.r && lowL + lowW > listBox.l && lowUpY - 11 < listBox.b && lowUpY + 2 > listBox.t;
  const lowY = lowHit ? y(atl) + 20 : lowUpY;
  const lowX = Math.min(lowL, w - 4 - lowW);
  return (
    <svg ref={ref} viewBox={`0 0 ${w} ${ht}`} className="chart" role="img" aria-label="날짜별 가격 그래프">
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
      <text x={listR} y={listY} textAnchor="end" fontSize="11" fill="var(--c-list)" className="halo">{listText}</text>
      <path d={area} fill="url(#cfill)" />
      <path d={step} fill="none" stroke="var(--c-line)" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx={x(ai)} cy={y(atl)} r="5" fill="var(--c-low)" stroke="#fff" strokeWidth="2" />
      <text x={lowX} y={lowY} fontSize="11" fill="var(--c-low)" fontWeight="700" className="halo">{lowText}</text>
      {labels.map((i) => (
        <text key={i} x={x(i)} y={ht - pad + 16} textAnchor="middle" fontSize="10" fill="var(--c-text)">{md(h[i].collected_date)}</text>
      ))}
    </svg>
  );
}
