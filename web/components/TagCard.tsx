'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import type { ProductCard } from '@/lib/types';
import { GRADE, emoji, md, num, tilt, tint } from '@/lib/format';
import { useApp } from './AppState';

/** 가격 스티커 묶음: 바로 전 가격(회색) 위에 지금 가격(주황, 최저가면 노랑) */
export function Stickers({ p }: { p: ProductCard }) {
  const low = p.is_all_time_low && p.trust_grade !== 'inflated' && p.trust_grade !== 'insufficient';
  const prev = p.prev_price != null;
  return (
    <div className={`stack ${prev ? 'two' : ''}`}>
      {prev && (
        <span className="st old" style={{ left: 4, top: 2, transform: 'rotate(-5deg)' }}>
          <small>{md(p.prev_since)}</small>{num(p.prev_price!)}
        </span>
      )}
      <span className={`st now ${low ? 'low' : ''}`}
        style={{ left: prev ? 42 : 4, top: prev ? 40 : 8, transform: `rotate(${prev ? 3 : -2}deg)` }}>
        <small>{md(p.cur_since)}부터</small>{num(p.current_price)}원
      </span>
    </div>
  );
}

export function GradeDot({ p }: { p: ProductCard }) {
  const [a, b] = (GRADE[p.trust_grade] ?? GRADE.normal).dot.split('<br>');
  return <span className={`dot d-${p.trust_grade}`}>{a}<br />{b}</span>;
}

export function Pic({ p }: { p: ProductCard }) {
  return (
    <div className="pic" style={{ background: tint(p.id) }}>
      {p.image_url ? <img src={p.image_url} alt="" /> : <span aria-hidden="true">{emoji(p.category)}</span>}
      {p.is_soldout && <span className="soldout">품절</span>}
    </div>
  );
}

export default function TagCard({ p, i, extra }: { p: ProductCard; i: number; extra?: ReactNode }) {
  const { session, wishes, toggleWish } = useApp();
  const router = useRouter();
  const on = wishes.has(p.id);
  return (
    <div className="hang" style={{ ['--rot' as string]: `${tilt(i)}deg`, ['--sw' as string]: `${tilt(i) * -0.6}deg` }}>
      <div className="tag">
        <button className="heart" type="button" aria-label={on ? '찜 해제' : '찜하기'} aria-pressed={on}
          onClick={() => (session ? toggleWish(p.id, p.current_price) : router.push('/login'))}>{on ? '♥' : '♡'}</button>
        <GradeDot p={p} />
        <Link href={`/products/${p.id}`} className="taglink">
          <Pic p={p} />
          <div className="brand">{p.brand} <span className="plat">{p.platform}</span></div>
          <div className="nm">{p.name}</div>
          <div className="printed">택 가격 <s>{num(p.list_price)}원</s>{p.coupon_price ? <b className="cpn"> · 쿠폰가 {num(p.coupon_price)}원</b> : null}</div>
          <Stickers p={p} />
          {extra}
          <div className="facts"><span>스티커 {p.sticker_count}장, {p.days_collected}일 기록</span><span>최저 {num(p.all_time_low)}원</span></div>
        </Link>
      </div>
    </div>
  );
}
