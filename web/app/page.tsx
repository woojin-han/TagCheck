'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import type { Grade, ProductCard } from '@/lib/types';
import { CATEGORY, GRADE, md } from '@/lib/format';
import TagCard from '@/components/TagCard';
import Setup from '@/components/Setup';
import { DATA_EVENT } from '@/components/Header';
import { useApp } from '@/components/AppState';

type Sort = 'real' | 'disp' | 'price' | 'recent';
const SORTS: Record<Sort, string> = { real: '실제로 내려간 비율 순', disp: '표시 할인율 순', price: '낮은 가격 순', recent: '최근 가격 변동 순' };
const PAGE = 40;

const ListIcon = () => (
  <svg width="16" height="14" viewBox="0 0 16 14" aria-hidden="true"><path d="M1 2h14M1 7h14M1 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
);

function Home() {
  const params = useSearchParams();
  const q = (params.get('q') ?? '').trim().toLowerCase();
  const { wishes } = useApp();
  const [rows, setRows] = useState<ProductCard[] | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [cat, setCat] = useState('all');
  const [plats, setPlats] = useState<Set<string>>(new Set());
  const [grades, setGrades] = useState<Set<Grade>>(new Set(['real', 'normal', 'inflated', 'insufficient']));
  const [onlyLow, setOnlyLow] = useState(false);
  const [onlyWish, setOnlyWish] = useState(false);
  const [hideSold, setHideSold] = useState(false);
  const [sort, setSort] = useState<Sort>('real');
  const [limit, setLimit] = useState(PAGE);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from('product_cards').select('*').limit(2000);
    if (error) { setError(error.message); return; }
    setRows(data as ProductCard[]);
  }, []);

  useEffect(() => { load(); window.addEventListener(DATA_EVENT, load); return () => window.removeEventListener(DATA_EVENT, load); }, [load]);

  const platforms = useMemo(() => Array.from(new Set((rows ?? []).map((r) => r.platform))).sort(), [rows]);
  const activePlats = plats.size ? plats : new Set(platforms);

  const list = useMemo(() => {
    let r = (rows ?? []).filter((p) =>
      (cat === 'all' || p.category === cat) && activePlats.has(p.platform) && grades.has(p.trust_grade) &&
      (!onlyLow || p.is_all_time_low) && (!onlyWish || wishes.has(p.id)) && (!hideSold || !p.is_soldout) &&
      (!q || `${p.name} ${p.brand}`.toLowerCase().includes(q)));
    const by: Record<Sort, (a: ProductCard, b: ProductCard) => number> = {
      real: (a, b) => b.real_discount - a.real_discount,
      disp: (a, b) => b.display_discount - a.display_discount,
      price: (a, b) => a.current_price - b.current_price,
      recent: (a, b) => b.cur_since.localeCompare(a.cur_since) || b.real_discount - a.real_discount,
    };
    r = [...r].sort(by[sort]);
    return r;
  }, [rows, cat, activePlats, grades, onlyLow, onlyWish, hideSold, q, sort, wishes]);

  if (!supabase) return <Setup />;
  if (error) return <div className="notice">상품을 불러오지 못했어요: {error}<br />Supabase에서 <code>003_web.sql</code>까지 실행했는지 확인해 주세요.</div>;
  if (!rows) return <p className="loading">가격택을 거는 중…</p>;
  if (rows.length === 0) return <div className="notice">상품이 없어요. Supabase SQL Editor에서 <code>select sim_seed();</code>를 실행해 주세요.</div>;

  const toggle = <T,>(set: Set<T>, v: T, all: T[]) => {
    const s = new Set(set.size ? set : all);
    if (s.has(v)) s.delete(v); else s.add(v);
    return s;
  };
  const inflated = rows.filter((r) => r.trust_grade === 'inflated').length;
  const lows = rows.filter((r) => r.is_all_time_low && r.trust_grade === 'real').length;
  const lastDate = rows.reduce((m, r) => (r.last_date > m ? r.last_date : m), '');
  const hidden = (['real', 'normal', 'inflated', 'insufficient'] as Grade[]).filter((g) => !grades.has(g));
  const applied = [
    CATEGORY[cat],
    plats.size && plats.size < platforms.length ? Array.from(plats).join(', ') : '쇼핑몰 전체',
    ...hidden.map((g) => `${GRADE[g].label} 숨김`),
    onlyLow && '역대 최저가만', onlyWish && '찜한 상품만', hideSold && '품절 숨김',
  ].filter(Boolean) as string[];

  return (
    <>
      <section className="top">
        <div>
          <h1>스티커가 몇 장 붙었는지 보세요</h1>
          <p>가격이 내릴 때마다 스티커를 한 장씩 붙였습니다. 정가로 팔린 적 없이 처음부터 할인 스티커만 붙어 있다면 부풀린 할인입니다.</p>
          <div className="strip">
            <span>가상 상품 <b>{rows.length}개</b></span>
            <span>지금 역대 최저가 <b>{lows}개</b></span>
            <span>부풀림 의심 <b>{Math.round((inflated / rows.length) * 100)}%</b></span>
            <span>마지막 기록 <b>{md(lastDate)}</b></span>
          </div>
        </div>
      </section>

      <div className="toolbar">
        <button className="listbtn" type="button" aria-expanded={open} aria-controls="fpanel" onClick={() => setOpen(!open)}>
          <ListIcon />필터{applied.length > 2 && <span className="n">{applied.length - 2}</span>}
        </button>
        <div className="applied">{applied.map((a) => <span key={a}>{a}</span>)}{q && <span>검색: {q}</span>}</div>
        <span className="count">{rows.length}개 중 {list.length}개</span>
        <select className="sortsel" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="정렬">
          {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      {open && (
        <div className="panel-f" id="fpanel">
          <div><h4>카테고리</h4>{Object.entries(CATEGORY).map(([k, v]) => (
            <label key={k}><input type="radio" name="cat" checked={cat === k} onChange={() => setCat(k)} />{v}</label>))}</div>
          <div><h4>쇼핑몰</h4>{platforms.map((pl) => (
            <label key={pl}><input type="checkbox" checked={activePlats.has(pl)} onChange={() => setPlats(toggle(plats, pl, platforms))} />{pl}</label>))}</div>
          <div><h4>판정</h4>{(Object.keys(GRADE) as Grade[]).map((g) => (
            <label key={g}><input type="checkbox" checked={grades.has(g)}
              onChange={() => { const s = new Set(grades); if (s.has(g)) s.delete(g); else s.add(g); setGrades(s); }} />{GRADE[g].label}</label>))}</div>
          <div><h4>가격</h4>
            <label><input type="checkbox" checked={onlyLow} onChange={() => setOnlyLow(!onlyLow)} />역대 최저가인 상품만</label>
            <label><input type="checkbox" checked={onlyWish} onChange={() => setOnlyWish(!onlyWish)} />찜한 상품만</label>
            <label><input type="checkbox" checked={hideSold} onChange={() => setHideSold(!hideSold)} />품절 상품 숨기기</label>
          </div>
          <div className="acts">
            <button className="btn" type="button" onClick={() => setOpen(false)}>닫기</button>
            <button className="btn line" type="button" onClick={() => {
              setCat('all'); setPlats(new Set()); setGrades(new Set(['real', 'normal', 'inflated', 'insufficient']));
              setOnlyLow(false); setOnlyWish(false); setHideSold(false);
            }}>초기화</button>
          </div>
        </div>
      )}

      <div className="chips">
        {Object.entries(CATEGORY).map(([k, v]) => (
          <button key={k} type="button" className={`f ${cat === k ? 'on' : ''}`} onClick={() => setCat(k)}>{v}</button>))}
        <button type="button" className={`f ${grades.has('inflated') ? '' : 'on'}`}
          onClick={() => { const s = new Set(grades); if (s.has('inflated')) s.delete('inflated'); else s.add('inflated'); setGrades(s); }}>부풀림 숨김</button>
        <button type="button" className={`f ${onlyLow ? 'on' : ''}`} onClick={() => setOnlyLow(!onlyLow)}>역대 최저가만</button>
        {platforms.map((pl) => (
          <button key={pl} type="button" className={`f ${activePlats.has(pl) ? 'on' : ''}`} onClick={() => setPlats(toggle(plats, pl, platforms))}>{pl}</button>))}
      </div>

      {list.length === 0
        ? <p className="loading">조건에 맞는 상품이 없어요. 필터를 줄이거나 다른 검색어를 넣어 보세요.</p>
        : (
          <div className="rack"><div className="tags">
            {list.slice(0, limit).map((p, i) => <TagCard key={p.id} p={p} i={i} />)}
          </div></div>
        )}
      {list.length > limit && (
        <div style={{ textAlign: 'center', paddingBottom: 30 }}>
          <button className="btn line" type="button" onClick={() => setLimit(limit + PAGE)}>더 보기 ({list.length - limit}개 남음)</button>
        </div>
      )}
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<p className="loading">불러오는 중…</p>}><Home /></Suspense>;
}
