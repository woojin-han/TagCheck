'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { Notification } from '@/lib/types';

interface AppState {
  ready: boolean;
  session: Session | null;
  nickname: string;
  isAdmin: boolean; // app_admins 에 등록된 사용자 (하루 지나기, AI 정규화 버튼이 보인다)
  wishes: Map<number, number>; // product_id → 찜할 때 가격
  notis: Notification[];
  unread: number;
  toggleWish: (productId: number, price: number) => Promise<boolean>;
  reloadNotis: () => Promise<void>;
  markRead: (id?: number) => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error('AppStateProvider 안에서만 쓸 수 있어요');
  return v;
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [nickname, setNickname] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [wishes, setWishes] = useState<Map<number, number>>(new Map());
  const [notis, setNotis] = useState<Notification[]>([]);
  const uid = session?.user.id;

  useEffect(() => {
    if (!supabase) { setReady(true); return; }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const reloadNotis = useCallback(async () => {
    if (!supabase || !uid) { setNotis([]); return; }
    const { data } = await supabase.from('notifications').select('*')
      .order('created_at', { ascending: false }).limit(50);
    setNotis((data as Notification[]) ?? []);
  }, [uid]);

  // 로그인하면 닉네임, 찜, 알림을 불러오고 새 알림을 실시간으로 받는다
  useEffect(() => {
    if (!supabase || !uid) { setNickname(''); setIsAdmin(false); setWishes(new Map()); setNotis([]); return; }
    const sb = supabase;
    sb.from('profiles').select('nickname').eq('id', uid).maybeSingle()
      .then(({ data }) => setNickname(data?.nickname ?? session?.user.email?.split('@')[0] ?? ''));
    sb.from('app_admins').select('user_id').eq('user_id', uid).maybeSingle().then(({ data }) => setIsAdmin(!!data));
    sb.from('wishlists').select('product_id, price_at_wish')
      .then(({ data }) => setWishes(new Map((data ?? []).map((w) => [w.product_id as number, w.price_at_wish as number]))));
    reloadNotis();
    const ch = sb.channel(`noti-${uid}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` },
        (payload) => setNotis((prev) => [payload.new as Notification, ...prev]))
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [uid, reloadNotis, session?.user.email]);

  const toggleWish = useCallback(async (productId: number, price: number) => {
    if (!supabase || !uid) return false;
    const next = new Map(wishes);
    if (wishes.has(productId)) {
      next.delete(productId); setWishes(next);
      const { error } = await supabase.from('wishlists').delete().eq('product_id', productId);
      if (error) setWishes(wishes);
    } else {
      next.set(productId, price); setWishes(next);
      const { error } = await supabase.from('wishlists').insert({ user_id: uid, product_id: productId, price_at_wish: price });
      if (error) setWishes(wishes);
    }
    return true;
  }, [uid, wishes]);

  const markRead = useCallback(async (id?: number) => {
    if (!supabase || !uid) return;
    setNotis((prev) => prev.map((n) => (id === undefined || n.id === id ? { ...n, is_read: true } : n)));
    let q = supabase.from('notifications').update({ is_read: true }).eq('is_read', false);
    if (id !== undefined) q = q.eq('id', id);
    await q;
  }, [uid]);

  const signOut = useCallback(async () => { await supabase?.auth.signOut(); }, []);

  return (
    <Ctx.Provider value={{
      ready, session, nickname, isAdmin, wishes, notis, unread: notis.filter((n) => !n.is_read).length,
      toggleWish, reloadNotis, markRead, signOut,
    }}>
      {children}
    </Ctx.Provider>
  );
}
