const CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';
const JEV_URL = 'https://openrouter.ai/api/alpha/decisions';

async function postJson(url, key, body, timeoutMs, signal) {
  const response = await fetch(url, {
    method: 'POST', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Model request failed (${response.status})`);
  return response.json();
}

function parseObject(content) {
  if (typeof content !== 'string') throw new Error('Model did not return text');
  const clean = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const value = JSON.parse(clean);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Model returned a non-object');
  return value;
}

export function createHarness(config = {}) {
  const key = config.apiKey || process.env.OPENROUTER_API_KEY;
  const model = config.model || process.env.INFINITE_GENERATION_MODEL;
  const jevEnabled = config.jevEnabled ?? process.env.INFINITE_JEV_ENABLED === '1';
  const decisionModel = config.decisionModel || process.env.INFINITE_JEV_MODEL || 'typesafe/jev-1.13';
  const timeoutMs = Number(config.timeoutMs || 25000);
  return {
    generationAvailable: Boolean(key && model),
    decisionAvailable: Boolean(key && jevEnabled),
    async generate({ skill, context, signal }) {
      if (!key || !model) return null;
      const response = await postJson(CHAT_URL, key, {
        model,
        messages: [
          { role: 'system', content: `${skill}\nReturn a single JSON object. No markdown. Follow the game schema and constraints exactly.` },
          { role: 'user', content: JSON.stringify(context) },
        ],
        response_format: { type: 'json_object' },
      }, timeoutMs, signal);
      return parseObject(response.choices?.[0]?.message?.content);
    },
    async decide({ state, options, purpose }) {
      if (!key || !jevEnabled || options.length < 2) return null;
      const criteria = Object.fromEntries(options.map(option => [option, option]));
      const response = await postJson(JEV_URL, key, {
        model: decisionModel,
        state,
        questions: { decision: { type: 'choice', instructions: purpose, criteria } },
      }, Math.min(timeoutMs, 8000));
      const answer = response.answers?.decision;
      const value = answer?.value ?? answer?.choice ?? answer?.answer;
      const confidence = answer?.confidence ?? answer?.probability ?? 0;
      if (options.includes(value) && Number(confidence) >= 0.65) return value;
      return null;
    },
  };
}
