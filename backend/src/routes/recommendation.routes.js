import { Router } from 'express';

import { validate } from '../middleware/validate.js';
import {
  recommendationParamsSchema,
  recommendationQuerySchema,
} from '../validators/recommendation.validators.js';
import { getRecommendations } from '../controllers/recommendation.controller.js';

const router = Router();

// API 7 - AI-assisted hybrid recommendations (cached in Redis for 300s)
router.get(
  '/recommendations/:userId',
  validate({ params: recommendationParamsSchema, query: recommendationQuerySchema }),
  getRecommendations,
);

export default router;
