'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import type { ProductCard } from '@/lib/types';
import { noDiscount, num, won } from '@/lib/format';

type Key = 'list' | 'base' | 'low' | 'cur';
type Layout = { liftList: boolean; liftLow: boolean; shift: Partial<Record<Key, number>> };

/** 가격 줄자: 정가(빨강 핀), 기준가(회색), 지금 내는 돈(검정), 최저가(보라)를 한 눈금에 표시.
 *  위 줄(정가·지금)과 아래 줄(기준가·최저) 라벨이 서로 겹치면 한쪽을 한 줄 더 바깥으로 옮기고,
 *  줄자 밖으로 나가는 라벨은 안쪽으로 민다. */
export default function Tape({ p }: { p: ProductCard }) {
  const pay = p.pay_price ?? p.current_price;
  // 할인이 없는데 기준가가 지금보다 높으면(예전에 올려 둔 가격), 기준가와 "실제 할인" 구간을 그리지 않는다
  const hideBase = noDiscount(p) && p.real_discount >= 0;
  const lo = Math.min(p.all_time_low, pay) * 0.85;
  const hi = Math.max(p.list_price, hideBase ? 0 : p.base_price, pay) * 1.03;
  const span = hi - lo;
  const frac = (v: number) => (v - lo) / span;
  const x = (v: number) => `${(frac(v) * 100).toFixed(2)}%`;
  const step = span > 150000 ? 10000 : span > 60000 ? 5000 : 2000;
  const tick = `calc(100% * ${step} / ${span.toFixed(0)})`;
  const showBase = !hideBase && Math.abs(p.base_price - pay) > span * 0.06 && Math.abs(p.base_price - p.list_price) > span * 0.06;
  const showLow = p.all_time_low < pay;

  const ref = useRef<HTMLDivElement>(null);
  const [lay, setLay] = useState<Layout>({ liftList: false, liftLow: false, shift: {} });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const pos: Record<Key, number> = { list: frac(p.list_price), base: frac(p.base_price), low: frac(p.all_time_low), cur: frac(pay) };
    const measure = () => {
      const W = el.clientWidth;
      const w = (k: Key) => (el.querySelector(`[data-k="${k}"]`) as HTMLElement | null)?.offsetWidth ?? 0;
      const gap = 8;
      // 두 라벨(가운데 정렬)의 가로 범위가 겹치는가
      const hit = (a: Key, b: Key) => w(a) > 0 && w(b) > 0 && Math.abs(pos[a] - pos[b]) * W < (w(a) + w(b)) / 2 + gap;
      // 줄자 밖으로 나가는 만큼 안쪽으로 민다 (px)
      const shift: Partial<Record<Key, number>> = {};
      (['list', 'base', 'low', 'cur'] as Key[]).forEach((k) => {
        const half = w(k) / 2, c = pos[k] * W;
        if (c - half < 0) shift[k] = half - c;
        else if (c + half > W) shift[k] = W - half - c;
      });
      setLay({ liftList: hit('list', 'cur'), liftLow: showBase && showLow && hit('base', 'low'), shift });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [p.list_price, p.base_price, p.all_time_low, pay, showBase, showLow]); // eslint-disable-line react-hooks/exhaustive-deps

  const sh = (k: Key) => (lay.shift[k] ? { ['--sh' as string]: `${lay.shift[k]!.toFixed(1)}px` } : undefined);
  const cls = ['tape', lay.liftList ? 'lift-top' : '', lay.liftLow ? 'lift-bot' : ''].filter(Boolean).join(' ');

  return (
    <div ref={ref} className={cls} style={{ ['--tick' as string]: tick }} role="img"
      aria-label={`정가 ${won(p.list_price)}, 기준가 ${won(p.base_price)}, 지금 ${won(pay)}, 최저 ${won(p.all_time_low)}`}>
      <div className="band">
        <div className="ticks" /><div className="ticks major" />
        {p.base_price < p.list_price && <div className="fake" style={{ left: x(p.base_price), right: `calc(100% - ${x(p.list_price)})` }} />}
        {!hideBase && pay < p.base_price && <div className="realseg" style={{ left: x(pay), right: `calc(100% - ${x(p.base_price)})` }} />}
      </div>
      <div className={`mk list${lay.liftList ? ' up' : ''}`} style={{ left: x(p.list_price) }}><span data-k="list" style={sh('list')}>정가 {num(p.list_price)}</span><i className="pin" /></div>
      {showBase && <div className="mk base" style={{ left: x(p.base_price) }}><span data-k="base" style={sh('base')}>기준가 {num(p.base_price)}</span><i className="pin" /></div>}
      {showLow && <div className={`mk low${lay.liftLow ? ' down' : ''}`} style={{ left: x(p.all_time_low) }}><span data-k="low" style={sh('low')}>최저 {num(p.all_time_low)}</span><i className="pin" /></div>}
      <div className="mk cur" style={{ left: x(pay), ['--from' as string]: x(p.list_price) }}><span data-k="cur" style={sh('cur')}>{p.coupon_price ? '쿠폰가' : '지금'} {num(pay)}</span><i className="pin" /></div>
    </div>
  );
}
