'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { PricePoint, ProductCard, Watch } from '@/lib/types';
import { md, noDiscount, num, pct, REF_SOURCE, verdict, won } from '@/lib/format';
import { useApp } from '@/components/AppState';
import { DATA_EVENT } from '@/components/Header';
import { GradeDot, Pic, Stickers } from '@/components/TagCard';
import Tape from '@/components/Tape';
import PriceChart from '@/components/PriceChart';
import Setup from '@/components/Setup';

type Range = 7 | 30 | 0;

export default function Detail() {
  const { id } = useParams<{ id: string }>();
  const pid = Number(id);
  const router = useRouter();
  const { session, wishes, toggleWish } = useApp();
  const [p, setP] = useState<ProductCard | null | undefined>(undefined);
  const [hist, setHist] = useState<PricePoint[]>([]);
  const [same, setSame] = useState<ProductCard[]>([]);
  const [range, setRange] = useState<Range>(0);
  const [ai, setAi] = useState<{ text: string; source: string } | null>(null);
  const [watch, setWatch] = useState<Watch | null>(null);
  const [target, setTarget] = useState('');
  const [nTarget, setNTarget] = useState(true);
  const [nLow, setNLow] = useState(true);
  const [loadErr, setLoadErr] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    if (!Number.isInteger(pid) || pid <= 0) { setP(null); return; } // /products/abc 같은 주소
    const { data, error } = await supabase.from('product_cards').select('*').eq('id', pid).maybeSingle();
    if (error) { setLoadErr(error.message); return; }
    setLoadErr('');
    const card = (data as ProductCard) ?? null;
    setP(card);
    if (!card) return;
    setTarget((t) => t || String(card.all_time_low));
    const { data: h } = await supabase.from('price_history').select('collected_date, sale_price, list_price, coupon_price')
      .eq('product_id', pid).order('collected_date', { ascending: true }).limit(1000);
    setHist((h as PricePoint[]) ?? []);
    if (card.model_id) {
      const { data: s } = await supabase.from('product_cards').select('*').eq('model_id', card.model_id).order('current_price');
      setSame(((s as ProductCard[]) ?? []).slice().sort((x, y) => x.current_price - y.current_price)); // 가장 싼 곳이 맨 위
    } else setSame([]);
    // AI 한 줄 요약 (서버에서 만들고 저장한다. 키가 없으면 규칙 기반 문장)
    const fallback = () => setAi(card.ai_summary ? { text: card.ai_summary, source: 'cache' } : { text: verdict(card), source: 'rule' });
    fetch(`/api/summary?id=${pid}`, { signal: AbortSignal.timeout(8000) }).then((r) => r.json())
      .then((j) => (j.summary ? setAi({ text: j.summary, source: j.source }) : fallback()))
      .catch(fallback);
  }, [pid]);

  useEffect(() => { load(); window.addEventListener(DATA_EVENT, load); return () => window.removeEventListener(DATA_EVENT, load); }, [load]);

  useEffect(() => {
    if (!supabase || !session || !p) { setWatch(null); return; }
    supabase.from('watchlists').select('*').eq('product_id', p.id).maybeSingle().then(({ data }) => {
      const w = data as Watch | null;
      setWatch(w);
      setTarget(String(w?.target_price ?? p.all_time_low));
      if (w) { setNTarget(w.notify_target); setNLow(w.notify_low); }
    });
  }, [session, p]);

  if (!supabase) return <Setup />;
  if (loadErr && !p) return <div className="notice">상품을 불러오지 못했어요. 잠시 뒤 새로고침해 주세요. ({loadErr})</div>;
  if (p === undefined) return <p className="loading">불러오는 중…</p>;
  if (p === null) return <div className="notice">상품을 찾을 수 없어요. <Link href="/">목록으로</Link></div>;

  const lpDays = Math.round(p.list_price_day_ratio * p.days_collected);
  const real = p.real_discount;
  const realMed = p.real_discount_median ?? 0;
  const shown = range ? hist.slice(-range) : hist;
  const wished = wishes.has(p.id);

  async function saveWatch() {
    if (!supabase || !p) return;
    if (!session) { router.push('/login'); return; }
    const t = Number(String(target).replace(/[^0-9]/g, ''));
    if (!t) { setMsg({ ok: false, text: '목표가를 숫자로 입력해 주세요.' }); return; }
    if (!nTarget && !nLow) { setMsg({ ok: false, text: '알림 조건을 하나 이상 골라 주세요.' }); return; }
    const { data, error } = await supabase.from('watchlists')
      .upsert({ user_id: session.user.id, product_id: p.id, target_price: t, notify_target: nTarget, notify_low: nLow }, { onConflict: 'user_id,product_id' })
      .select().single();
    if (error) { setMsg({ ok: false, text: `저장하지 못했어요: ${error.message}` }); return; }
    setWatch(data as Watch);
    setMsg({ ok: true, text: `${won(t)} 이하가 되면 알려드릴게요. 가격은 매일 00:05에 갱신돼요.` });
  }

  async function removeWatch() {
    if (!supabase || !watch) return;
    await supabase.from('watchlists').delete().eq('id', watch.id);
    setWatch(null); setMsg({ ok: true, text: '가격 알림을 해제했어요.' });
  }

  return (
    <>
      <Link className="back" href="/">행거로 돌아가기</Link>
      <section className="card">
        <div className="dtop">
          <div className="minitag"><div className="tag"><GradeDot p={p} /><Pic p={p} /><Stickers p={p} /></div></div>
          <div>
            <div className="sub">{p.platform}에서 판매 중 · {md(p.first_collected_date)}부터 {p.days_collected}일 기록 (가상 데이터)</div>
            <h1>{p.name}</h1>
            <div className="three">
              <div><small>{noDiscount(p) ? '현재 가격' : '현재 할인가'}</small><b>{num(p.current_price)}원</b>{p.coupon_price ? <small className="cpn">쿠폰 적용 시 {num(p.coupon_price)}원</small> : null}</div>
              <div><small>정가</small><b style={noDiscount(p) ? { color: '#8b929c' } : { color: '#8b929c', textDecoration: 'line-through' }}>{num(p.list_price)}원</b></div>
              <div><small>역대 최저가 ({md(p.all_time_low_date)})</small><b style={{ color: 'var(--low)' }}>{num(p.all_time_low)}원</b></div>
            </div>
            <div className="acts-row">
              <button className="btn orange" type="button" onClick={() => document.getElementById('watch')?.scrollIntoView({ behavior: 'smooth' })}>
                {watch ? `알림 설정됨 (${num(watch.target_price)}원)` : '가격 알림 받기'}
              </button>
              <button className="btn line" type="button" aria-pressed={wished}
                onClick={() => (session ? toggleWish(p.id, p.current_price) : router.push('/login'))}>{wished ? '♥ 찜함' : '♡ 찜하기'}</button>
              <a className="btn line" href={p.product_url} target="_blank" rel="noopener noreferrer">{p.platform}에서 보기</a>
            </div>
          </div>
        </div>
      </section>

      <section className="card bigtape">
        <h2>이 상품을 줄자로 재면</h2>
        <Tape p={p} />
        {p.raised_before_sale && p.raised_peak && (
          <div className="warnbox">할인 직전 35일 안에 최고 {num(p.raised_peak)}원까지 가격을 올렸다가 내렸어요. 그래서 기준가를 올리기 전 가격으로 다시 잡았어요.</div>
        )}
        <div className="explain">
          <div>쇼핑몰이 말하는 할인<b style={{ color: 'var(--inflated)' }}>{pct(p.display_discount)}</b>정가 {num(p.list_price)}원 기준</div>
          {noDiscount(p) && real >= 0 ? (
            <div>할인 직전 기준가 대비<b>할인 없음</b>쇼핑몰이 지금 할인을 표시하지 않았어요</div>
          ) : (
            <div>할인 직전 기준가 대비
              <b style={{ color: real >= 0.1 ? 'var(--real)' : real <= -0.05 ? 'var(--inflated)' : 'var(--ink)' }}>{real < 0 ? `${pct(-real)} 비쌈` : pct(real)}</b>
              기준가 {num(p.base_price)}원 · {REF_SOURCE[p.ref_source ?? 'effective']}{p.coupon_price ? ' · 쿠폰 적용가로 비교' : ''}</div>
          )}
          <div>최근 90일 중앙값 대비
            <b style={{ color: realMed >= 0.1 ? 'var(--real)' : 'var(--ink)' }}>{realMed < 0 ? `${pct(-realMed)} 비쌈` : pct(realMed)}</b>
            중앙값 {num(p.median_90 ?? p.base_price)}원 · 90일 중 지금보다 싼 날 {pct(p.pct_rank_90 ?? 0)}</div>
          <div>정가로 팔린 날<b>{lpDays}일 / {p.days_collected}일</b>{verdict(p)}</div>
        </div>
      </section>

      <div className="cols">
        <section className="card">
          <h2>날짜별 가격</h2>
          <div className="quick" role="group" aria-label="기간">
            {([7, 30, 0] as Range[]).map((r) => (
              <button key={r} type="button" onClick={() => setRange(r)} style={range === r ? { background: 'var(--ink)', color: '#fff' } : undefined}>
                {r ? `${r}일` : '전체'}</button>))}
          </div>
          <PriceChart h={shown} list={p.list_price} />
          {shown.some((d) => d.coupon_price) && <p className="chart-note">쿠폰이 있던 날은 쿠폰 적용가(실제로 내는 돈)로 그렸어요.</p>}
          {same.length > 1 && (
            <>
              <h2 style={{ marginTop: 18 }}>다른 쇼핑몰 가격</h2>
              <div className="cmp">
                {same.map((s, i) => (
                  <Link key={s.id} href={`/products/${s.id}`}>
                    <div className={s.id === p.id ? 'me-row' : ''}>
                      <span>{s.platform}{i === 0 ? ' (가장 쌈)' : ''}{s.id === p.id ? ' · 지금 보는 상품' : ''}</span><b>{num(s.current_price)}원</b>
                    </div>
                  </Link>))}
              </div>
            </>
          )}
          {!p.model_id && <p className="srcnote">이 상품은 상품명에 품번이 없어서 아직 다른 쇼핑몰 상품과 연결되지 않았어요 (AI 품번 정규화 대상).</p>}
        </section>

        <section className="card" id="watch">
          <div className="ai"><b>AI 한 줄 요약{ai?.source === 'rule' ? ' (OpenAI 키가 없어 규칙으로 만든 문장)' : ''}</b>{ai ? ai.text : '요약을 만드는 중…'}</div>
          <h2>가격 알림</h2>
          <label htmlFor="tgt" style={{ color: 'var(--ink-2)', fontSize: 13 }}>이 가격 이하가 되면 알려주세요</label>
          <input className="field" id="tgt" inputMode="numeric" value={target ? num(Number(String(target).replace(/[^0-9]/g, '')) || 0) : ''}
            onChange={(e) => setTarget(e.target.value.replace(/[^0-9]/g, ''))} />
          <div className="quick">
            <button type="button" onClick={() => setTarget(String(p.all_time_low))}>역대 최저가</button>
            <button type="button" onClick={() => setTarget(String(Math.round((p.current_price * 0.9) / 100) * 100))}>지금보다 10% 아래</button>
            <button type="button" onClick={() => setTarget(String(Math.round((p.base_price * 0.8) / 100) * 100))}>평소 가격의 80%</button>
          </div>
          <label className="c"><input type="checkbox" checked={nTarget} onChange={() => setNTarget(!nTarget)} />목표가 이하로 내려가면</label>
          <label className="c"><input type="checkbox" checked={nLow} onChange={() => setNLow(!nLow)} />역대 최저가를 새로 찍으면</label>
          <button className="btn" type="button" style={{ width: '100%', marginTop: 8 }} onClick={saveWatch}>
            {session ? (watch ? '알림 수정' : '알림 저장') : '로그인하고 알림 받기'}</button>
          {watch && <button className="btn line" type="button" style={{ width: '100%', marginTop: 8 }} onClick={removeWatch}>알림 해제</button>}
          {msg && <div className={msg.ok ? 'okbox' : 'errbox'}>{msg.text}</div>}
        </section>
      </div>
    </>
  );
}
