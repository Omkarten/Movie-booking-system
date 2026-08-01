import { asyncHandler } from '../middleware/errorHandler.js';
import { getRecommendationsForUser } from '../services/recommendation.service.js';

/** API 7 — GET /api/recommendations/:userId */
export const getRecommendations = asyncHandler(async (req, res) => {
  const { data, cached, meta } = await getRecommendationsForUser(req.params.userId, {
    limit: req.query.limit,
  });

  res.json({ success: true, data, meta: { cached, ...meta } });
});
