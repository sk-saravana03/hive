const express = require('express');
const router = express.Router();
const {
  getPosts,
  createPost,
  editPost,
  deletePost,
  toggleLike,
  toggleSavePost,
  reportPost,
  toggleRepost,
  addComment,
  getComments,
  getTrending,
  votePoll,
  toggleEventInterest,
  cancelEventPost,
  getPostById,
  sharePost
} = require('../controllers/postController');
const { protect } = require('../middleware/authMiddleware');
const { assertCanPost, assertCanComment } = require('../middleware/safetyMiddleware');

router.get('/', protect, getPosts);
router.post('/', protect, assertCanPost, createPost);
router.get('/trending', protect, getTrending);
router.get('/:id', protect, getPostById);
router.post('/:id/share', protect, sharePost);
router.put('/:id', protect, editPost);
router.delete('/:id', protect, deletePost);
router.route('/:id/like')
  .post(protect, toggleLike)
  .put(protect, toggleLike);

router.route('/:id/save')
  .post(protect, toggleSavePost)
  .put(protect, toggleSavePost);

router.route('/:id/bookmark')
  .post(protect, toggleSavePost)
  .put(protect, toggleSavePost);

router.post('/:id/report', protect, reportPost);
router.post('/:id/repost', protect, toggleRepost);
router.post('/:id/comments', protect, assertCanComment, addComment);
router.get('/:id/comments', protect, getComments);
router.post('/:id/poll/vote', protect, votePoll);
router.post('/:id/event/interest', protect, toggleEventInterest);
router.post('/:id/event/cancel', protect, cancelEventPost);

module.exports = router;
