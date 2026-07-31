/**
 * API 7 — hybrid movie recommendation.
 *
 * Four independent signals are computed per candidate, each normalised to 0..1
 * BEFORE weighting so that a raw peer count of 40 cannot drown out a rating of
 * 8.6. Every signal is returned alongside the score so the ranking is
 * inspectable rather than a black box.
 *
 * The LLM never chooses WHAT is recommended — the algorithm picks and scores
 * the shortlist; the model may only re-order it and explain it. That keeps the
 * endpoint fully functional with no API key configured.
 */
import { ApiError } from '../utils/ApiError.js';
import { keys, cached } from '../utils/cache.js';
import { userExists, listUserBookings } from '../models/booking.model.js';
import {
  getUserGenreAffinity,
  getUserWatchedMovieIds,
  getTrendingMovies,
  getCoBookedMovies,
  getBookableMovies,
} from '../models/analytics.model.js';
import { isAiEnabled, rerankWithClaude } from './ai.service.js';

/** Cached for 5 minutes — booking trends do not move faster than that. */
export const RECOMMENDATION_TTL = 300;

/** Weights for a user with booking history. Sum = 1.00. */
export const WEIGHTS = Object.freeze({
  collaborative: 0.4, // peers who booked what this user booked
  genre: 0.3, // overlap with genres the user pays for
  trend: 0.2, // recency-weighted booking volume
  rating: 0.1, // editorial rating
});

/**
 * Cold start: a user with no confirmed bookings has neither a collaborative nor
 * a genre signal, so the 0.70 those two carry would silently vanish and every
 * score would collapse towards zero. The remaining two signals are re-weighted
 * to sum to 1.00 instead. Sum = 1.00.
 */
export const COLD_START_WEIGHTS = Object.freeze({ trend: 0.7, rating: 0.3 });

const RESULT_SIZE = 10;
const AI_CANDIDATE_COUNT = 8;

/** Min-max style normaliser: every value becomes a share of the observed max. */
function normaliserFor(values) {
  const max = values.reduce((acc, v) => Math.max(acc, Number(v) || 0), 0);
  return (value) => (max > 0 ? Math.min(1, (Number(value) || 0) / max) : 0);
}

/**
 * Turns the raw genre weights into shares that sum to 1, so a movie's genre
 * score is "what fraction of this user's spend is in genres this movie has".
 */
function genreShares(rows) {
  const total = rows.reduce((sum, row) => sum + (Number(row.weight) || 0), 0);
  const shares = new Map();
  if (total <= 0) return shares;
  for (const row of rows) shares.set(row.genre, (Number(row.weight) || 0) / total);
  return shares;
}

function round(value, places = 4) {
  const factor = 10 ** places;
  return Math.round((Number(value) || 0) * factor) / factor;
}

/** Compact booking history for the LLM — only built when a key is configured. */
async function buildHistorySummary(userId, genreRows) {
  let recentTitles = [];
  try {
    const bookings = await listUserBookings(userId);
    recentTitles = [
      ...new Set(bookings.filter((b) => b.status === 'confirmed').map((b) => b.movie_title)),
    ].slice(0, 8);
  } catch (err) {
    console.error('[recommendations] history summary failed:', err.message);
  }

  return {
    recently_booked_titles: recentTitles,
    favourite_genres: genreRows.slice(0, 5).map((row) => ({
      genre: row.genre,
      seats_booked: Number(row.weight) || 0,
    })),
  };
}

/** Scores every bookable movie the user has not already seen. */
async function scoreCandidates(userId) {
  const [candidates, watchedIds, genreRows, trendingRows, coBookedRows] = await Promise.all([
    getBookableMovies(),
    getUserWatchedMovieIds(userId),
    getUserGenreAffinity(userId),
    getTrendingMovies(),
    getCoBookedMovies(userId),
  ]);

  // No confirmed bookings => no collaborative and no genre signal at all.
  const coldStart = watchedIds.length === 0;
  const weights = coldStart ? COLD_START_WEIGHTS : WEIGHTS;

  const watched = new Set(watchedIds.map(Number));
  const pool = candidates.filter((movie) => !watched.has(Number(movie.id)));

  const peerCounts = new Map(coBookedRows.map((row) => [Number(row.id), Number(row.peer_count) || 0]));
  const trendScores = new Map(trendingRows.map((row) => [Number(row.id), Number(row.trend_score) || 0]));
  const shares = genreShares(genreRows);

  // Normalise against the candidate pool, not the whole catalogue: the best
  // bookable option should score 1.0 on a signal even in a quiet week.
  const normalisePeers = normaliserFor(pool.map((m) => peerCounts.get(Number(m.id)) ?? 0));
  const normaliseTrend = normaliserFor(pool.map((m) => trendScores.get(Number(m.id)) ?? 0));

  const scored = pool.map((movie) => {
    const id = Number(movie.id);
    const genres = Array.isArray(movie.genres) ? movie.genres : [];
    const rating = Number(movie.rating) || 0;

    const peerCount = peerCounts.get(id) ?? 0;
    const trendScore = trendScores.get(id) ?? 0;
    const matchedGenres = genres.filter((genre) => shares.has(genre));

    const collaborative = coldStart ? 0 : normalisePeers(peerCount);
    const genre = coldStart
      ? 0
      : Math.min(1, matchedGenres.reduce((sum, g) => sum + (shares.get(g) ?? 0), 0));
    const trend = normaliseTrend(trendScore);
    const ratingScore = Math.min(1, rating / 10);

    const score = coldStart
      ? weights.trend * trend + weights.rating * ratingScore
      : WEIGHTS.collaborative * collaborative +
        WEIGHTS.genre * genre +
        WEIGHTS.trend * trend +
        WEIGHTS.rating * ratingScore;

    return {
      movie_id: id,
      title: movie.title,
      genres,
      language: movie.language,
      rating,
      poster_url: movie.poster_url,
      description: movie.description,
      score: round(score),
      signals: {
        collaborative: {
          peer_count: peerCount,
          normalised: round(collaborative),
          weight: coldStart ? 0 : WEIGHTS.collaborative,
          contribution: round(coldStart ? 0 : WEIGHTS.collaborative * collaborative),
        },
        genre: {
          matched_genres: matchedGenres,
          normalised: round(genre),
          weight: coldStart ? 0 : WEIGHTS.genre,
          contribution: round(coldStart ? 0 : WEIGHTS.genre * genre),
        },
        trend: {
          trend_score: trendScore,
          normalised: round(trend),
          weight: weights.trend,
          contribution: round(weights.trend * trend),
        },
        rating: {
          rating,
          normalised: round(ratingScore),
          weight: weights.rating,
          contribution: round(weights.rating * ratingScore),
        },
      },
    };
  });

  scored.sort((a, b) => b.score - a.score || b.rating - a.rating);

  return { scored, coldStart, weights, genreRows, candidatePool: pool.length };
}

/** Applies the LLM ordering on top of the algorithmic one, or leaves it alone. */
function applyRanking(items, rankings) {
  const byId = new Map(items.map((item) => [item.movie_id, item]));
  const ordered = [];

  for (const entry of rankings) {
    const item = byId.get(entry.movie_id);
    if (!item || ordered.includes(item)) continue; // ignore hallucinated / duplicate ids
    ordered.push({ ...item, reason: entry.reason || null, ranked_by: 'ai' });
    byId.delete(entry.movie_id);
  }

  // Anything the model dropped keeps its algorithmic position at the tail.
  for (const item of items) {
    if (byId.has(item.movie_id)) ordered.push({ ...item, reason: null, ranked_by: 'algorithmic' });
  }

  return ordered;
}

/** Builds the cacheable payload: score, optionally re-rank, then trim. */
async function buildRecommendations(userId) {
  const { scored, coldStart, weights, genreRows, candidatePool } = await scoreCandidates(userId);

  let items = scored.slice(0, RESULT_SIZE).map((item) => ({ ...item, reason: null, ranked_by: 'algorithmic' }));
  const ai = { enabled: false, model: null, fallback_reason: isAiEnabled() ? null : 'no_api_key' };

  if (isAiEnabled() && items.length > 0) {
    const history = await buildHistorySummary(userId, genreRows);
    const result = await rerankWithClaude({ candidates: items.slice(0, AI_CANDIDATE_COUNT), history });

    if (result.ok) {
      const reranked = applyRanking(items.slice(0, AI_CANDIDATE_COUNT), result.rankings);
      items = [...reranked, ...items.slice(AI_CANDIDATE_COUNT)];
      ai.enabled = true;
      ai.model = result.model;
    } else {
      ai.fallback_reason = result.reason;
    }
  }

  return {
    user_id: Number(userId),
    strategy: coldStart ? 'cold_start' : 'hybrid',
    recommendations: items,
    candidate_pool: candidatePool,
    weights,
    ai,
    generated_at: new Date().toISOString(),
  };
}

/**
 * API 7 entry point. Validates the user, serves from Redis when warm, and
 * reports strategy / weights / AI state in meta so the caller can see exactly
 * how the list was produced.
 */
export async function getRecommendationsForUser(userId, { limit = RESULT_SIZE } = {}) {
  if (!(await userExists(userId))) throw ApiError.notFound(`User ${userId} not found`);

  const { data, cached: isCached } = await cached(keys.recommendations(userId), RECOMMENDATION_TTL, () =>
    buildRecommendations(userId),
  );

  // Slicing happens outside the cache so a smaller `limit` still hits the same
  // cached entry instead of fragmenting it per requested size.
  const recommendations = data.recommendations.slice(0, limit);

  return {
    data: {
      user_id: data.user_id,
      strategy: data.strategy,
      count: recommendations.length,
      recommendations,
    },
    cached: isCached,
    meta: {
      strategy: data.strategy,
      weights: data.weights,
      candidate_pool: data.candidate_pool,
      ai_enabled: data.ai.enabled,
      ai_model: data.ai.model,
      ai_fallback_reason: data.ai.fallback_reason,
      generated_at: data.generated_at,
      ttl_seconds: RECOMMENDATION_TTL,
    },
  };
}
