'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { supabase } from '@/lib/supabase';
import { authError } from '@/lib/format';
import Setup from '@/components/Setup';

export default function Signup() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [nick, setNick] = useState('');
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!supabase) return <Setup />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setErr('');
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('이메일 주소를 끝까지 입력해 주세요.');
    if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return setErr('비밀번호는 영문과 숫자를 섞어 8자 이상으로 만들어 주세요.');
    if (pw !== pw2) return setErr('비밀번호 확인이 일치하지 않아요.');
    if (nick.trim().length < 2 || nick.trim().length > 20) return setErr('닉네임은 2~20자로 정해 주세요.');
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({ email, password: pw, options: { data: { nickname: nick.trim() } } });
    setBusy(false);
    if (error) return setErr(authError(error.message));
    if (data.session) router.push('/me');
    else setDone(true); // 이메일 인증을 켜 둔 경우
  }

  if (done) {
    return (
      <div className="auth"><div className="tag">
        <h1>메일을 확인해 주세요</h1>
        <p>{email}로 인증 링크를 보냈어요. 링크를 누른 뒤 로그인하면 됩니다.</p>
        <Link className="btn orange" href="/login" style={{ display: 'block', textAlign: 'center' }}>로그인하러 가기</Link>
      </div></div>
    );
  }

  return (
    <form className="auth" onSubmit={submit} noValidate>
      <div className="tag">
        <h1>회원가입</h1>
        <p>이메일과 비밀번호만 있으면 돼요.</p>
        <label htmlFor="em">이메일</label>
        <input id="em" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label htmlFor="pw">비밀번호</label>
        <input id="pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <div className="hint">영문과 숫자를 섞어 8자 이상</div>
        <label htmlFor="pw2">비밀번호 확인</label>
        <input id="pw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        <label htmlFor="nick">닉네임</label>
        <input id="nick" value={nick} onChange={(e) => setNick(e.target.value)} maxLength={20} />
        {err && <div className="err">{err}</div>}
        <button className="btn orange" disabled={busy}>{busy ? '가입 중…' : '가입하기'}</button>
        <Link className="btn line" href="/login" style={{ display: 'block', textAlign: 'center', marginTop: 10 }}>이미 계정이 있어요</Link>
      </div>
    </form>
  );
}
