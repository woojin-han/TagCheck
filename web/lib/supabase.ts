import { createClient, type SupabaseClient } from '@supabase/supabase-js';
// 브라우저와 서버 공용: 공개 anon 키만 쓴다. service_role 키는 lib/supabase-server.ts 에만 있다.

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** 환경변수가 없으면 null. 화면에서 설정 안내를 보여준다. */
export const supabase: SupabaseClient | null = url && anon ? createClient(url, anon) : null;

