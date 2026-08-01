import { asyncHandler } from '../middleware/errorHandler.js';
import { getCatalog } from '../services/catalog.service.js';
import { getSeatMap } from '../services/seat.service.js';

/** API 1 — GET /api/movies?city=&language=&genre=&date=YYYY-MM-DD */
export const listMovies = asyncHandler(async (req, res) => {
  const { data, meta } = await getCatalog(req.query);
  res.json({ success: true, data, meta });
});

/** API 2 — GET /api/shows/:showId/seats */
export const getShowSeats = asyncHandler(async (req, res) => {
  const { data, meta } = await getSeatMap(req.params.showId);
  res.json({ success: true, data, meta });
});
