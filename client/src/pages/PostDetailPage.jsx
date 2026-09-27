import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import PostCard from '../components/home/PostCard';
import { ArrowLeft, Loader2, AlertCircle } from 'lucide-react';

const PostDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  useEffect(() => {
    const fetchPost = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await API.get(`/posts/${id}`);
        if (res.data?.success && res.data.post) {
          setPost(res.data.post);
        } else {
          setError('Post not found or unavailable.');
        }
      } catch (err) {
        console.error('Failed to fetch post details:', err);
        setError(err.response?.data?.message || 'Failed to load post.');
      } finally {
        setLoading(false);
      }
    };

    if (id) fetchPost();
  }, [id]);

  const handleLike = async (postId) => {
    try {
      const res = await API.post(`/posts/${postId}/like`);
      if (res.data?.success) {
        setPost((prev) =>
          prev ? { ...prev, isLiked: res.data.isLiked, likesCount: res.data.likesCount } : prev
        );
      }
    } catch (err) {
      console.error('Like error:', err);
    }
  };

  const handleBookmark = async (postId) => {
    try {
      const res = await API.post(`/posts/${postId}/bookmark`);
      if (res.data?.success) {
        setPost((prev) =>
          prev ? { ...prev, isBookmarked: res.data.isBookmarked } : prev
        );
      }
    } catch (err) {
      console.error('Bookmark error:', err);
    }
  };

  const handleDelete = async (postId) => {
    try {
      const res = await API.delete(`/posts/${postId}`);
      if (res.data?.success) {
        navigate('/');
      }
    } catch (err) {
      console.error('Delete error:', err);
    }
  };

  return (
    <div style={{ maxWidth: '680px', margin: '0 auto', padding: '20px 16px' }}>
      <button
        type="button"
        onClick={() => navigate(-1)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          background: 'none',
          border: 'none',
          color: 'var(--text-secondary)',
          fontSize: '0.88rem',
          fontWeight: 600,
          cursor: 'pointer',
          marginBottom: '16px',
          padding: '4px 0'
        }}
      >
        <ArrowLeft size={18} />
        <span>Back</span>
      </button>

      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            background: 'var(--accent-primary, #2563eb)',
            color: '#fff',
            padding: '10px 18px',
            borderRadius: '10px',
            fontSize: '0.85rem',
            fontWeight: 600,
            zIndex: 9999,
            boxShadow: 'var(--shadow-lg)'
          }}
        >
          {toastMsg}
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '300px', gap: '12px' }}>
          <Loader2 size={32} className="hive-spin" style={{ animation: 'spin 1s linear infinite', color: 'var(--accent-primary)' }} />
          <span style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>Loading post...</span>
        </div>
      ) : error ? (
        <div
          className="hive-card"
          style={{
            padding: '32px 20px',
            textAlign: 'center',
            borderRadius: '16px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '12px'
          }}
        >
          <AlertCircle size={36} color="#ef4444" />
          <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
            Post Not Available
          </h3>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0, maxWidth: '400px' }}>
            {error}
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="btn-primary"
            style={{ marginTop: '8px', padding: '8px 20px', fontSize: '0.84rem' }}
          >
            Go to Home Feed
          </button>
        </div>
      ) : post ? (
        <PostCard
          post={post}
          currentUser={user}
          onLike={handleLike}
          onBookmark={handleBookmark}
          onDelete={handleDelete}
          showToast={showToast}
        />
      ) : null}
    </div>
  );
};

export default PostDetailPage;

