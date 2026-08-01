/**
 * Optional LLM re-ranking layer for API 7.
 *
 * The recommender is fully functional without an API key — that is the default
 * state of this environment. When `ANTHROPIC_API_KEY` is absent this module
 * short-circuits and the caller keeps the algorithmic ranking untouched. When a
 * key IS present the top candidates are sent to the Claude Messages API, which
 * re-orders them and writes a one-line reason per movie.
 *
 * Every failure mode — no key, network error, timeout, non-2xx, refusal,
 * unparseable body, wrong shape — degrades to the algorithmic ranking. An AI
 * outage must never turn a working recommendation into a 500.
 *
 * Uses the global `fetch` (Node 18+) on purpose: no extra npm dependency.
 */
import { env } from '../config/env.js';

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';
const REQUEST_TIMEOUT_MS = 8000;
const MAX_TOKENS = 1024;

/** Structured-output schema: the model must answer with exactly this shape. */
const RANKING_SCHEMA = {
  type: 'object',
  properties: {
    rankings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          movie_id: { type: 'integer' },
          reason: { type: 'string' },
        },
        required: ['movie_id', 'reason'],
        additionalProperties: false,
      },
    },
  },
  required: ['rankings'],
  additionalProperties: false,
};

const SYSTEM_PROMPT = [
  'You re-rank movie recommendations for a cinema ticket booking app.',
  'You are given a shortlist that an algorithm already scored, plus a summary of what the user has actually booked.',
  'Re-order the shortlist so the most compelling picks come first, and write one short sentence per movie',
  'explaining why THIS user would enjoy it. Ground every reason in the supplied data — never invent plot',
  'details, cast, ratings or release facts. Return every movie_id you were given, exactly once.',
].join(' ');

/** True when the LLM path is configured at all. */
export function isAiEnabled() {
  return Boolean(env.anthropicApiKey);
}

/** Tolerates a model that wraps JSON in a markdown fence despite the schema. */
function stripFences(text) {
  const trimmed = text.trim();
  if (!trimmed.startsWith('```')) return trimmed;
  return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
}

function buildPrompt(candidates, history) {
  const shortlist = candidates.map((item) => ({
    movie_id: item.movie_id,
    title: item.title,
    genres: item.genres,
    language: item.language,
    rating: item.rating,
    algorithmic_score: item.score,
    signals: item.signals,
  }));

  return [
    '<user_history>',
    JSON.stringify(history, null, 2),
    '</user_history>',
    '',
    '<shortlist>',
    JSON.stringify(shortlist, null, 2),
    '</shortlist>',
    '',
    `Return all ${shortlist.length} movies as a "rankings" array, best first, each with a one-sentence reason.`,
  ].join('\n');
}

/**
 * @returns {Promise<{ok: true, rankings: Array<{movie_id: number, reason: string}>, model: string}
 *                  | {ok: false, reason: string}>}
 */
export async function rerankWithClaude({ candidates = [], history = {} } = {}) {
  if (!isAiEnabled()) return { ok: false, reason: 'no_api_key' };
  if (candidates.length === 0) return { ok: false, reason: 'no_candidates' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(ANTHROPIC_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'x-api-key': env.anthropicApiKey,
        'anthropic-version': ANTHROPIC_VERSION,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: env.anthropicModel,
        max_tokens: MAX_TOKENS,
        // Re-ranking a scored shortlist is a shallow task; thinking would only
        // add latency inside an 8s budget.
        thinking: { type: 'disabled' },
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: buildPrompt(candidates, history) }],
        output_config: { format: { type: 'json_schema', schema: RANKING_SCHEMA } },
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      console.error(`[ai] Claude returned ${response.status}: ${detail.slice(0, 300)}`);
      return { ok: false, reason: `http_${response.status}` };
    }

    const body = await response.json();

    // A safety refusal is a successful HTTP 200 with no usable content.
    if (body?.stop_reason === 'refusal') return { ok: false, reason: 'model_refusal' };

    const text = (Array.isArray(body?.content) ? body.content : [])
      .filter((block) => block?.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text)
      .join('')
      .trim();

    if (!text) return { ok: false, reason: 'empty_response' };

    let parsed;
    try {
      parsed = JSON.parse(stripFences(text));
    } catch {
      return { ok: false, reason: 'unparseable_json' };
    }

    if (!Array.isArray(parsed?.rankings)) return { ok: false, reason: 'unexpected_shape' };

    const rankings = parsed.rankings
      .filter((entry) => entry && Number.isFinite(Number(entry.movie_id)))
      .map((entry) => ({
        movie_id: Number(entry.movie_id),
        reason: typeof entry.reason === 'string' ? entry.reason.trim() : '',
      }));

    if (rankings.length === 0) return { ok: false, reason: 'no_usable_rankings' };

    return { ok: true, rankings, model: body?.model ?? env.anthropicModel };
  } catch (err) {
    const reason = err?.name === 'AbortError' ? 'timeout' : 'request_failed';
    console.error(`[ai] re-ranking ${reason}:`, err?.message ?? err);
    return { ok: false, reason };
  } finally {
    clearTimeout(timer);
  }
}
