import { Router } from 'express';

import catalogRoutes from './catalog.routes.js';
import bookingRoutes from './booking.routes.js';
import eventRoutes from './event.routes.js';
import recommendationRoutes from './recommendation.routes.js';

const router = Router();

// API 1 & 2 - catalog + seat availability (Redis read-through cache)
router.use('/', catalogRoutes);
// API 3, 4 & 5 - seat locks, booking, cancellation
router.use('/', bookingRoutes);
// API 6 - booking confirmation event (Redis pub/sub -> Socket.IO)
router.use('/', eventRoutes);
// API 7 - AI recommendations
router.use('/', recommendationRoutes);

export default router;
