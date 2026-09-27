const express = require('express');
const router = express.Router();
const discussionController = require('../controllers/discussionController');
const { protect } = require('../middleware/authMiddleware');

router.get('/', protect, discussionController.getQuestions);
router.post('/', protect, discussionController.createQuestion);
router.get('/:id', protect, discussionController.getQuestionById);
router.post('/:id/answers', protect, discussionController.answerQuestion);
router.put('/:id/upvote', protect, discussionController.upvoteQuestion);

module.exports = router;

