import { NextResponse } from 'next/server';
import { serviceClient } from '@/lib/supabase';
import { callOpenAI, hasOpenAI } from '@/lib/openai';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: { idx: { type: 'integer' }, style_code: { type: ['string', 'null'] } },
        required: ['idx', 'style_code'],
        additionalProperties: false,
      },
    },
  },
  required: ['items'],
  additionalProperties: false,
};

/**
 * POST /api/normalize  (로그인 사용자만: Authorization: Bearer <access_token>)
 * 품번이 없는 상품(데모몰C)의 상품명을 보고, OpenAI가 모델 목록에서 같은 상품의 품번을 고른다.
 * 결과를 products.model_id 에 저장하고, 시뮬레이터가 아는 정답(sim_products.true_model_id)과 비교해 정확도를 돌려준다.
 */
export async function POST(req: Request) {
  const admin = serviceClient();
  if (!admin) return NextResponse.json({ error: '서버에 SUPABASE_SERVICE_ROLE_KEY가 없어요' }, { status: 500 });
  if (!hasOpenAI()) return NextResponse.json({ error: '서버에 OPENAI_API_KEY가 없어요' }, { status: 400 });

  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const { data: who } = token ? await admin.auth.getUser(token) : { data: { user: null } };
  if (!who.user) return NextResponse.json({ error: '로그인이 필요해요' }, { status: 401 });

  const { data: targets } = await admin.from('products').select('id, name').eq('is_demo', true).is('model_id', null).order('id');
  const { data: models } = await admin.from('models').select('id, brand, model_name, style_code, category').eq('is_demo', true);
  if (!targets?.length) return NextResponse.json({ processed: 0, matched: 0, correct: 0, accuracy: 100, note: '정규화할 상품이 없어요' });

  const byCode = new Map((models ?? []).map((m) => [m.style_code as string, m.id as number]));
  const catalog = (models ?? []).map((m) => `${m.style_code} | ${m.brand} | ${m.model_name} | ${m.category}`).join('\n');
  const results = new Map<number, number | null>();

  for (let i = 0; i < targets.length; i += 20) {
    const batch = targets.slice(i, i + 20);
    const out = await callOpenAI({
      system: '패션 상품명을 보고 아래 모델 목록에서 같은 상품의 품번(style_code)을 고른다. '
        + '브랜드, 품목, 색이 모두 같아야 같은 상품이다. 색은 영어(BLACK)와 한국어(블랙)가 섞여 있을 수 있다. '
        + '확실하지 않으면 null 을 쓴다.\n\n모델 목록 (품번 | 브랜드 | 모델명 | 카테고리):\n' + catalog,
      user: batch.map((t, k) => `${k}. ${t.name}`).join('\n'),
      schema: { name: 'matches', schema: SCHEMA },
      maxTokens: 4000,
    });
    const items = (JSON.parse(out).items ?? []) as { idx: number; style_code: string | null }[];
    for (const it of items) {
      const t = batch[it.idx];
      if (t) results.set(t.id as number, it.style_code ? byCode.get(it.style_code) ?? null : null);
    }
  }

  let matched = 0;
  for (const [pid, mid] of results) {
    if (mid) { matched++; await admin.from('products').update({ model_id: mid }).eq('id', pid); }
  }
  const { data: truth } = await admin.from('sim_products').select('product_id, true_model_id').in('product_id', targets.map((t) => t.id));
  const correct = (truth ?? []).filter((t) => results.get(t.product_id as number) === t.true_model_id).length;
  return NextResponse.json({
    processed: targets.length, matched, correct,
    accuracy: Math.round((correct / targets.length) * 1000) / 10,
  });
}
