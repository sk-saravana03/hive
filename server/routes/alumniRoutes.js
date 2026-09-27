const express = require('express');
const router = express.Router();
const {
  getAlumniDirectory,
  toggleMentorAvailability,
  submitMentorshipRequest,
  getMentorshipRequests,
  respondMentorshipRequest,
  cancelMentorshipRequest,
  getAlumniOpportunities,
  getOpportunityById,
  createAlumniOpportunity,
  updateAlumniOpportunity,
  updateOpportunityStatus,
  deleteAlumniOpportunity,
  applyForOpportunity,
  getOpportunityApplications,
  getMyApplications,
  updateApplicationStatus,
  withdrawApplication
} = require('../controllers/alumniController');
const { protect } = require('../middleware/authMiddleware');

// Mentorship Directory & Availability
router.get('/', protect, getAlumniDirectory);
router.put('/availability', protect, toggleMentorAvailability);

// Mentorship Requests
router.post('/requests', protect, submitMentorshipRequest);
router.get('/my-requests', protect, getMentorshipRequests);
router.post('/requests/:id/respond', protect, respondMentorshipRequest);
router.post('/requests/:id/cancel', protect, cancelMentorshipRequest);

// Opportunities
router.get('/opportunities', protect, getAlumniOpportunities);
router.post('/opportunities', protect, createAlumniOpportunity);
router.get('/opportunities/:id', protect, getOpportunityById);
router.put('/opportunities/:id', protect, updateAlumniOpportunity);
router.patch('/opportunities/:id/status', protect, updateOpportunityStatus);
router.delete('/opportunities/:id', protect, deleteAlumniOpportunity);

// Applications
router.post('/opportunities/:id/apply', protect, applyForOpportunity);
router.get('/opportunities/:id/applications', protect, getOpportunityApplications);
router.get('/my-applications', protect, getMyApplications);
router.patch('/applications/:id/status', protect, updateApplicationStatus);
router.post('/applications/:id/withdraw', protect, withdrawApplication);

module.exports = router;
