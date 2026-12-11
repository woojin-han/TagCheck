import type { ProductCard } from '@/lib/types';
import { num, won } from '@/lib/format';

/** 가격 줄자: 정가(빨강 핀), 기준가(회색), 지금 내는 돈(검정), 최저가(보라)를 한 눈금에 표시 */
export default function Tape({ p }: { p: ProductCard }) {
  const pay = p.pay_price ?? p.current_price;
  const lo = Math.min(p.all_time_low, pay) * 0.85;
  const hi = Math.max(p.list_price, p.base_price, pay) * 1.03;
  const span = hi - lo;
  const x = (v: number) => `${(((v - lo) / span) * 100).toFixed(2)}%`;
  const step = span > 150000 ? 10000 : span > 60000 ? 5000 : 2000;
  const tick = `calc(100% * ${step} / ${span.toFixed(0)})`;
  const showBase = Math.abs(p.base_price - pay) > span * 0.06 && Math.abs(p.base_price - p.list_price) > span * 0.06;
  const showLow = p.all_time_low < pay;
  return (
    <div className="tape" style={{ ['--tick' as string]: tick }} role="img"
      aria-label={`정가 ${won(p.list_price)}, 기준가 ${won(p.base_price)}, 지금 ${won(pay)}, 최저 ${won(p.all_time_low)}`}>
      <div className="band">
        <div className="ticks" /><div className="ticks major" />
        {p.base_price < p.list_price && <div className="fake" style={{ left: x(p.base_price), right: `calc(100% - ${x(p.list_price)})` }} />}
        {pay < p.base_price && <div className="realseg" style={{ left: x(pay), right: `calc(100% - ${x(p.base_price)})` }} />}
      </div>
      <div className="mk list" style={{ left: x(p.list_price) }}><span>정가 {num(p.list_price)}</span><i className="pin" /></div>
      {showBase && <div className="mk base" style={{ left: x(p.base_price) }}><span>기준가 {num(p.base_price)}</span><i className="pin" /></div>}
      {showLow && <div className="mk low" style={{ left: x(p.all_time_low) }}><span>최저 {num(p.all_time_low)}</span><i className="pin" /></div>}
      <div className="mk cur" style={{ left: x(pay), ['--from' as string]: x(p.list_price) }}><span>{p.coupon_price ? '쿠폰가' : '지금'} {num(pay)}</span><i className="pin" /></div>
    </div>
  );
}
