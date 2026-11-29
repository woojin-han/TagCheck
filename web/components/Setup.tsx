/** Supabase 환경변수가 없을 때 보여주는 설정 안내 */
export default function Setup() {
  return (
    <div className="notice">
      <h2 style={{ margin: '0 0 8px' }}>Supabase 연결 설정이 필요해요</h2>
      <p style={{ margin: 0 }}>
        <code>NEXT_PUBLIC_SUPABASE_URL</code>과 <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> 환경변수를 넣어 주세요.
        로컬에서는 <code>web/.env.local</code>, Vercel에서는 Project Settings → Environment Variables에 넣습니다.
      </p>
    </div>
  );
}
