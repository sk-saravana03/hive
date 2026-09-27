const DiscussionQuestion = require('../models/DiscussionQuestion');
const User = require('../models/User');

// Get all discussion questions with search & tag filtering
exports.getQuestions = async (req, res) => {
  try {
    const { q, tag } = req.query;
    let query = {};

    if (q) {
      const regex = new RegExp(q.trim(), 'i');
      query.$or = [
        { title: regex },
        { description: regex },
        { tags: regex },
        { authorName: regex }
      ];
    }

    if (tag) {
      query.tags = tag.toLowerCase().trim();
    }

    const questions = await DiscussionQuestion.find(query)
      .sort({ createdAt: -1 })
      .populate('author', 'fullName avatarUrl role department');

    const formattedQuestions = questions.map((q) => {
      const isUpvoted = req.user ? q.upvotes.some((id) => id.toString() === req.user._id.toString()) : false;
      return {
        ...q.toObject(),
        upvotesCount: q.upvotes ? q.upvotes.length : 0,
        isUpvoted
      };
    });

    return res.status(200).json({
      success: true,
      count: formattedQuestions.length,
      questions: formattedQuestions
    });
  } catch (error) {
    console.error('Error in getQuestions:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch discussion questions' });
  }
};

// Get single discussion question by ID
exports.getQuestionById = async (req, res) => {
  try {
    const question = await DiscussionQuestion.findByIdAndUpdate(
      req.params.id,
      { $inc: { viewsCount: 1 } },
      { new: true }
    ).populate('author', 'fullName avatarUrl role department');

    if (!question) {
      return res.status(404).json({ success: false, message: 'Question not found' });
    }

    const isUpvoted = req.user ? question.upvotes.some((id) => id.toString() === req.user._id.toString()) : false;

    const formattedAnswers = (question.answers || []).map((ans) => ({
      ...ans.toObject(),
      upvotesCount: ans.upvotes ? ans.upvotes.length : 0,
      isUpvoted: req.user ? ans.upvotes.some((id) => id.toString() === req.user._id.toString()) : false
    }));

    return res.status(200).json({
      success: true,
      question: {
        ...question.toObject(),
        upvotesCount: question.upvotes ? question.upvotes.length : 0,
        isUpvoted,
        answers: formattedAnswers
      }
    });
  } catch (error) {
    console.error('Error in getQuestionById:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch question details' });
  }
};

// Create a new discussion question
exports.createQuestion = async (req, res) => {
  try {
    const { title, description, tags } = req.body;

    if (!title || !description) {
      return res.status(400).json({ success: false, message: 'Title and description are required' });
    }

    let parsedTags = [];
    if (Array.isArray(tags)) {
      parsedTags = tags;
    } else if (typeof tags === 'string') {
      parsedTags = tags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);
    }

    const newQuestion = await DiscussionQuestion.create({
      title: title.trim(),
      description: description.trim(),
      tags: parsedTags,
      author: req.user._id,
      authorName: req.user.fullName,
      authorAvatar: req.user.avatarUrl,
      authorRole: req.user.role || 'student'
    });

    return res.status(201).json({
      success: true,
      message: 'Question posted successfully',
      question: newQuestion
    });
  } catch (error) {
    console.error('Error in createQuestion:', error);
    return res.status(500).json({ success: false, message: 'Failed to create question' });
  }
};

// Post an answer to a discussion question
exports.answerQuestion = async (req, res) => {
  try {
    const { content } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ success: false, message: 'Answer content cannot be empty' });
    }

    const question = await DiscussionQuestion.findById(req.params.id);
    if (!question) {
      return res.status(404).json({ success: false, message: 'Question not found' });
    }

    const newAnswer = {
      author: req.user._id,
      authorName: req.user.fullName,
      authorAvatar: req.user.avatarUrl,
      authorRole: req.user.role || 'student',
      content: content.trim(),
      upvotes: []
    };

    question.answers.push(newAnswer);
    question.answersCount = question.answers.length;
    await question.save();

    return res.status(200).json({
      success: true,
      message: 'Answer posted successfully',
      answers: question.answers,
      answersCount: question.answersCount
    });
  } catch (error) {
    console.error('Error in answerQuestion:', error);
    return res.status(500).json({ success: false, message: 'Failed to post answer' });
  }
};

// Upvote question
exports.upvoteQuestion = async (req, res) => {
  try {
    const question = await DiscussionQuestion.findById(req.params.id);
    if (!question) {
      return res.status(404).json({ success: false, message: 'Question not found' });
    }

    const userIdStr = req.user._id.toString();
    const existingIdx = question.upvotes.findIndex((id) => id.toString() === userIdStr);

    if (existingIdx > -1) {
      question.upvotes.splice(existingIdx, 1);
    } else {
      question.upvotes.push(req.user._id);
    }

    await question.save();

    return res.status(200).json({
      success: true,
      isUpvoted: existingIdx === -1,
      upvotesCount: question.upvotes.length
    });
  } catch (error) {
    console.error('Error in upvoteQuestion:', error);
    return res.status(500).json({ success: false, message: 'Failed to upvote question' });
  }
};

