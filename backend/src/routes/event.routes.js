import { Router } from 'express';

import { validate } from '../middleware/validate.js';
import { confirmationEventParamsSchema } from '../validators/event.validators.js';
import { emitBookingConfirmation } from '../controllers/event.controller.js';

const router = Router();

// API 6 - booking confirmation event (Redis pub/sub -> Socket.IO fan-out)
router.post(
  '/bookings/:bookingId/confirmation-event',
  validate({ params: confirmationEventParamsSchema }),
  emitBookingConfirmation,
);

export default router;
