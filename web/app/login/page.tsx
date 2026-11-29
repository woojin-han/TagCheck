'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '@/lib/supabase';
import { authError } from '@/lib/format';
import { useApp } from '@/components/AppState';
import Setup from '@/components/Setup';

export default function Login() {
  const router = useRouter();
  const { session } = useApp();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (session) router.replace('/me'); }, [session, router]);
  if (!supabase) return <Setup />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setErr('');
    if (!/^\S+@\S+\.\S+$/.test(email)) { setErr('이메일 주소를 끝까지 입력해 주세요.'); return; }
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
    setBusy(false);
    if (error) setErr(authError(error.message));
    else router.push('/me');
  }

  return (
    <form className="auth" onSubmit={submit} noValidate>
      <div className="tag">
        <h1>로그인</h1>
        <p>찜과 가격 알림은 로그인하면 쓸 수 있어요.</p>
        <label htmlFor="em">이메일</label>
        <input id="em" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label htmlFor="pw">비밀번호</label>
        <input id="pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        {err && <div className="err">{err}</div>}
        <button className="btn orange" disabled={busy}>{busy ? '로그인 중…' : '로그인'}</button>
        <Link className="btn line" href="/signup" style={{ display: 'block', textAlign: 'center', marginTop: 10 }}>이메일로 회원가입</Link>
      </div>
    </form>
  );
}
