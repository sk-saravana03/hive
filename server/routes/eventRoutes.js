const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { assertNotSuspended } = require('../middleware/safetyMiddleware');
const {
  createEvent,
  getEvents,
  getEventById,
  updateEvent,
  cancelEvent,
  registerForEvent,
  cancelRegistration,
  getEventRegistrations
} = require('../controllers/eventController');

router.use(protect);

router.route('/')
  .post(assertNotSuspended, createEvent)
  .get(getEvents);

router.route('/:id')
  .get(getEventById)
  .put(assertNotSuspended, updateEvent)
  .delete(assertNotSuspended, cancelEvent);

router.post('/:id/register', assertNotSuspended, registerForEvent);
router.post('/:id/cancel-registration', cancelRegistration);
router.get('/:id/registrations', getEventRegistrations);

module.exports = router;

