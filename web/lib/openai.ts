/** OpenAI Responses API 호출 (서버 전용). 키는 OPENAI_API_KEY 환경변수에서만 읽는다. */
export const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-5-mini';

export function hasOpenAI() {
  return !!process.env.OPENAI_API_KEY;
}

interface CallOptions {
  system: string;
  user: string;
  schema?: { name: string; schema: Record<string, unknown> };
  maxTokens?: number;
}

export async function callOpenAI({ system, user, schema, maxTokens = 2000 }: CallOptions): Promise<string> {
  const body: Record<string, unknown> = {
    model: OPENAI_MODEL,
    input: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    max_output_tokens: maxTokens,
  };
  // gpt-5, o 시리즈 같은 추론 모델은 추론을 최소로 해서 빠르고 싸게 쓴다
  if (/^(gpt-5|o\d)/.test(OPENAI_MODEL)) body.reasoning = { effort: 'minimal' };
  if (schema) body.text = { format: { type: 'json_schema', name: schema.name, schema: schema.schema, strict: true } };

  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(j?.error?.message || `OpenAI 오류 ${res.status}`);
  // 응답의 output 배열에서 텍스트만 모은다
  const text = (j.output ?? [])
    .flatMap((o: { content?: { type: string; text?: string }[] }) => o.content ?? [])
    .filter((c: { type: string }) => c.type === 'output_text')
    .map((c: { text?: string }) => c.text ?? '')
    .join('');
  if (!text) throw new Error('OpenAI 응답에 텍스트가 없어요');
  return text.trim();
}
