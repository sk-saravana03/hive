const mongoose = require('mongoose');
const Report = require('../models/Report');
const UserSafetyState = require('../models/UserSafetyState');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Message = require('../models/Message');
const User = require('../models/User');

// Deterministic prohibited pattern dictionary for objective rule-based safety screening
const PROHIBITED_PATTERNS = [
  /\b(kill yourself|kys|commit suicide)\b/i,
  /\b(scam|phishing|crypto airdrop|free gift card|free nitro|click here to claim)\b/i,
  /\b(hate|slur|racial slur|harass|attack)\b/i
];

/**
 * Checks for observable spam signals in text content and author velocity
 */
const detectSpamPatterns = async ({ text = '', authorId, targetType = 'post' }) => {
  const signals = [];
  const evidence = {
    duplicateCount: 0,
    recentItemCount: 0,
    linkCount: 0
  };

  if (!text || !authorId) {
    return { isSpam: false, signals, evidence };
  }

  // 1. Link Density Analysis
  const linkMatches = text.match(/https?:\/\/[^\s]+/gi) || [];
  evidence.linkCount = linkMatches.length;
  if (linkMatches.length >= 3) {
    signals.push('excessive_link_frequency');
  }

  // 2. High Frequency / Velocity Analysis (Past 5 minutes)
  const fiveMinsAgo = new Date(Date.now() - 5 * 60 * 1000);
  try {
    if (targetType === 'post') {
      const recentPosts = await Post.countDocuments({
        author: authorId,
        createdAt: { $gte: fiveMinsAgo }
      });
      evidence.recentItemCount = recentPosts;
      if (recentPosts >= 5) {
        signals.push('excessive_posting_frequency');
      }

      // Check for exact identical duplicate content by same author in past 24 hours
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const duplicatePosts = await Post.countDocuments({
        author: authorId,
        content: text.trim(),
        createdAt: { $gte: oneDayAgo }
      });
      evidence.duplicateCount = duplicatePosts;
      if (duplicatePosts >= 2) {
        signals.push('repeated_identical_content');
      }
    } else if (targetType === 'comment') {
      const recentComments = await Comment.countDocuments({
        user: authorId,
        createdAt: { $gte: fiveMinsAgo }
      });
      evidence.recentItemCount = recentComments;
      if (recentComments >= 6) {
        signals.push('excessive_comment_frequency');
      }
    } else if (targetType === 'message') {
      const recentMessages = await Message.countDocuments({
        sender: authorId,
        createdAt: { $gte: fiveMinsAgo }
      });
      evidence.recentItemCount = recentMessages;
      if (recentMessages >= 10) {
        signals.push('excessive_message_frequency');
      }
    }
  } catch (err) {
    console.error('Error in detectSpamPatterns:', err);
  }

  const isSpam = signals.length > 0;
  return { isSpam, signals, evidence };
};

/**
 * Repeat-offender detection based on confirmed prior violations and resolved reports
 */
const detectRepeatOffender = async (userId) => {
  if (!userId) {
    return {
      priorActions: 0,
      recentReports: 0,
      repeatViolationCount: 0,
      repeatOffenderSignal: false,
      safetyStatus: 'active'
    };
  }

  try {
    const safetyState = await UserSafetyState.findOne({ user: userId });
    const safetyStatus = safetyState ? safetyState.status : 'active';
    const violationCount = safetyState ? safetyState.violationCount || 0 : 0;
    const warningsCount = safetyState && safetyState.warnings ? safetyState.warnings.length : 0;
    const priorActions = safetyState && safetyState.history ? safetyState.history.length : 0;

    // Count non-dismissed reports against this user or their authored content
    const userPosts = await Post.find({ author: userId }).select('_id');
    const userPostIds = userPosts.map(p => p._id);

    const confirmedResolvedReports = await Report.countDocuments({
      status: 'resolved',
      $or: [
        { reportedUser: userId },
        { target: userId },
        { post: { $in: userPostIds } },
        { target: { $in: userPostIds } }
      ]
    });

    const recentPendingReports = await Report.countDocuments({
      status: { $in: ['pending', 'under_review'] },
      $or: [
        { reportedUser: userId },
        { target: userId },
        { post: { $in: userPostIds } },
        { target: { $in: userPostIds } }
      ]
    });

    const totalConfirmedViolations = violationCount + confirmedResolvedReports;
    const repeatOffenderSignal = totalConfirmedViolations >= 2 || warningsCount >= 2;

    return {
      priorActions,
      warningsCount,
      recentReports: recentPendingReports,
      repeatViolationCount: totalConfirmedViolations,
      repeatOffenderSignal,
      safetyStatus
    };
  } catch (err) {
    console.error('Error in detectRepeatOffender:', err);
    return {
      priorActions: 0,
      recentReports: 0,
      repeatViolationCount: 0,
      repeatOffenderSignal: false,
      safetyStatus: 'active'
    };
  }
};

/**
 * False report protection: detects bad-faith or abusive report submitters
 */
const detectReporterAbuse = async (reporterId) => {
  if (!reporterId) {
    return {
      totalReports: 0,
      dismissedReports: 0,
      dismissedRatio: 0,
      isSuspiciousReporter: false
    };
  }

  try {
    const totalReports = await Report.countDocuments({ reporter: reporterId });
    if (totalReports < 3) {
      return {
        totalReports,
        dismissedReports: 0,
        dismissedRatio: 0,
        isSuspiciousReporter: false
      };
    }

    const dismissedReports = await Report.countDocuments({
      reporter: reporterId,
      status: 'dismissed'
    });

    const dismissedRatio = totalReports > 0 ? dismissedReports / totalReports : 0;
    const isSuspiciousReporter = totalReports >= 4 && dismissedRatio >= 0.75;

    return {
      totalReports,
      dismissedReports,
      dismissedRatio: parseFloat(dismissedRatio.toFixed(2)),
      isSuspiciousReporter,
      signal: isSuspiciousReporter ? 'high_dismissed_report_ratio' : null
    };
  } catch (err) {
    console.error('Error in detectReporterAbuse:', err);
    return {
      totalReports: 0,
      dismissedReports: 0,
      dismissedRatio: 0,
      isSuspiciousReporter: false
    };
  }
};

/**
 * Core engine: evaluates comprehensive signals and calculates operational riskLevel
 */
const calculateSignalsForTarget = async (targetType, targetId) => {
  if (!targetType || !targetId || !mongoose.Types.ObjectId.isValid(targetId)) {
    return {
      status: 'insufficient_data',
      riskLevel: 'low',
      signals: [],
      evidence: {},
      confidence: 0,
      requiresReview: false
    };
  }

  const normalizedType = targetType.toLowerCase();
  const signals = [];
  const evidence = {
    targetType: normalizedType,
    targetId,
    reportCount: 0,
    independentReporters: 0,
    prohibitedMatches: [],
    spamEvidence: {},
    repeatOffenderEvidence: {}
  };

  try {
    // 1. Fetch Target Data
    let contentText = '';
    let authorId = null;

    if (normalizedType === 'post') {
      const post = await Post.findById(targetId);
      if (post) {
        contentText = post.content || '';
        authorId = post.author;
      }
    } else if (normalizedType === 'comment') {
      const comment = await Comment.findById(targetId);
      if (comment) {
        contentText = comment.text || '';
        authorId = comment.user;
      }
    } else if (normalizedType === 'message') {
      const message = await Message.findById(targetId);
      if (message) {
        contentText = message.text || message.content || '';
        authorId = message.sender;
      }
    } else if (normalizedType === 'user') {
      authorId = targetId;
      const u = await User.findById(targetId);
      if (u) {
        contentText = (u.bio || '') + ' ' + (u.fullName || '');
      }
    }

    // 2. Prohibited Content Inspection (Deterministic pattern matching)
    if (contentText) {
      for (const pattern of PROHIBITED_PATTERNS) {
        if (pattern.test(contentText)) {
          signals.push('prohibited_content_match');
          evidence.prohibitedMatches.push(pattern.toString());
          break;
        }
      }
    }

    // 3. Spam Pattern Inspection
    if (contentText && authorId) {
      const spamCheck = await detectSpamPatterns({
        text: contentText,
        authorId,
        targetType: normalizedType
      });
      evidence.spamEvidence = spamCheck.evidence;
      signals.push(...spamCheck.signals);
    }

    // 4. Report Signals & Independent Consensus
    const reports = await Report.find({
      $or: [
        { target: targetId },
        { post: targetId },
        { comment: targetId },
        { reportedUser: targetId }
      ]
    }).populate('reporter', '_id');

    evidence.reportCount = reports.length;
    const uniqueReporters = new Set(reports.map(r => r.reporter?._id?.toString()).filter(Boolean));
    evidence.independentReporters = uniqueReporters.size;

    if (uniqueReporters.size >= 3) {
      signals.push('multiple_independent_reports');
    } else if (reports.length > 0) {
      signals.push('reported_by_users');
    }

    // Check report categories
    const hasSevereCategory = reports.some(r =>
      ['harassment', 'abuse', 'hate', 'scam'].includes((r.category || r.reason || '').toLowerCase())
    );
    if (hasSevereCategory) {
      signals.push('severe_category_reported');
    }

    // 5. Repeat Offender Inspection
    if (authorId) {
      const repeatCheck = await detectRepeatOffender(authorId);
      evidence.repeatOffenderEvidence = repeatCheck;
      if (repeatCheck.repeatOffenderSignal) {
        signals.push('repeat_offender_history');
      }
      if (repeatCheck.safetyStatus === 'restricted' || repeatCheck.safetyStatus === 'warned') {
        signals.push('active_safety_warning_or_restriction');
      }
    }

    // 6. Calculate Operational Risk Level & Confidence
    const uniqueSignals = Array.from(new Set(signals));
    let score = 0;

    if (uniqueSignals.includes('prohibited_content_match')) score += 50;
    if (uniqueSignals.includes('multiple_independent_reports')) score += 35;
    if (uniqueSignals.includes('severe_category_reported')) score += 25;
    if (uniqueSignals.includes('repeat_offender_history')) score += 30;
    if (uniqueSignals.includes('excessive_posting_frequency')) score += 20;
    if (uniqueSignals.includes('repeated_identical_content')) score += 25;
    if (uniqueSignals.includes('excessive_link_frequency')) score += 15;
    if (uniqueSignals.includes('reported_by_users')) score += 15;
    if (uniqueSignals.includes('active_safety_warning_or_restriction')) score += 20;

    let riskLevel = 'low';
    if (score >= 70 || uniqueSignals.includes('prohibited_content_match')) {
      riskLevel = score >= 90 ? 'critical' : 'high';
    } else if (score >= 35) {
      riskLevel = 'medium';
    }

    const confidence = parseFloat(Math.min(0.95, 0.4 + uniqueSignals.length * 0.15).toFixed(2));
    const requiresReview = riskLevel !== 'low' || reports.length > 0;

    return {
      status: 'complete',
      riskLevel,
      score,
      signals: uniqueSignals,
      evidence,
      confidence,
      requiresReview
    };
  } catch (err) {
    console.error('Error in calculateSignalsForTarget:', err);
    return {
      status: 'insufficient_data',
      riskLevel: 'low',
      score: 0,
      signals: [],
      evidence,
      confidence: 0.1,
      requiresReview: false
    };
  }
};

module.exports = {
  detectSpamPatterns,
  detectRepeatOffender,
  detectReporterAbuse,
  calculateSignalsForTarget
};
