import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  Users,
  ShieldCheck,
  Building2,
  Lock,
  Globe,
  Plus,
  Send,
  ArrowLeft,
  Heart,
  MessageCircle,
  X
} from 'lucide-react';

const CommunityDetailPage = () => {
  const { idOrSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [community, setCommunity] = useState(null);
  const [posts, setPosts] = useState([]);
  const [activeTab, setActiveTab] = useState('feed'); // 'feed' | 'members' | 'rules'
  const [loading, setLoading] = useState(true);
  const [postsLoading, setPostsLoading] = useState(false);

  // In-community post composer
  const [composerText, setComposerText] = useState('');
  const [isPosting, setIsPosting] = useState(false);

  // Toast
  const [toastMsg, setToastMsg] = useState('');

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  // Fetch Community Details
  const fetchCommunityDetails = async () => {
    try {
      setLoading(true);
      const res = await API.get(`/communities/${idOrSlug}`);
      if (res.data.success) {
        setCommunity(res.data.community);
      }
    } catch (err) {
      console.error('Error fetching community details:', err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch Community Posts
  const fetchCommunityPosts = async () => {
    try {
      setPostsLoading(true);
      const res = await API.get(`/communities/${idOrSlug}/posts`);
      if (res.data.success) {
        setPosts(res.data.posts);
      }
    } catch (err) {
      console.error('Error fetching community posts:', err);
    } finally {
      setPostsLoading(false);
    }
  };

  useEffect(() => {
    fetchCommunityDetails();
    fetchCommunityPosts();
  }, [idOrSlug]);

  // Handle Join / Leave
  const handleToggleJoin = async () => {
    if (!community) return;
    try {
      const res = await API.post(`/communities/${community._id}/join`);
      if (res.data.success) {
        setCommunity(prev => ({
          ...prev,
          isMember: res.data.isMember !== undefined ? res.data.isMember : prev.isMember,
          membersCount: res.data.membersCount !== undefined ? res.data.membersCount : prev.membersCount,
          hasPendingRequest: res.data.hasPendingRequest !== undefined ? res.data.hasPendingRequest : prev.hasPendingRequest
        }));
        showToast(res.data.message);
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update membership.');
    }
  };

  // Create Post inside community
  const handleCreateCommunityPost = async (e) => {
    e.preventDefault();
    if (!composerText.trim() || !community) return;

    try {
      setIsPosting(true);
      const res = await API.post('/posts', {
        content: composerText.trim(),
        postType: community.isOfficial ? 'announcement' : 'general',
        tag: community.name,
        department: community.department,
        visibility: 'institution'
      });

      if (res.data.success) {
        setPosts(prev => [res.data.post, ...prev]);
        setComposerText('');
        showToast(`Published to ${community.name}!`);
      }
    } catch (err) {
      console.error('Error publishing post:', err);
      showToast('Error publishing post.');
    } finally {
      setIsPosting(false);
    }
  };

  if (loading) {
    return (
      <div className="hive-card" style={{ padding: '30px', height: '160px' }}>
        <div className="skeleton-box" style={{ width: '100%', height: '100%' }} />
      </div>
    );
  }

  if (!community) {
    return (
      <div className="hive-card" style={{ padding: '40px', textAlign: 'center' }}>
        <h2>Community not found.</h2>
        <button onClick={() => navigate('/communities')} className="btn-secondary" style={{ marginTop: '12px' }}>
          Back to Communities
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* Toast */}
      {toastMsg && (
        <div style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          zIndex: 9999,
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-medium)',
          color: 'var(--text-primary)',
          padding: '10px 16px',
          borderRadius: '8px',
          fontSize: '0.85rem'
        }}>
          {toastMsg}
        </div>
      )}

      {/* HEADER BANNER CARD */}
      <div className="hive-card" style={{ padding: '24px' }}>
        <button
          onClick={() => navigate('/communities')}
          style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', marginBottom: '14px' }}
        >
          <ArrowLeft size={15} /> Back to Communities
        </button>

        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px' }}>
          <div style={{ display: 'flex', gap: '14px' }}>
            <div style={{
              width: '46px',
              height: '46px',
              borderRadius: '8px',
              background: 'var(--bg-surface-hover)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1px solid var(--border-medium)'
            }}>
              <Building2 size={24} color="var(--text-primary)" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h1 className="heading-font" style={{ fontSize: '1.3rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                  {community.name}
                </h1>
                <span className="badge-royal">
                  {community.category?.replace('_', ' ') || 'Community'}
                </span>
              </div>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '4px', maxWidth: '600px' }}>
                {community.description}
              </p>
              <div style={{ display: 'flex', gap: '14px', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '8px' }}>
                <span>{community.membersCount || (community.members?.length || 0)} Members</span>
                <span>Privacy: {community.privacy || 'Public'}</span>
              </div>
            </div>
          </div>

          <button
            onClick={handleToggleJoin}
            className={community.isMember ? 'btn-secondary' : 'btn-primary'}
          >
            {community.isMember ? 'Joined Community' : community.hasPendingRequest ? 'Request Pending' : 'Join Community'}
          </button>
        </div>
      </div>

      {/* NAVIGATION TABS */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border-subtle)' }}>
        {['feed', 'members', 'rules'].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              padding: '8px 16px',
              borderRadius: '6px 6px 0 0',
              border: 'none',
              background: activeTab === tab ? 'var(--bg-surface-hover)' : 'transparent',
              borderBottom: activeTab === tab ? '2px solid var(--text-primary)' : '2px solid transparent',
              color: activeTab === tab ? 'var(--text-primary)' : 'var(--text-muted)',
              fontWeight: activeTab === tab ? '600' : '500',
              fontSize: '0.85rem',
              cursor: 'pointer',
              textTransform: 'capitalize'
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* TAB CONTENT */}
      {activeTab === 'feed' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          {/* Post Composer */}
          {community.isMember && (
            <div className="hive-card" style={{ padding: '16px' }}>
              <form onSubmit={handleCreateCommunityPost} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <textarea
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  placeholder={`Post to ${community.name}...`}
                  className="hive-input"
                  rows={2}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="submit" disabled={isPosting || !composerText.trim()} className="btn-primary" style={{ padding: '6px 14px', fontSize: '0.82rem' }}>
                    <span>{isPosting ? 'Publishing...' : 'Publish'}</span>
                    <Send size={14} />
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Posts Stream */}
          {postsLoading ? (
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', textAlign: 'center', padding: '20px' }}>Loading posts...</div>
          ) : posts.length === 0 ? (
            <div className="hive-card" style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>
              No discussions in this community yet.
            </div>
          ) : (
            posts.map((post) => (
              <article key={post._id} className="hive-card" style={{ padding: '16px' }}>
                <div style={{ display: 'flex', gap: '10px', marginBottom: '10px' }}>
                  <img
                    src={post.author?.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${post.author?.email}`}
                    alt={post.author?.fullName}
                    style={{ width: '34px', height: '34px', borderRadius: '50%' }}
                  />
                  <div>
                    <span style={{ fontSize: '0.85rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>
                      {post.author?.fullName}
                    </span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {post.createdAt ? new Date(post.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' }) : ''}
                    </span>
                  </div>
                </div>

                <p style={{ fontSize: '0.88rem', color: 'var(--text-primary)', lineHeight: '1.5' }}>{post.content}</p>
              </article>
            ))
          )}
        </div>
      )}

      {activeTab === 'members' && (
        <div className="hive-card" style={{ padding: '20px' }}>
          <h3 className="heading-font" style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '12px' }}>
            Community Members
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {(community.members || []).map((m, idx) => (
              <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px', borderRadius: '6px', background: 'var(--bg-canvas)' }}>
                <img
                  src={m.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${m.email || idx}`}
                  alt={m.fullName || 'Member'}
                  style={{ width: '32px', height: '32px', borderRadius: '50%' }}
                />
                <div>
                  <span style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-primary)', display: 'block' }}>
                    {m.fullName || 'Campus Member'}
                  </span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {m.department || 'PSGCAS'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'rules' && (
        <div className="hive-card" style={{ padding: '20px' }}>
          <h3 className="heading-font" style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '12px' }}>
            Community Guidelines & Rules
          </h3>
          <ul style={{ paddingLeft: '20px', fontSize: '0.85rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {(community.rules || ['Be respectful and follow campus guidelines.']).map((r, idx) => (
              <li key={idx}>{r}</li>
            ))}
          </ul>
        </div>
      )}

    </div>
  );
};

export default CommunityDetailPage;
