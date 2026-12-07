'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { ProductCard, Watch } from '@/lib/types';
import { num } from '@/lib/format';
import { useApp } from '@/components/AppState';
import { DATA_EVENT } from '@/components/Header';
import TagCard from '@/components/TagCard';
import Setup from '@/components/Setup';

type Tab = 'watch' | 'wish' | 'noti';

function Me() {
  const router = useRouter();
  const params = useSearchParams();
  const { ready, session, nickname, isAdmin, wishes, notis, unread, markRead, reloadNotis } = useApp();
  const [tab, setTab] = useState<Tab>((params.get('tab') as Tab) || 'watch');
  const [cards, setCards] = useState<Map<number, ProductCard>>(new Map());
  const [watches, setWatches] = useState<Watch[]>([]);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => { const t = params.get('tab') as Tab; if (t) setTab(t); }, [params]);
  useEffect(() => { if (ready && !session) router.replace('/login'); }, [ready, session, router]);

  const load = useCallback(async () => {
    if (!supabase || !session) return;
    const { data: w } = await supabase.from('watchlists').select('*').order('created_at', { ascending: false });
    const ws = (w as Watch[]) ?? [];
    setWatches(ws);
    const ids = Array.from(new Set([...ws.map((x) => x.product_id), ...Array.from(wishes.keys()), ...notis.map((n) => n.product_id)]));
    if (ids.length) {
      const { data } = await supabase.from('product_cards').select('*').in('id', ids);
      setCards(new Map(((data as ProductCard[]) ?? []).map((c) => [c.id, c])));
    }
  }, [session, wishes, notis]);

  useEffect(() => { load(); window.addEventListener(DATA_EVENT, load); return () => window.removeEventListener(DATA_EVENT, load); }, [load]);

  if (!supabase) return <Setup />;
  if (!session) return <p className="loading">로그인 화면으로 이동하는 중…</p>;

  async function nextDay() {
    if (!supabase) return;
    setBusy('day'); setMsg(null);
    const { data, error } = await supabase.rpc('sim_next_day');
    setBusy('');
    if (error) return setMsg({ ok: false, text: `하루 지나기 실패: ${error.message}` });
    const r = data as { date: string; new_lows: number; notifications: number };
    setMsg({ ok: true, text: `${r.date} 가격이 나왔어요. 새 최저가 ${r.new_lows}개, 새 알림 ${r.notifications}개` });
    window.dispatchEvent(new Event(DATA_EVENT));
    reloadNotis();
  }

  async function normalize() {
    if (!session) return;
    setBusy('ai'); setMsg(null);
    try {
      const res = await fetch('/api/normalize', { method: 'POST', headers: { Authorization: `Bearer ${session.access_token}` } });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || res.statusText);
      setMsg({ ok: true, text: `AI 품번 정규화: ${j.processed}개 중 ${j.matched}개 연결, 정답률 ${j.accuracy}% (정답 ${j.correct}개)` });
      window.dispatchEvent(new Event(DATA_EVENT));
    } catch (e) {
      setMsg({ ok: false, text: `AI 품번 정규화 실패: ${(e as Error).message}` });
    } finally { setBusy(''); }
  }

  const wishList = Array.from(wishes.keys()).map((id) => cards.get(id)).filter(Boolean) as ProductCard[];

  return (
    <section className="me">
      <h1>{nickname || '내'} 행거</h1>
      {isAdmin && <div className="card tools-card" style={{ marginTop: 10 }}>
        <p><b>시연 도구 (관리자만 보여요).</b> "하루 지나기"를 누르면 다음 날 가격이 생기고, 관심 상품 조건에 맞으면 알림이 옵니다. 새 최저가는 4번째까지 나와요.</p>
        <button className="btn orange" type="button" onClick={nextDay} disabled={!!busy}>{busy === 'day' ? '계산 중…' : '하루 지나기'}</button>
        <button className="btn line" type="button" onClick={normalize} disabled={!!busy}>{busy === 'ai' ? 'AI가 맞추는 중…' : 'AI 품번 정규화 실행'}</button>
        {msg && <div className={msg.ok ? 'okbox' : 'errbox'} style={{ flexBasis: '100%' }}>{msg.text}</div>}
      </div>}

      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'watch'} className={tab === 'watch' ? 'on' : ''} onClick={() => setTab('watch')}>관심 상품 {watches.length}</button>
        <button type="button" role="tab" aria-selected={tab === 'wish'} className={tab === 'wish' ? 'on' : ''} onClick={() => setTab('wish')}>찜 {wishes.size}</button>
        <button type="button" role="tab" aria-selected={tab === 'noti'} className={tab === 'noti' ? 'on' : ''} onClick={() => setTab('noti')}>알림 {unread}</button>
      </div>

      {tab === 'watch' && (watches.length === 0
        ? <p className="loading">아직 관심 상품이 없어요. 상품 상세에서 목표가를 정하고 알림을 저장해 보세요.</p>
        : <div className="rack"><div className="tags">{watches.map((w, i) => {
            const p = cards.get(w.product_id); if (!p) return null;
            const hit = p.current_price <= w.target_price;
            return <TagCard key={w.id} p={p} i={i} extra={
              <div className="goal" style={{ color: hit ? 'var(--real)' : 'var(--ink-2)' }}>
                {hit ? `목표 ${num(w.target_price)}원 도달` : `목표 ${num(w.target_price)}원까지 ${num(p.current_price - w.target_price)}원`}
              </div>} />;
          })}</div></div>)}

      {tab === 'wish' && (wishList.length === 0
        ? <p className="loading">찜한 상품이 없어요. 가격택의 ♡를 눌러 보세요.</p>
        : <div className="rack"><div className="tags">{wishList.map((p, i) => {
            const at = wishes.get(p.id) ?? p.current_price; const d = p.current_price - at;
            return <TagCard key={p.id} p={p} i={i} extra={
              <div className="goal" style={{ color: d < 0 ? 'var(--real)' : 'var(--ink-2)' }}>
                찜할 때 {num(at)}원 {d < 0 ? `▼${num(-d)}원` : d > 0 ? `▲${num(d)}원` : '그대로'}
              </div>} />;
          })}</div></div>)}

      {tab === 'noti' && (
        <div className="card notilist" style={{ marginTop: 14, padding: 8 }}>
          {notis.length === 0 && <p className="empty">아직 알림이 없어요.</p>}
          {unread > 0 && <p style={{ textAlign: 'right', margin: '4px 8px' }}><button type="button" className="linkbtn" onClick={() => markRead()}>모두 읽음</button></p>}
          {notis.map((n) => (
            <Link key={n.id} href={`/products/${n.product_id}`} className={`ni ${n.is_read ? '' : 'new'}`} onClick={() => markRead(n.id)}>
              <span>{n.type === 'all_time_low' ? '★' : '◎'}</span>
              <div>{n.message}<small>{new Date(n.created_at).toLocaleString('ko-KR')} · {n.type === 'all_time_low' ? '역대 최저가 갱신' : '목표가 도달'}</small></div>
            </Link>))}
        </div>)}
    </section>
  );
}

export default function Page() {
  return <Suspense fallback={<p className="loading">불러오는 중…</p>}><Me /></Suspense>;
}
