import 'server-only'; // 이 파일을 브라우저 코드에서 불러오면 빌드가 실패한다
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/** 서버(API 라우트) 전용: service_role 키로 RLS 를 우회한다. */
export function serviceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** 요청의 Bearer 토큰이 관리자(app_admins)의 것인지 확인한다. */
export async function isAdminRequest(admin: SupabaseClient, req: Request): Promise<boolean> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return false;
  const { data } = await admin.auth.getUser(token);
  if (!data.user) return false;
  const { data: row } = await admin.from('app_admins').select('user_id').eq('user_id', data.user.id).maybeSingle();
  return !!row;
}
