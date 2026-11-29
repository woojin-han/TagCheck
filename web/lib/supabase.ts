import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** 환경변수가 없으면 null. 화면에서 설정 안내를 보여준다. */
export const supabase: SupabaseClient | null = url && anon ? createClient(url, anon) : null;

/** 서버(API 라우트) 전용: service_role 키로 RLS 를 우회한다. 브라우저에서 부르지 말 것. */
export function serviceClient(): SupabaseClient | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}
