import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import API from '../services/api';
import PostComposer from '../components/home/PostComposer';
import FeedTabs from '../components/home/FeedTabs';
import PostCard from '../components/home/PostCard';
import RightSidebar from '../components/home/RightSidebar';
import { Flag, X } from 'lucide-react';

const HomeFeedPage = ({ propUser }) => {
  const { user: authUser } = useAuth();
  const { socket } = useNotifications();
  const user = propUser || authUser;

  const [activeTab, setActiveTab] = useState('all');
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Toast
  const [toastMsg, setToastMsg] = useState('');

  // Report Modal
  const [reportModalPostId, setReportModalPostId] = useState(null);
  const [reportReason, setReportReason] = useState('Non-college or irrelevant content');
  const [reportSuccessMsg, setReportSuccessMsg] = useState('');

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  // Fetch Feed Posts
  const fetchFeed = async () => {
    try {
      setLoading(true);
      const res = await API.get(`/posts?tab=${activeTab}`);
      if (res.data?.success) {
        setPosts(res.data.posts || []);
      }
    } catch (err) {
      console.error('Error fetching feed posts:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFeed();
  }, [activeTab]);

  // Real-time Feed Engagement Synchronization via Socket.IO
  useEffect(() => {
    if (!socket) return;

    const handleLikeUpdated = (data) => {
      if (!data?.postId) return;
      setPosts((prev) =>
        prev.map((p) => {
          if (p._id !== data.postId) return p;
          const isActingUser = user?._id && String(data.userId) === String(user._id);
          const nextCount = typeof data.likesCount === 'number' ? data.likesCount : (data.likeCount ?? p.likesCount);
          return {
            ...p,
            likesCount: nextCount,
            ...(isActingUser && typeof data.isLiked === 'boolean' ? { isLiked: data.isLiked } : {})
          };
        })
      );
    };

    const handleCommentCreated = (data) => {
      if (!data?.postId) return;
      setPosts((prev) =>
        prev.map((p) => {
          if (p._id !== data.postId) return p;
          const currentCount = p.commentsCount ?? (p.comments ? p.comments.length : 0);
          const newCount = typeof data.commentsCount === 'number' ? data.commentsCount : currentCount + 1;
          return {
            ...p,
            commentsCount: newCount
          };
        })
      );
    };

    const handleSaveUpdated = (data) => {
      if (!data?.postId) return;
      const isActingUser = user?._id && String(data.userId) === String(user._id);
      setPosts((prev) => {
        if (isActingUser && activeTab === 'saved' && !data.isSaved && !data.isBookmarked) {
          return prev.filter((p) => p._id !== data.postId);
        }
        return prev.map((p) => {
          if (p._id !== data.postId) return p;
          if (isActingUser) {
            const isSaved = data.isSaved ?? data.isBookmarked;
            return {
              ...p,
              isSaved,
              isBookmarked: isSaved
            };
          }
          return p;
        });
      });
    };

    socket.on('post:like-updated', handleLikeUpdated);
    socket.on('post:comment-created', handleCommentCreated);
    socket.on('post:save-updated', handleSaveUpdated);

    return () => {
      socket.off('post:like-updated', handleLikeUpdated);
      socket.off('post:comment-created', handleCommentCreated);
      socket.off('post:save-updated', handleSaveUpdated);
    };
  }, [socket, user?._id, activeTab]);

  const handlePostCreated = (newPost) => {
    setPosts((prev) => [newPost, ...prev]);
  };

  const handleLike = async (postId) => {
    // Optimistic toggle
    setPosts((prev) =>
      prev.map((p) => {
        if (p._id !== postId) return p;
        const currentlyLiked = !!p.isLiked;
        return {
          ...p,
          isLiked: !currentlyLiked,
          likesCount: Math.max(0, (p.likesCount || 0) + (currentlyLiked ? -1 : 1))
        };
      })
    );

    try {
      const res = await API.post(`/posts/${postId}/like`);
      if (res.data?.success) {
        setPosts((prev) =>
          prev.map((p) =>
            p._id === postId
              ? { ...p, isLiked: res.data.isLiked, likesCount: res.data.likesCount ?? res.data.likeCount }
              : p
          )
        );
      }
    } catch (err) {
      console.error('Like error:', err);
      fetchFeed();
    }
  };

  const handleBookmark = async (postId) => {
    try {
      const res = await API.post(`/posts/${postId}/save`);
      if (res.data?.success) {
        const isSaved = res.data.isSaved ?? res.data.isBookmarked;
        setPosts((prev) =>
          prev.map((p) =>
            p._id === postId
              ? { ...p, isSaved, isBookmarked: isSaved }
              : p
          )
        );
        showToast(isSaved ? 'Post saved to bookmarks.' : 'Post removed from bookmarks.');
      }
    } catch (err) {
      console.error('Bookmark error:', err);
    }
  };

  const handleDeletePost = async (postId) => {
    if (!window.confirm('Are you sure you want to delete this post?')) return;
    try {
      const res = await API.delete(`/posts/${postId}`);
      if (res.data?.success) {
        setPosts((prev) => prev.filter((p) => p._id !== postId));
        showToast('Post deleted.');
      }
    } catch (err) {
      showToast('Error deleting post.');
    }
  };

  const handleRepost = async (postId, commentary = '') => {
    try {
      const res = await API.post(`/posts/${postId}/repost`, { commentary });
      if (res.data?.success) {
        if (res.data.isReposted) {
          if (res.data.repostPost) {
            setPosts((prev) => [
              res.data.repostPost,
              ...prev.map((p) => (p._id === postId ? { ...p, isReposted: true, repostsCount: res.data.repostsCount } : p))
            ]);
          } else {
            setPosts((prev) =>
              prev.map((p) => (p._id === postId ? { ...p, isReposted: true, repostsCount: res.data.repostsCount } : p))
            );
          }
          showToast('Post reposted to your feed!');
        } else {
          setPosts((prev) =>
            prev
              .filter((p) => !(p.isRepost && (p.originalPost?._id === postId || p.originalPost === postId) && (p.author?._id === user?._id || p.author === user?._id)))
              .map((p) => (p._id === postId ? { ...p, isReposted: false, repostsCount: res.data.repostsCount } : p))
          );
          showToast('Repost removed.');
        }
      }
    } catch (err) {
      console.error('Repost error:', err);
      showToast(err.response?.data?.message || 'Failed to repost.');
    }
  };

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    if (!reportModalPostId) return;

    try {
      const res = await API.post(`/posts/${reportModalPostId}/report`, { reason: reportReason });
      if (res.data?.success) {
        setReportSuccessMsg('Report submitted to campus moderators.');
        setTimeout(() => {
          setReportModalPostId(null);
          setReportSuccessMsg('');
        }, 1500);
      }
    } catch (err) {
      setReportSuccessMsg(err.response?.data?.message || 'Report failed.');
    }
  };

  return (
    <div style={{ width: '100%' }}>
      <style>{`
        .hive-home-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 24px;
        }

        @media (min-width: 990px) {
          .hive-home-grid {
            grid-template-columns: 1fr 320px !important;
          }
        }
      `}</style>

      {/* TOAST FEEDBACK */}
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 9999,
            background: 'var(--bg-surface-elevated)',
            border: '1px solid var(--border-medium)',
            color: 'var(--text-primary)',
            padding: '10px 18px',
            borderRadius: '12px',
            fontSize: '0.84rem',
            boxShadow: 'var(--shadow-md)'
          }}
        >
          {toastMsg}
        </div>
      )}

      {/* 2-COLUMN CENTER FEED & RIGHT SIDEBAR */}
      <div className="hive-home-grid">
        {/* CENTER FEED STREAM */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 }}>
          {/* Post Composer */}
          <PostComposer user={user} onPostCreated={handlePostCreated} showToast={showToast} />

          {/* Feed Navigation Tabs */}
          <FeedTabs activeTab={activeTab} onTabChange={setActiveTab} />

          {/* Dynamic Feed Post Cards */}
          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {[1, 2].map((n) => (
                <div key={n} className="hive-card" style={{ padding: '20px', borderRadius: '16px' }}>
                  <div style={{ display: 'flex', gap: '12px', marginBottom: '14px' }}>
                    <div className="skeleton-box" style={{ width: '42px', height: '42px', borderRadius: '50%' }} />
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div className="skeleton-box" style={{ width: '140px', height: '14px' }} />
                      <div className="skeleton-box" style={{ width: '100px', height: '10px' }} />
                    </div>
                  </div>
                  <div className="skeleton-box" style={{ width: '100%', height: '60px' }} />
                </div>
              ))}
            </div>
          ) : posts.length === 0 ? (
            <div className="hive-card" style={{ padding: '48px 24px', textAlign: 'center', color: 'var(--text-muted)', borderRadius: '16px' }}>
              <p style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '6px' }}>
                No posts in this feed yet.
              </p>
              <span style={{ fontSize: '0.82rem' }}>Be the first to share an update with your campus community.</span>
            </div>
          ) : (
            posts.map((post) => (
              <PostCard
                key={post._id}
                post={post}
                currentUser={user}
                onLike={handleLike}
                onBookmark={handleBookmark}
                onDelete={handleDeletePost}
                onReport={(id) => setReportModalPostId(id)}
                onRepost={handleRepost}
                showToast={showToast}
              />
            ))
          )}
        </div>

        {/* RIGHT CONTEXTUAL DISCOVERY SIDEBAR */}
        <RightSidebar user={user} showToast={showToast} />
      </div>

      {/* REPORT MODAL */}
      {reportModalPostId && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '16px'
          }}
        >
          <div className="hive-card" style={{ width: '100%', maxWidth: '420px', padding: '20px', borderRadius: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Flag size={16} color="var(--text-primary)" />
                <h3 className="heading-font" style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                  Report Content
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReportModalPostId(null)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={16} />
              </button>
            </div>

            {reportSuccessMsg ? (
              <div style={{ fontSize: '0.85rem', color: 'var(--text-primary)', textAlign: 'center', padding: '16px 0' }}>
                {reportSuccessMsg}
              </div>
            ) : (
              <form onSubmit={handleSubmitReport} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Reason for reporting:</label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="hive-input"
                  style={{ fontSize: '0.82rem' }}
                >
                  <option value="Non-college or irrelevant content">Non-college or irrelevant content</option>
                  <option value="Inappropriate or offensive language">Inappropriate or offensive language</option>
                  <option value="Spam or misleading information">Spam or misleading information</option>
                  <option value="Harassment or personal attack">Harassment or personal attack</option>
                </select>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setReportModalPostId(null)}
                    className="btn-secondary"
                    style={{ padding: '6px 14px', fontSize: '0.8rem' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn-primary"
                    style={{ padding: '6px 14px', fontSize: '0.8rem' }}
                  >
                    Submit Report
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default HomeFeedPage;
