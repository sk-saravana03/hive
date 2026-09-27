import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import API from '../../services/api';
import DocumentCarousel from '../ui/DocumentCarousel';
import PollCard from '../ui/PollCard';
import CustomVideoModal from '../ui/CustomVideoModal';
import HiveVideoPlayer from '../ui/HiveVideoPlayer';
import ShareModal from './ShareModal';
import { resolveMediaUrl } from '../../utils/mediaUtils';
import { useNotifications } from '../../context/NotificationContext';
import {
  Heart,
  MessageCircle,
  Repeat,
  Bookmark,
  MoreHorizontal,
  Trash2,
  Flag,
  Send,
  Globe,
  Users,
  Lock,
  CheckCircle2,
  Calendar,
  MapPin,
  Clock,
  X,
  Play,
  ChevronLeft,
  ChevronRight,
  CornerDownRight,
  Maximize2,
  Share2,
  Loader2
} from 'lucide-react';

const PostCard = ({ post, currentUser, onLike, onBookmark, onDelete, onReport, onRepost, showToast }) => {
  const navigate = useNavigate();
  const { socket } = useNotifications() || {};

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isCommentsOpen, setIsCommentsOpen] = useState(false);
  const [comments, setComments] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [commentStructuredMentions, setCommentStructuredMentions] = useState([]);

  // Reply states for 2-tier comments
  const [replyingToCommentId, setReplyingToCommentId] = useState(null);
  const [replyInputs, setReplyInputs] = useState({});
  const [replyStructuredMentions, setReplyStructuredMentions] = useState({});
  const [expandedReplies, setExpandedReplies] = useState({});

  // Mentions autocomplete dropdown state
  const [mentionSuggestions, setMentionSuggestions] = useState({ users: [], communities: [] });
  const [activeMentionTarget, setActiveMentionTarget] = useState(null); // 'main' or `reply_${commentId}`

  // Media & Modals
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [isImageLightboxOpen, setIsImageLightboxOpen] = useState(false);

  // Repost modal
  const [isRepostModalOpen, setIsRepostModalOpen] = useState(false);
  const [repostCommentary, setRepostCommentary] = useState('');

  const initialInterested = post.event?.interestedUsers?.some((id) => (id._id || id).toString() === currentUser?._id?.toString()) || false;
  const [isInterested, setIsInterested] = useState(initialInterested);
  const [interestedCount, setInterestedCount] = useState(post.event?.interestedUsers?.length || 0);

  useEffect(() => {
    const isInt = post.event?.interestedUsers?.some((id) => (id._id || id).toString() === currentUser?._id?.toString()) || false;
    setIsInterested(isInt);
    setInterestedCount(post.event?.interestedUsers?.length || 0);
  }, [post.event?.interestedUsers, currentUser?._id]);

  // Visual Images: multiple photos, single photo, or PDF pages converted to images
  const visualImages = (() => {
    if (Array.isArray(post.mediaUrls) && post.mediaUrls.length > 0) {
      return post.mediaUrls;
    }
    if (post.mediaUrl) {
      return [post.mediaUrl];
    }
    if (Array.isArray(post.documents) && post.documents.length > 0) {
      const docWithPages = post.documents.find((d) => Array.isArray(d.pages) && d.pages.length > 0);
      if (docWithPages) {
        return docWithPages.pages.map((p) => p.previewUrl || p.url).filter(Boolean);
      }
    }
    return [];
  })();

  const handleRepostClick = () => {
    if (post.isReposted) {
      if (onRepost) onRepost(post._id);
    } else {
      setIsRepostModalOpen(true);
    }
  };

  const handleConfirmRepost = async (e) => {
    if (e) e.preventDefault();
    setIsRepostModalOpen(false);
    if (onRepost) {
      await onRepost(post._id, repostCommentary);
      setRepostCommentary('');
    }
  };

  const handleToggleEventInterest = async () => {
    try {
      const res = await API.post(`/posts/${post._id}/event/interest`);
      if (res.data?.success) {
        setIsInterested(res.data.isInterested);
        setInterestedCount(res.data.interestedCount || 0);
        if (showToast) showToast(res.data.isInterested ? 'Marked as Interested in event!' : 'Removed interest from event.');
      }
    } catch (err) {
      console.error('Event interest toggle error:', err);
    }
  };

  // Extract only hashtags explicitly typed by the author
  const extractUserHashtags = (text) => {
    if (!text) return [];
    const matches = text.match(/#[a-zA-Z0-9_]+/g);
    return matches ? [...new Set(matches)] : [];
  };
  const explicitHashtags = extractUserHashtags(`${post.content || ''} ${post.commentary || ''}`);

  // Format content with @mentions and #hashtags
  const renderFormattedContent = (content, structuredList) => {
    if (!content) return null;
    const parts = content.split(/(@[a-zA-Z0-9_\.\-]+|#[a-zA-Z0-9_]+)/g);
    return parts.map((part, index) => {
      if (part.startsWith('@')) {
        const mentionText = part.substring(1);
        const structured = Array.isArray(structuredList || post.structuredMentions)
          ? (structuredList || post.structuredMentions).find(
              (m) =>
                (m.handle && m.handle.toLowerCase() === mentionText.toLowerCase()) ||
                (m.displayName && m.displayName.toLowerCase() === mentionText.toLowerCase()) ||
                (m.targetId && m.targetId === mentionText) ||
                (m.userId && m.userId.toString() === mentionText)
            )
          : null;

        const targetUserId = structured?.userId || structured?.targetId;

        return (
          <span
            key={index}
            onClick={(e) => {
              e.stopPropagation();
              if (targetUserId) {
                navigate(`/profile/${targetUserId}`);
              } else {
                navigate(`/profile/${mentionText}`);
              }
            }}
            style={{
              color: 'var(--accent-primary, #2563eb)',
              fontWeight: '700',
              cursor: 'pointer',
              backgroundColor: 'rgba(37, 99, 235, 0.1)',
              padding: '1px 5px',
              borderRadius: '4px',
              display: 'inline-block',
              margin: '0 1px'
            }}
            title={structured?.displayName ? `@${structured.displayName} (Open Profile)` : `@${mentionText}`}
          >
            {part}
          </span>
        );
      }
      if (part.startsWith('#')) {
        return (
          <span
            key={index}
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/search?q=${encodeURIComponent(part)}`);
            }}
            style={{ color: 'var(--accent-primary, #2563eb)', fontWeight: '600', cursor: 'pointer' }}
          >
            {part}
          </span>
        );
      }
      return part;
    });
  };

  const formatTimeAgo = (dateStr) => {
    if (!dateStr) return '2h ago';
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now - d;
    const diffMins = Math.floor(diffMs / (1000 * 60));
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  // Toggle Comment Drawer & Fetch Comments
  const toggleComments = async () => {
    const nextState = !isCommentsOpen;
    setIsCommentsOpen(nextState);

    if (nextState && comments.length === 0) {
      try {
        setCommentsLoading(true);
        const res = await API.get(`/posts/${post._id}/comments`);
        if (res.data?.success) {
          setComments(res.data.comments || []);
        }
      } catch (err) {
        console.error('Error fetching comments:', err);
      } finally {
        setCommentsLoading(false);
      }
    }
  };

  // Real-time Socket.IO Comment Listener
  useEffect(() => {
    if (!socket || !isCommentsOpen) return;

    const handleRealtimeComment = (data) => {
      if (data?.postId === post._id && data?.comment) {
        const newComm = data.comment;
        const parentId = newComm.parentComment?._id || newComm.parentComment;

        if (parentId) {
          setComments((prev) =>
            prev.map((c) => {
              if (c._id === parentId) {
                const existing = Array.isArray(c.replies) ? c.replies : [];
                if (existing.some((r) => r._id === newComm._id)) return c;
                return {
                  ...c,
                  replies: [...existing, newComm],
                  repliesCount: (c.repliesCount || existing.length) + 1
                };
              }
              return c;
            })
          );
        } else {
          setComments((prev) => {
            if (prev.some((c) => c._id === newComm._id)) return prev;
            return [newComm, ...prev];
          });
        }

        if (post.commentsCount !== undefined) {
          post.commentsCount += 1;
        }
      }
    };

    socket.on('post:comment-created', handleRealtimeComment);
    return () => {
      socket.off('post:comment-created', handleRealtimeComment);
    };
  }, [socket, isCommentsOpen, post._id]);

  // Mention autocomplete search in comments
  const handleMentionSearch = async (val, target) => {
    const match = val.match(/@([a-zA-Z0-9_]*)$/);
    if (match) {
      const q = match[1];
      setActiveMentionTarget(target);
      try {
        const res = await API.get(`/search/mentions?q=${encodeURIComponent(q || '')}`);
        if (res.data?.success) {
          setMentionSuggestions({
            users: res.data.users || [],
            communities: res.data.communities || []
          });
        }
      } catch (err) {
        console.warn('Mention search error:', err);
      }
    } else {
      setActiveMentionTarget(null);
    }
  };

  const insertMentionInComment = (item, isReply = false, parentCommentId = null) => {
    const mentionText = item.type === 'user' ? `@${item.fullName}` : `@${item.name}`;
    const structuredItem = {
      targetType: item.type,
      targetId: item._id,
      userId: item.type === 'user' ? item._id : undefined,
      displayName: item.type === 'user' ? item.fullName : item.name,
      handle: item.handle || ''
    };

    if (isReply && parentCommentId) {
      const curr = replyInputs[parentCommentId] || '';
      const updated = curr.replace(/@([a-zA-Z0-9_]*)$/, `${mentionText} `);
      setReplyInputs((prev) => ({ ...prev, [parentCommentId]: updated }));
      setReplyStructuredMentions((prev) => ({
        ...prev,
        [parentCommentId]: [...(prev[parentCommentId] || []), structuredItem]
      }));
    } else {
      const updated = commentInput.replace(/@([a-zA-Z0-9_]*)$/, `${mentionText} `);
      setCommentInput(updated);
      setCommentStructuredMentions((prev) => [...prev, structuredItem]);
    }

    setActiveMentionTarget(null);
  };

  // Add Top-Level Comment
  const handleAddComment = async (e) => {
    if (e) e.preventDefault();
    if (!commentInput.trim()) return;

    try {
      const res = await API.post(`/posts/${post._id}/comments`, {
        content: commentInput.trim(),
        structuredMentions: commentStructuredMentions
      });

      if (res.data?.success && res.data.comment) {
        setComments((prev) => {
          if (prev.some((c) => c._id === res.data.comment._id)) return prev;
          return [res.data.comment, ...prev];
        });
        setCommentInput('');
        setCommentStructuredMentions([]);
        setActiveMentionTarget(null);

        if (post.commentsCount !== undefined) {
          post.commentsCount += 1;
        } else if (post.repliesCount !== undefined) {
          post.repliesCount += 1;
        }
      }
    } catch (err) {
      console.error('Error adding comment:', err);
    }
  };

  // Add Reply to Parent Comment
  const handleAddReply = async (parentCommentId) => {
    const text = (replyInputs[parentCommentId] || '').trim();
    if (!text) return;

    try {
      const structured = replyStructuredMentions[parentCommentId] || [];
      const res = await API.post(`/posts/${post._id}/comments`, {
        content: text,
        parentComment: parentCommentId,
        structuredMentions: structured
      });

      if (res.data?.success && res.data.comment) {
        const newReply = res.data.comment;
        setComments((prev) =>
          prev.map((c) => {
            if (c._id === parentCommentId) {
              const existingReplies = Array.isArray(c.replies) ? c.replies : [];
              if (existingReplies.some((r) => r._id === newReply._id)) return c;
              return {
                ...c,
                replies: [...existingReplies, newReply],
                repliesCount: (c.repliesCount || existingReplies.length) + 1
              };
            }
            return c;
          })
        );

        setReplyInputs((prev) => ({ ...prev, [parentCommentId]: '' }));
        setReplyStructuredMentions((prev) => ({ ...prev, [parentCommentId]: [] }));
        setReplyingToCommentId(null);
        setExpandedReplies((prev) => ({ ...prev, [parentCommentId]: true }));
        setActiveMentionTarget(null);

        if (post.commentsCount !== undefined) {
          post.commentsCount += 1;
        }
      }
    } catch (err) {
      console.error('Error adding reply:', err);
    }
  };

  const authorRole = post.author?.titleOrDesignation || (post.author?.role ? `${post.author.role.charAt(0).toUpperCase() + post.author.role.slice(1)}` : 'Computer Science Student');
  const visibilityIcon = post.visibility === 'department' ? Users : post.visibility === 'personal' ? Lock : Globe;
  const VisibilityIconComp = visibilityIcon;

  const isOwnerOrAdmin = currentUser && (currentUser._id === post.author?._id || currentUser.role === 'admin' || currentUser.role === 'management');

  return (
    <article className="hive-card" style={{ padding: '20px', borderRadius: '16px' }}>
      {/* REPOST HEADER BANNER */}
      {post.isRepost && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '0.8rem',
            color: '#10b981',
            fontWeight: '700',
            marginBottom: '10px',
            paddingBottom: '6px',
            borderBottom: '1px dashed var(--border-subtle-gray)'
          }}
        >
          <Repeat size={14} color="#10b981" />
          <span>{post.author?.fullName || post.authorName || 'Campus Member'} reposted</span>
        </div>
      )}

      {/* AUTHOR HEADER SECTION */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
        <div
          onClick={() => navigate(`/profile/${post.author?._id || post.author?.email}`)}
          style={{ display: 'flex', gap: '12px', cursor: 'pointer' }}
        >
          <img
            src={post.author?.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(post.author?.email || 'author')}`}
            alt={post.author?.fullName || 'User'}
            style={{ width: '42px', height: '42px', borderRadius: '50%', objectFit: 'cover', border: '1px solid var(--border-medium)' }}
          />

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '0.92rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                {post.author?.fullName || post.authorName || 'Campus Member'}
              </span>
              <CheckCircle2 size={16} color="#2563eb" fill="#2563eb" stroke="#ffffff" />
            </div>

            {/* Subtitle text: Role · TimeAgo · Visibility */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              <span>{authorRole}</span>
              <span>·</span>
              <span>{formatTimeAgo(post.createdAt)}</span>
              <span>·</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <VisibilityIconComp size={13} color="var(--text-muted)" />
                <span style={{ textTransform: 'capitalize' }}>{post.visibility || 'Public'}</span>
              </span>
            </div>
          </div>
        </div>

        {/* MORE MENU */}
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}
          >
            <MoreHorizontal size={18} />
          </button>

          {isMenuOpen && (
            <div
              style={{
                position: 'absolute',
                right: 0,
                top: '24px',
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-medium)',
                borderRadius: '8px',
                padding: '4px',
                boxShadow: 'var(--shadow-md)',
                zIndex: 100,
                minWidth: '130px'
              }}
            >
              {isOwnerOrAdmin && (
                <button
                  type="button"
                  onClick={() => { setIsMenuOpen(false); if (onDelete) onDelete(post._id); }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    width: '100%',
                    padding: '6px 8px',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-primary)',
                    fontSize: '0.78rem',
                    cursor: 'pointer',
                    borderRadius: '4px'
                  }}
                >
                  <Trash2 size={13} />
                  <span>Delete Post</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => { setIsMenuOpen(false); if (onReport) onReport(post._id); }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  width: '100%',
                  padding: '6px 8px',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                  borderRadius: '4px'
                }}
              >
                <Flag size={13} />
                <span>Report Post</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* REPOST COMMENTARY OR STANDARD BODY CONTENT */}
      {post.isRepost ? (
        <>
          {post.commentary && (
            <div style={{ fontSize: '0.92rem', lineHeight: '1.6', color: 'var(--text-primary)', marginBottom: '12px' }}>
              {renderFormattedContent(post.commentary)}
            </div>
          )}

          {/* EMBEDDED ORIGINAL POST CARD */}
          {post.originalPost ? (
            <div
              style={{
                border: '1px solid var(--border-subtle-gray)',
                borderRadius: '12px',
                padding: '14px',
                background: 'var(--bg-surface-secondary)',
                marginBottom: '14px'
              }}
            >
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(`/profile/${post.originalPost.author?._id || post.originalPost.author?.email || post.originalPost.createdBy}`);
                }}
                style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px', cursor: 'pointer' }}
              >
                <img
                  src={post.originalPost.author?.avatarUrl || post.originalPost.authorAvatar || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(post.originalPost.authorHandle || 'orig')}`}
                  alt={post.originalPost.authorName || 'Author'}
                  style={{ width: '34px', height: '34px', borderRadius: '50%', objectFit: 'cover' }}
                />
                <div>
                  <div style={{ fontSize: '0.86rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                    {post.originalPost.author?.fullName || post.originalPost.authorName || 'Original Author'}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    @{post.originalPost.authorHandle || 'author'} · {formatTimeAgo(post.originalPost.createdAt)}
                  </div>
                </div>
              </div>

              {post.originalPost.content && (
                <div style={{ fontSize: '0.88rem', lineHeight: '1.5', color: 'var(--text-primary)', marginBottom: '8px', whiteSpace: 'pre-line' }}>
                  {renderFormattedContent(post.originalPost.content)}
                </div>
              )}

              {post.originalPost.mediaUrl && (
                <div style={{ borderRadius: '8px', overflow: 'hidden', maxHeight: '280px', marginTop: '8px' }}>
                  <img
                    src={resolveMediaUrl(post.originalPost.mediaUrl)}
                    alt="Original post media"
                    onContextMenu={(e) => e.preventDefault()}
                    draggable={false}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', userSelect: 'none' }}
                  />
                </div>
              )}
            </div>
          ) : (
            <div style={{ padding: '12px', borderRadius: '10px', border: '1px dashed var(--border-medium)', color: 'var(--text-muted)', fontSize: '0.82rem', fontStyle: 'italic', marginBottom: '14px' }}>
              Original post has been deleted or is unavailable.
            </div>
          )}
        </>
      ) : (
        <>
          {/* STANDARD POST BODY CONTENT */}
          <div style={{ fontSize: '0.92rem', lineHeight: '1.6', color: 'var(--text-primary)', marginBottom: '14px' }}>
            {renderFormattedContent(post.content)}
          </div>

          {/* MULTI-PHOTO & PDF-AS-IMAGES CAROUSEL / GALLERY */}
          {visualImages.length > 0 && (
            <div
              style={{
                position: 'relative',
                marginBottom: '14px',
                borderRadius: '12px',
                overflow: 'hidden',
                border: '1px solid var(--border-subtle-gray)',
                backgroundColor: '#0a0a0a'
              }}
            >
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  minHeight: '260px',
                  maxHeight: '480px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: '#000'
                }}
              >
                <img
                  src={resolveMediaUrl(visualImages[currentImageIndex])}
                  alt={`Post image ${currentImageIndex + 1}`}
                  onContextMenu={(e) => e.preventDefault()}
                  draggable={false}
                  onClick={() => setIsImageLightboxOpen(true)}
                  style={{
                    maxWidth: '100%',
                    maxHeight: '480px',
                    objectFit: 'contain',
                    display: 'block',
                    cursor: 'zoom-in',
                    userSelect: 'none'
                  }}
                />

                {/* Left Arrow Button */}
                {visualImages.length > 1 && currentImageIndex > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCurrentImageIndex((prev) => Math.max(0, prev - 1));
                    }}
                    style={{
                      position: 'absolute',
                      left: '10px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'rgba(0,0,0,0.65)',
                      border: 'none',
                      color: '#fff',
                      borderRadius: '50%',
                      width: '32px',
                      height: '32px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      zIndex: 2
                    }}
                  >
                    <ChevronLeft size={20} />
                  </button>
                )}

                {/* Right Arrow Button */}
                {visualImages.length > 1 && currentImageIndex < visualImages.length - 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCurrentImageIndex((prev) => Math.min(visualImages.length - 1, prev + 1));
                    }}
                    style={{
                      position: 'absolute',
                      right: '10px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'rgba(0,0,0,0.65)',
                      border: 'none',
                      color: '#fff',
                      borderRadius: '50%',
                      width: '32px',
                      height: '32px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      zIndex: 2
                    }}
                  >
                    <ChevronRight size={20} />
                  </button>
                )}

                {/* Page Index Badge */}
                {visualImages.length > 1 && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '10px',
                      right: '12px',
                      background: 'rgba(0, 0, 0, 0.72)',
                      color: '#fff',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '3px 8px',
                      borderRadius: '12px',
                      zIndex: 2
                    }}
                  >
                    {currentImageIndex + 1} / {visualImages.length}
                  </div>
                )}
              </div>

              {/* Indicator Dots for Multiple Images */}
              {visualImages.length > 1 && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '8px 0',
                    background: 'var(--bg-surface-secondary)'
                  }}
                >
                  {visualImages.map((_, dotIdx) => (
                    <div
                      key={dotIdx}
                      onClick={() => setCurrentImageIndex(dotIdx)}
                      style={{
                        width: dotIdx === currentImageIndex ? '16px' : '6px',
                        height: '6px',
                        borderRadius: '3px',
                        backgroundColor: dotIdx === currentImageIndex ? 'var(--accent-primary, #2563eb)' : 'var(--border-medium)',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease'
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* LIGHTBOX FOR IMAGE VIEW */}
          {isImageLightboxOpen && (
            <div
              style={{
                position: 'fixed',
                inset: 0,
                backgroundColor: 'rgba(0,0,0,0.92)',
                zIndex: 99999,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '20px'
              }}
              onClick={() => setIsImageLightboxOpen(false)}
            >
              <button
                type="button"
                onClick={() => setIsImageLightboxOpen(false)}
                style={{
                  position: 'absolute',
                  top: '16px',
                  right: '16px',
                  background: 'rgba(255,255,255,0.2)',
                  border: 'none',
                  color: '#fff',
                  borderRadius: '50%',
                  width: '36px',
                  height: '36px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
              >
                <X size={20} />
              </button>
              <img
                src={resolveMediaUrl(visualImages[currentImageIndex])}
                alt="Enlarged view"
                onContextMenu={(e) => e.preventDefault()}
                draggable={false}
                style={{ maxWidth: '90vw', maxHeight: '90vh', objectFit: 'contain', userSelect: 'none' }}
                onClick={(e) => e.stopPropagation()}
              />
            </div>
          )}

          {/* DEDICATED CUSTOM HIVE VIDEO PLAYER (NO BROWSER CONTROLS, FULL CUSTOM OVERLAYS) */}
          {post.videoUrl && (
            <div style={{ marginBottom: '14px' }}>
              <HiveVideoPlayer
                videoUrl={post.videoUrl}
                title={post.content ? post.content.substring(0, 60) : 'Campus Video'}
              />
            </div>
          )}

          {isVideoModalOpen && (
            <CustomVideoModal
              videoUrl={resolveMediaUrl(post.videoUrl)}
              title={post.content ? post.content.substring(0, 60) : 'Video Player'}
              onClose={() => setIsVideoModalOpen(false)}
            />
          )}

          {/* DOCUMENT ATTACHMENTS (ONLY IF NOT ALREADY DISPLAYED AS IMAGES) */}
          {post.documents &&
            post.documents.length > 0 &&
            visualImages.length === 0 && (
              <DocumentCarousel documents={post.documents} />
            )}

          {/* INTERACTIVE POLL POST */}
          {post.poll && post.poll.question && (
            <PollCard postId={post._id} poll={post.poll} currentUser={currentUser} showToast={showToast} />
          )}

          {/* DYNAMIC EVENT CARD */}
          {(post.postType === 'event' || post.event?.title) && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                gap: '14px',
                background: 'var(--bg-surface-secondary)',
                border: '1px solid var(--border-subtle-gray)',
                borderRadius: '12px',
                padding: '14px',
                marginBottom: '14px'
              }}
            >
              <div
                style={{
                  width: '80px',
                  height: '75px',
                  borderRadius: '8px',
                  background: 'var(--accent-light-blue, rgba(37,99,235,0.1))',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--accent-primary, #2563eb)',
                  flexShrink: 0
                }}
              >
                <Calendar size={26} />
                <span style={{ fontSize: '0.65rem', fontWeight: '800', marginTop: '2px', textTransform: 'uppercase' }}>
                  EVENT
                </span>
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.92rem', fontWeight: '800', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {post.event?.title || 'Campus Event'}
                  </span>
                  {post.event?.status && (
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '12px',
                        textTransform: 'uppercase',
                        backgroundColor:
                          post.event.status === 'cancelled'
                            ? '#fee2e2'
                            : post.event.status === 'started'
                            ? '#dcfce7'
                            : post.event.status === 'ended'
                            ? '#f3f4f6'
                            : '#dbeafe',
                        color:
                          post.event.status === 'cancelled'
                            ? '#dc2626'
                            : post.event.status === 'started'
                            ? '#16a34a'
                            : post.event.status === 'ended'
                            ? '#6b7280'
                            : '#2563eb'
                      }}
                    >
                      {post.event.status === 'started' ? 'Happening Now' : post.event.status}
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  <Calendar size={12} />
                  <span>{post.event?.date || 'Upcoming Date'}</span>
                  {(post.event?.startTime || post.event?.endTime) && (
                    <>
                      <span>·</span>
                      <Clock size={12} />
                      <span>{post.event?.startTime} {post.event?.endTime ? `- ${post.event.endTime}` : ''}</span>
                    </>
                  )}
                </div>
                {post.event?.location && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    <MapPin size={12} />
                    <span>{post.event.location}</span>
                  </div>
                )}
              </div>

              {post.event?.status === 'cancelled' ? (
                <span
                  style={{
                    padding: '6px 12px',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    borderRadius: '8px',
                    backgroundColor: '#fee2e2',
                    color: '#dc2626',
                    flexShrink: 0
                  }}
                >
                  Cancelled
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleToggleEventInterest}
                  className={isInterested ? 'btn-primary' : 'btn-secondary'}
                  style={{ padding: '6px 14px', fontSize: '0.78rem', flexShrink: 0 }}
                >
                  {isInterested ? 'Interested ✓' : 'Interested'}
                </button>
              )}
            </div>
          )}
        </>
      )}

      {/* HASHTAG PILLS ROW */}
      {explicitHashtags.length > 0 && (
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
          {explicitHashtags.map((tag, idx) => (
            <span
              key={idx}
              className="hashtag-pill"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/search?q=${encodeURIComponent(tag)}`);
              }}
              style={{ cursor: 'pointer' }}
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      {/* ENGAGEMENT FOOTER BAR: LIKE, COMMENT, REPOST, BOOKMARK, SHARE */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderTop: '1px solid var(--border-subtle-gray)',
          paddingTop: '12px',
          marginTop: '4px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          {/* Like Button */}
          <button
            type="button"
            onClick={() => onLike && onLike(post._id)}
            style={{
              background: 'none',
              border: 'none',
              color: post.isLiked ? '#ef4444' : 'var(--text-secondary)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.84rem',
              fontWeight: '600',
              cursor: 'pointer'
            }}
          >
            <Heart size={18} fill={post.isLiked ? '#ef4444' : 'none'} color={post.isLiked ? '#ef4444' : 'var(--text-secondary)'} />
            <span>{post.likesCount !== undefined ? post.likesCount : (post.likes ? post.likes.length : 0)}</span>
          </button>

          {/* Comment Button */}
          <button
            type="button"
            onClick={toggleComments}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-secondary)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.84rem',
              fontWeight: '600',
              cursor: 'pointer'
            }}
          >
            <MessageCircle size={18} color="var(--text-secondary)" />
            <span>{post.commentsCount !== undefined ? post.commentsCount : (post.repliesCount || 0)}</span>
          </button>

          {/* Repost Button */}
          <button
            type="button"
            onClick={handleRepostClick}
            style={{
              background: 'none',
              border: 'none',
              color: post.isReposted ? '#10b981' : 'var(--text-secondary)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.84rem',
              fontWeight: '600',
              cursor: 'pointer'
            }}
            title={post.isReposted ? 'Undo Repost' : 'Repost'}
          >
            <Repeat size={18} color={post.isReposted ? '#10b981' : 'var(--text-secondary)'} />
            <span>{post.repostsCount !== undefined ? post.repostsCount : (post.reposts ? post.reposts.length : 0)}</span>
          </button>

          {/* Bookmark Button */}
          <button
            type="button"
            onClick={() => onBookmark && onBookmark(post._id)}
            style={{
              background: 'none',
              border: 'none',
              color: post.isBookmarked ? 'var(--accent-primary, #2563eb)' : 'var(--text-secondary)',
              cursor: 'pointer'
            }}
          >
            <Bookmark size={18} fill={post.isBookmarked ? 'var(--accent-primary, #2563eb)' : 'none'} color={post.isBookmarked ? 'var(--accent-primary, #2563eb)' : 'var(--text-secondary)'} />
          </button>
        </div>

        {/* Share Button (Instagram-Like Share Modal) */}
        <button
          type="button"
          onClick={() => setIsShareModalOpen(true)}
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-secondary)',
            cursor: 'pointer',
            padding: '4px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '0.82rem',
            fontWeight: 600
          }}
          title="Share Post"
        >
          <Send size={16} />
          {post.sharesCount > 0 && <span>{post.sharesCount}</span>}
        </button>
      </div>

      {/* SHARE MODAL */}
      {isShareModalOpen && (
        <ShareModal
          post={post}
          currentUser={currentUser}
          onClose={() => setIsShareModalOpen(false)}
          showToast={showToast}
          onShareSuccess={() => {
            if (post.sharesCount !== undefined) {
              post.sharesCount += 1;
            }
          }}
        />
      )}

      {/* 2-TIER INLINE COMMENTS & REPLIES SECTION */}
      {isCommentsOpen && (
        <div style={{ borderTop: '1px solid var(--border-subtle-gray)', paddingTop: '14px', marginTop: '12px' }}>
          {/* Main Comment Input */}
          <form onSubmit={handleAddComment} style={{ position: 'relative', marginBottom: '14px' }}>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                value={commentInput}
                onChange={(e) => {
                  setCommentInput(e.target.value);
                  handleMentionSearch(e.target.value, 'main');
                }}
                placeholder="Write a comment... (Type @ to mention)"
                className="hive-input"
                style={{ fontSize: '0.82rem', padding: '6px 14px', height: '36px', flex: 1 }}
              />
              <button
                type="submit"
                disabled={!commentInput.trim()}
                className="btn-primary"
                style={{ padding: '0 14px', height: '36px' }}
              >
                <Send size={14} />
              </button>
            </div>

            {/* Mention Suggestions Popup for Main Comment */}
            {activeMentionTarget === 'main' &&
              (mentionSuggestions.users.length > 0 || mentionSuggestions.communities.length > 0) && (
                <div
                  style={{
                    position: 'absolute',
                    bottom: '100%',
                    left: 0,
                    right: 0,
                    marginBottom: '4px',
                    background: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-medium)',
                    borderRadius: '10px',
                    padding: '6px',
                    boxShadow: 'var(--shadow-lg)',
                    zIndex: 1000,
                    maxHeight: '180px',
                    overflowY: 'auto'
                  }}
                >
                  {mentionSuggestions.users.map((u) => (
                    <div
                      key={u._id}
                      onClick={() => insertMentionInComment(u, false)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '6px 8px',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        transition: 'background 0.1s ease'
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-surface-hover)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <img src={u.avatarUrl} alt={u.fullName} style={{ width: '24px', height: '24px', borderRadius: '50%' }} />
                      <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>{u.fullName}</span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>@{u.handle}</span>
                    </div>
                  ))}
                </div>
              )}
          </form>

          {/* Comments List */}
          {commentsLoading ? (
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center', padding: '12px 0' }}>
              Loading comments...
            </div>
          ) : comments.length === 0 ? (
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center', padding: '12px 0' }}>
              No comments yet. Be the first to share your thoughts!
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {comments.map((comment) => {
                const replies = Array.isArray(comment.replies) ? comment.replies : [];
                const hasReplies = replies.length > 0;
                const isRepliesOpen = !!expandedReplies[comment._id];
                const isReplying = replyingToCommentId === comment._id;

                return (
                  <div key={comment._id} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {/* Top-Level Parent Comment Card */}
                    <div
                      style={{
                        display: 'flex',
                        gap: '10px',
                        background: 'var(--bg-surface-secondary)',
                        padding: '10px 12px',
                        borderRadius: '10px'
                      }}
                    >
                      <img
                        src={comment.author?.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(comment.author?.email || 'comm')}`}
                        alt={comment.author?.fullName || 'User'}
                        onClick={() => navigate(`/profile/${comment.author?._id || comment.author?.email}`)}
                        style={{ width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover', cursor: 'pointer' }}
                      />

                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span
                            onClick={() => navigate(`/profile/${comment.author?._id || comment.author?.email}`)}
                            style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-primary)', cursor: 'pointer' }}
                          >
                            {comment.author?.fullName || 'Campus Member'}
                          </span>
                          <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                            {formatTimeAgo(comment.createdAt)}
                          </span>
                        </div>

                        <div style={{ fontSize: '0.82rem', color: 'var(--text-primary)', marginTop: '3px', lineHeight: '1.45' }}>
                          {renderFormattedContent(comment.content, comment.structuredMentions)}
                        </div>

                        {/* Comment Action Links: Reply, Show/Hide Replies */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginTop: '6px' }}>
                          <button
                            type="button"
                            onClick={() => {
                              if (isReplying) {
                                setReplyingToCommentId(null);
                              } else {
                                setReplyingToCommentId(comment._id);
                                const authorName = comment.author?.fullName || 'Member';
                                setReplyInputs((prev) => ({
                                  ...prev,
                                  [comment._id]: prev[comment._id] || `@${authorName} `
                                }));
                              }
                            }}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: 'var(--accent-primary, #2563eb)',
                              fontSize: '0.74rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              padding: 0
                            }}
                          >
                            {isReplying ? 'Cancel' : 'Reply'}
                          </button>

                          {hasReplies && (
                            <button
                              type="button"
                              onClick={() => {
                                setExpandedReplies((prev) => ({
                                  ...prev,
                                  [comment._id]: !prev[comment._id]
                                }));
                              }}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: 'var(--text-muted)',
                                fontSize: '0.74rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                padding: 0
                              }}
                            >
                              {isRepliesOpen
                                ? 'Hide replies'
                                : `View ${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}`}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Inline Reply Composer (Nested beneath parent comment) */}
                    {isReplying && (
                      <div
                        style={{
                          marginLeft: '36px',
                          position: 'relative',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px'
                        }}
                      >
                        <CornerDownRight size={16} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                        <input
                          type="text"
                          value={replyInputs[comment._id] || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setReplyInputs((prev) => ({ ...prev, [comment._id]: val }));
                            handleMentionSearch(val, `reply_${comment._id}`);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddReply(comment._id);
                            }
                          }}
                          placeholder={`Reply to ${comment.author?.fullName || 'comment'}...`}
                          className="hive-input"
                          style={{ fontSize: '0.78rem', padding: '5px 12px', height: '32px', flex: 1 }}
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => handleAddReply(comment._id)}
                          disabled={!(replyInputs[comment._id] || '').trim()}
                          className="btn-primary"
                          style={{ padding: '0 12px', height: '32px', fontSize: '0.76rem' }}
                        >
                          <Send size={12} />
                        </button>

                        {/* Mention Suggestions for Reply */}
                        {activeMentionTarget === `reply_${comment._id}` &&
                          (mentionSuggestions.users.length > 0 || mentionSuggestions.communities.length > 0) && (
                            <div
                              style={{
                                position: 'absolute',
                                bottom: '100%',
                                left: '24px',
                                right: 0,
                                marginBottom: '4px',
                                background: 'var(--bg-surface-elevated)',
                                border: '1px solid var(--border-medium)',
                                borderRadius: '10px',
                                padding: '6px',
                                boxShadow: 'var(--shadow-lg)',
                                zIndex: 1000,
                                maxHeight: '160px',
                                overflowY: 'auto'
                              }}
                            >
                              {mentionSuggestions.users.map((u) => (
                                <div
                                  key={u._id}
                                  onClick={() => insertMentionInComment(u, true, comment._id)}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px',
                                    padding: '5px 8px',
                                    borderRadius: '6px',
                                    cursor: 'pointer'
                                  }}
                                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-surface-hover)')}
                                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                                >
                                  <img src={u.avatarUrl} alt={u.fullName} style={{ width: '22px', height: '22px', borderRadius: '50%' }} />
                                  <span style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-primary)' }}>{u.fullName}</span>
                                  <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>@{u.handle}</span>
                                </div>
                              ))}
                            </div>
                          )}
                      </div>
                    )}

                    {/* Tier 2: Nested Replies beneath Parent Comment */}
                    {hasReplies && isRepliesOpen && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginLeft: '36px' }}>
                        {replies.map((reply) => (
                          <div
                            key={reply._id}
                            style={{
                              display: 'flex',
                              gap: '8px',
                              background: 'var(--bg-surface-tertiary, var(--bg-surface))',
                              padding: '8px 10px',
                              borderRadius: '8px',
                              borderLeft: '2px solid var(--accent-primary, #2563eb)'
                            }}
                          >
                            <img
                              src={reply.author?.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(reply.author?.email || 'reply')}`}
                              alt={reply.author?.fullName || 'User'}
                              onClick={() => navigate(`/profile/${reply.author?._id || reply.author?.email}`)}
                              style={{ width: '26px', height: '26px', borderRadius: '50%', objectFit: 'cover', cursor: 'pointer' }}
                            />

                            <div style={{ flex: 1 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span
                                  onClick={() => navigate(`/profile/${reply.author?._id || reply.author?.email}`)}
                                  style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-primary)', cursor: 'pointer' }}
                                >
                                  {reply.author?.fullName || 'Campus Member'}
                                </span>
                                <span style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>
                                  {formatTimeAgo(reply.createdAt)}
                                </span>
                              </div>

                              <div style={{ fontSize: '0.78rem', color: 'var(--text-primary)', marginTop: '2px', lineHeight: '1.4' }}>
                                {renderFormattedContent(reply.content, reply.structuredMentions)}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* REPOST COMMENTARY MODAL */}
      {isRepostModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '16px'
          }}
          onClick={() => setIsRepostModalOpen(false)}
        >
          <div
            className="hive-card"
            style={{ width: '100%', maxWidth: '480px', padding: '20px', borderRadius: '16px', background: 'var(--bg-surface-elevated)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Repeat size={18} color="#10b981" />
                <h3 className="heading-font" style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>
                  Repost to Campus Feed
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsRepostModalOpen(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmRepost} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <textarea
                placeholder="Add your commentary or thought (optional)..."
                value={repostCommentary}
                onChange={(e) => setRepostCommentary(e.target.value)}
                rows={3}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-medium)',
                  background: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                  fontSize: '0.88rem',
                  resize: 'none',
                  outline: 'none'
                }}
              />

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
                <button
                  type="button"
                  onClick={() => setIsRepostModalOpen(false)}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-medium)',
                    background: 'transparent',
                    color: 'var(--text-secondary)',
                    fontSize: '0.84rem',
                    fontWeight: '600',
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    padding: '8px 18px',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#10b981',
                    color: '#ffffff',
                    fontSize: '0.84rem',
                    fontWeight: '600',
                    cursor: 'pointer'
                  }}
                >
                  Repost
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </article>
  );
};

export default PostCard;
