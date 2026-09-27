const express = require('express');
const router = express.Router();
const {
  uploadMedia,
  getMyStorageUsage,
  deleteMedia,
  getSecureAttachment
} = require('../controllers/mediaController');
const { validateMediaPayload } = require('../middleware/mediaValidator');
const { protect } = require('../middleware/authMiddleware');

router.use(protect);

router.post('/upload', validateMediaPayload, uploadMedia);
router.get('/my-storage', getMyStorageUsage);
router.get('/attachment/:id', getSecureAttachment);
router.delete('/:id', deleteMedia);

module.exports = router;
