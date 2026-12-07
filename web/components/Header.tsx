'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useApp } from './AppState';
import { supabase } from '@/lib/supabase';

/** 데이터가 바뀌었을 때(하루 지나기 등) 화면들이 다시 불러오도록 알리는 이벤트 */
export const DATA_EVENT = 'tagcheck:data';

const ListIcon = () => (
  <svg width="16" height="14" viewBox="0 0 16 14" aria-hidden="true">
    <path d="M1 2h14M1 7h14M1 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export default function Header() {
  const { session, nickname, isAdmin, notis, unread, markRead, signOut, reloadNotis } = useApp();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [bell, setBell] = useState(false);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) { setMenu(false); setBell(false); } };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenu(false); setBell(false); } };
    document.addEventListener('click', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', esc); };
  }, []);

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 5000); return () => clearTimeout(t); }, [toast]);

  async function nextDay() {
    if (!supabase || busy) return;
    setBusy(true); setMenu(false);
    const { data, error } = await supabase.rpc('sim_next_day');
    setBusy(false);
    if (error) { setToast(`하루 지나기 실패: ${error.message}`); return; }
    const r = data as { date: string; new_lows: number; notifications: number };
    setToast(`${r.date} 가격이 나왔어요. 새 최저가 ${r.new_lows}개, 내 알림 ${r.notifications}개`);
    window.dispatchEvent(new Event(DATA_EVENT));
    reloadNotis();
  }

  function search(e: FormEvent) {
    e.preventDefault();
    router.push(q.trim() ? `/?q=${encodeURIComponent(q.trim())}` : '/');
  }

  return (
    <header>
      <div className="wrap hd" ref={box}>
        <div className="mnav">
          <button className="mnav-btn" type="button" aria-label="메뉴" aria-expanded={menu}
            onClick={(e) => { e.stopPropagation(); setMenu(!menu); setBell(false); }}><ListIcon /></button>
          {menu && (
            <div className="mnav-menu" onClick={() => setMenu(false)}>
              <Link href="/">홈</Link>
              <Link href="/me">마이 (관심 상품, 찜, 알림)</Link>
              {session ? (
                <>
                  {isAdmin && <button type="button" onClick={nextDay} disabled={busy}>{busy ? '계산 중…' : '하루 지나기 (관리자)'}</button>}
                  <button type="button" onClick={() => { signOut(); router.push('/'); }}>로그아웃</button>
                </>
              ) : (
                <>
                  <Link href="/login">로그인</Link>
                  <Link href="/signup">회원가입</Link>
                </>
              )}
            </div>
          )}
        </div>
        <Link className="logo" href="/">택체크 <b>진짜?</b></Link>
        <span className="demochip" title="이 화면의 상품과 가격은 모두 시연용 가상 데이터입니다">가상 데이터</span>
        <form className="search" onSubmit={search} role="search">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="상품명, 브랜드, 품번으로 찾기" aria-label="검색" />
        </form>
        <div className="tools">
          {session && (
            <>
              <button className="ib" type="button" aria-label={`알림 ${unread}개`} aria-expanded={bell}
                onClick={(e) => { e.stopPropagation(); setBell(!bell); setMenu(false); }}>
                🔔{unread > 0 && <span className="cnt">{unread > 99 ? '99+' : unread}</span>}
              </button>
              {bell && (
                <div className="drop">
                  <h3>알림 {unread > 0 && <button type="button" className="linkbtn" onClick={() => markRead()}>모두 읽음</button>}</h3>
                  {notis.length === 0 && <p className="empty">아직 알림이 없어요. 상품 상세에서 가격 알림을 걸어 보세요.</p>}
                  {notis.slice(0, 8).map((n) => (
                    <Link key={n.id} href={`/products/${n.product_id}`} className={`ni ${n.is_read ? '' : 'new'}`}
                      onClick={() => { markRead(n.id); setBell(false); }}>
                      <span>{n.type === 'all_time_low' ? '★' : '◎'}</span>
                      <div>{n.message}<small>{new Date(n.created_at).toLocaleString('ko-KR')}</small></div>
                    </Link>
                  ))}
                  <Link href="/me?tab=noti" className="allnoti" onClick={() => setBell(false)}>전체 알림 보기</Link>
                </div>
              )}
              <Link className="ib" href="/me?tab=wish" aria-label="찜 목록">♡</Link>
            </>
          )}
          {session
            ? <Link className="btn line" href="/me">{nickname || '마이'}</Link>
            : <Link className="btn line" href="/login">로그인</Link>}
        </div>
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}
    </header>
  );
}
