import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { serviceClient } from '@/lib/supabase-server';
import { callOpenAI, hasOpenAI } from '@/lib/openai';
import { GRADE, pct, verdict, won } from '@/lib/format';
import type { ProductCard } from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * GET /api/summary?id=상품번호
 * "지금 사도 될까?" 한 줄 요약. DB에 계산된 숫자만 OpenAI에 넘겨서 숫자를 지어내지 못하게 한다.
 * 통계가 바뀌지 않았으면 저장된 요약을 다시 쓴다. OpenAI 키가 없으면 규칙 기반 문장을 돌려준다.
 * 로그인 없이 부를 수 있는 주소라서, 결과를 저장할 수 없을 때(service_role 키 없음)는 OpenAI 를 부르지 않는다 (비용 보호).
 */
export async function GET(req: Request) {
  const id = Number(new URL(req.url).searchParams.get('id'));
  if (!id) return NextResponse.json({ error: 'id가 필요해요' }, { status: 400 });
  const admin = serviceClient();
  const db = admin ?? supabase;
  if (!db) return NextResponse.json({ error: 'Supabase 설정이 없어요' }, { status: 500 });

  const { data: p } = await db.from('product_cards').select('*').eq('id', id).maybeSingle();
  if (!p) return NextResponse.json({ error: '상품이 없어요' }, { status: 404 });
  const card = p as ProductCard;

  // 저장된 요약이 통계보다 새것이면 그대로 쓴다
  if (admin) {
    const { data: st } = await admin.from('product_stats').select('ai_summary, ai_summary_at, updated_at').eq('product_id', id).single();
    if (st?.ai_summary && st.ai_summary_at && st.ai_summary_at >= st.updated_at) {
      return NextResponse.json({ summary: st.ai_summary, source: 'cache' });
    }
  }

  if (!hasOpenAI() || !admin) return NextResponse.json({ summary: verdict(card), source: 'rule' });

  const lpDays = Math.round(card.list_price_day_ratio * card.days_collected);
  const facts = [
    `상품: ${card.name}`,
    `판정: ${GRADE[card.trust_grade].label}`,
    `지금 가격: ${won(card.current_price)}`,
    `쇼핑몰 표시 정가: ${won(card.list_price)} (표시 할인율 ${pct(card.display_discount)})`,
    `기준가(할인 직전 20일 중 3일 이상 유지된 최저가): ${won(card.base_price)} (기준가 대비 ${card.real_discount < 0 ? pct(-card.real_discount) + ' 비쌈' : pct(card.real_discount) + ' 쌈'})`,
    `최근 90일 중앙값: ${won(card.median_90 ?? card.base_price)} (중앙값 대비 ${pct(card.real_discount_median ?? 0)})`,
    card.coupon_price ? `쿠폰 적용가: ${won(card.coupon_price)} (실제로 내는 돈)` : '쿠폰: 없음',
    card.raised_before_sale ? `할인 직전 35일 안에 최고 ${won(card.raised_peak ?? 0)}까지 가격을 올렸다가 내림 (미리 올려두기)` : '할인 직전 가격 인상: 없음',
    `역대 최저가: ${won(card.all_time_low)} (${card.all_time_low_date})`,
    `지금이 역대 최저가인가: ${card.is_all_time_low ? '예' : '아니오'}`,
    `기록 일수: ${card.days_collected}일, 그중 정가로 팔린 날: ${lpDays}일`,
  ].join('\n');

  try {
    const summary = await callOpenAI({
      system: '너는 패션 할인 상품의 가격 기록을 보고 "지금 사도 될까?"를 한국어 한두 문장(80자 안팎)으로 조언한다. '
        + '주어진 숫자만 쓰고 새로운 숫자나 사실을 지어내지 않는다. 존댓말 "~요"체로 쓴다.',
      user: facts,
      maxTokens: 600,
    });
    await admin.from('product_stats').update({ ai_summary: summary, ai_summary_at: new Date().toISOString() }).eq('product_id', id);
    return NextResponse.json({ summary, source: 'openai' });
  } catch (e) {
    return NextResponse.json({ summary: verdict(card), source: 'rule', error: (e as Error).message });
  }
}
