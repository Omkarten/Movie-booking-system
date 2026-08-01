import { Router } from 'express';

import { validate } from '../middleware/validate.js';
import { listMoviesQuerySchema, showSeatsParamsSchema } from '../validators/catalog.validators.js';
import { listMovies, getShowSeats } from '../controllers/catalog.controller.js';

const router = Router();

// API 1 - movies + upcoming shows (single cached catalog key, filtered in memory)
router.get('/movies', validate({ query: listMoviesQuerySchema }), listMovies);

// API 2 - seat availability (cached DB seat map + live Redis lock overlay)
router.get('/shows/:showId/seats', validate({ params: showSeatsParamsSchema }), getShowSeats);

export default router;
