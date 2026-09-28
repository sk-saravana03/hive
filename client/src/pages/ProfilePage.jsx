import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import PostCard from '../components/home/PostCard';
import {
  Edit3,
  Camera,
  UserPlus,
  UserCheck,
  Github,
  Linkedin,
  Globe,
  Award,
  BookOpen,
  Briefcase,
  User as UserIcon,
  X,
  MessageCircle,
  Check
} from 'lucide-react';

const ProfilePage = () => {
  const { idOrEmail } = useParams();
  const { user: authUser, updateUser } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [profileData, setProfileData] = useState(null);
  const [userPosts, setUserPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [postsLoading, setPostsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [isConnected, setIsConnected] = useState(false);

  // Sectional Edit Profile Modal State
  const [showEditModal, setShowEditModal] = useState(false);
  const [editSectionTab, setEditSectionTab] = useState('personal'); // 'personal' | 'academic' | 'professional' | 'social' | 'certifications'

  // Editable Form Fields
  const [editForm, setEditForm] = useState({
    fullName: '',
    username: '',
    bio: '',
    avatarUrl: '',
    department: '',
    departmentCode: '',
    joinYear: '',
    rollNo: '',
    titleOrDesignation: '',
    role: '',
    company: '',
    skillsStr: '',
    githubUrl: '',
    linkedinUrl: '',
    portfolioUrl: '',
    certifications: []
  });

  const [certName, setCertName] = useState('');
  const [certOrg, setCertOrg] = useState('');
  const [certDate, setCertDate] = useState('');
  const [certLink, setCertLink] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const isSelf = !idOrEmail || (authUser && (authUser._id === idOrEmail || authUser.email === idOrEmail || authUser.rollNo === idOrEmail));

  // Fetch Profile Data
  useEffect(() => {
    const fetchProfile = async () => {
      try {
        setLoading(true);
        const targetId = idOrEmail || (authUser && authUser._id);
        if (!targetId) return;

        const res = await API.get(`/users/profile/${targetId}`);
        if (res.data?.success && res.data.user) {
          const u = res.data.user;
          setProfileData(u);
          setIsConnected(!!u.isFollowing);

          // Populate edit form defaults
          setEditForm({
            fullName: u.fullName || '',
            username: u.username || u.rollNo || '',
            bio: u.bio || '',
            avatarUrl: u.avatarUrl || '',
            department: u.department || '',
            departmentCode: u.departmentCode || '',
            joinYear: u.joinYear || '',
            rollNo: u.rollNo || '',
            titleOrDesignation: u.titleOrDesignation || '',
            role: u.professional?.role || '',
            company: u.professional?.company || '',
            skillsStr: (u.skills || []).join(', '),
            githubUrl: u.professional?.githubUrl || '',
            linkedinUrl: u.professional?.linkedinUrl || '',
            portfolioUrl: u.professional?.portfolioUrl || '',
            certifications: u.certifications || []
          });
        }
      } catch (err) {
        console.error('Error fetching profile:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, [idOrEmail, authUser]);

  // Fetch User Posts
  useEffect(() => {
    const fetchPosts = async () => {
      const targetId = idOrEmail || (authUser && authUser._id);
      if (!targetId) return;

      try {
        setPostsLoading(true);
        const res = await API.get(`/users/profile/${targetId}/posts`);
        if (res.data?.success) {
          setUserPosts(res.data.posts || []);
        }
      } catch (err) {
        console.error('Error fetching posts:', err);
      } finally {
        setPostsLoading(false);
      }
    };

    fetchPosts();
  }, [idOrEmail, authUser]);

  const profile = isSelf ? (profileData || authUser) : profileData;

  // Real-Time Socket Connection for Relationship Changes
  useEffect(() => {
    const socketCreator = io || window.io;
    if (socketCreator && profile?._id) {
      const token = localStorage.getItem('hive_token');
      const socketUrl = import.meta.env.VITE_SOCKET_URL || (window.location.hostname === 'localhost' ? 'http://localhost:5000' : window.location.origin);
      const sk = socketCreator(socketUrl, {
        auth: { token },
        transports: ['websocket', 'polling']
      });

      sk.on('connection:update', (data) => {
        if (!data) return;
        const targetIdStr = profile._id.toString();
        if (data.targetUserId === targetIdStr || data.user?._id === targetIdStr) {
          if (data.connectionStatus) {
            setProfileData(prev => {
              if (!prev) return prev;
              const wasConnected = prev.connectionStatus === 'connected';
              const isNowConnected = data.connectionStatus === 'connected';
              let newCount = prev.connectionsCount || 0;
              if (!wasConnected && isNowConnected) newCount += 1;
              if (wasConnected && !isNowConnected) newCount = Math.max(0, newCount - 1);

              return {
                ...prev,
                connectionStatus: data.connectionStatus,
                connectionId: data.connectionId || prev.connectionId,
                isFollowing: isNowConnected ? true : prev.isFollowing,
                connectionsCount: newCount
              };
            });
          }
        }
      });

      sk.on('connection:accepted', (data) => {
        if (!data || !data.connection) return;
        const targetIdStr = profile._id.toString();
        if (data.connection.requester?.toString() === targetIdStr || data.connection.recipient?.toString() === targetIdStr) {
          setProfileData(prev => {
            if (!prev) return prev;
            return {
              ...prev,
              connectionStatus: 'connected',
              isFollowing: true,
              connectionsCount: (prev.connectionsCount || 0) + 1,
              followersCount: (prev.followersCount || 0) + 1
            };
          });
        }
      });

      sk.on('connection:rejected', (data) => {
        if (!data || !data.connection) return;
        const targetIdStr = profile._id.toString();
        if (data.connection.requester?.toString() === targetIdStr || data.connection.recipient?.toString() === targetIdStr) {
          setProfileData(prev => {
            if (!prev) return prev;
            return {
              ...prev,
              connectionStatus: 'not_connected'
            };
          });
        }
      });

      sk.on('connection:removed', (data) => {
        if (!data) return;
        const targetIdStr = profile._id.toString();
        if (data.by?.toString() === targetIdStr || data.targetUserId?.toString() === targetIdStr || data.peerUserId?.toString() === targetIdStr) {
          setProfileData(prev => {
            if (!prev) return prev;
            return {
              ...prev,
              connectionStatus: 'not_connected',
              connectionsCount: data.connectionsCount !== undefined ? data.connectionsCount : Math.max(0, (prev.connectionsCount || 1) - 1),
              followersCount: data.followersCount !== undefined ? data.followersCount : prev.followersCount,
              followingCount: data.followingCount !== undefined ? data.followingCount : prev.followingCount
            };
          });
        }
      });

      sk.on('user:follow-updated', (data) => {
        if (!data) return;
        const targetIdStr = profile._id.toString();
        if (data.followerId === authUser?._id && profile?._id) {
          setProfileData(prev => prev ? {
            ...prev,
            isFollowing: data.isFollowing,
            followersCount: data.followersCount !== undefined ? data.followersCount : prev.followersCount
          } : prev);
        } else if (data.targetUserId === targetIdStr || data.followerId === targetIdStr) {
          setProfileData(prev => prev ? {
            ...prev,
            followersCount: data.followersCount !== undefined ? data.followersCount : prev.followersCount,
            followingCount: data.followingCount !== undefined ? data.followingCount : prev.followingCount
          } : prev);
        }
      });

      return () => {
        sk.disconnect();
      };
    }
  }, [profile?._id, authUser?._id]);

  // Connection Handlers
  const handleSendConnectionRequest = async () => {
    if (!profile?._id) return;
    try {
      const res = await API.post(`/connections/request/${profile._id}`);
      if (res.data?.success) {
        setProfileData(prev => ({
          ...prev,
          connectionStatus: 'pending_outgoing',
          connectionId: res.data.connection?._id
        }));
      }
    } catch (err) {
      console.error('Send connection request error:', err);
    }
  };

  const handleAcceptConnectionRequest = async () => {
    if (!profile?._id) return;
    try {
      const connId = profile.connectionId || profile._id;
      const res = await API.post(`/connections/accept/${connId}`);
      if (res.data?.success) {
        setProfileData(prev => ({
          ...prev,
          connectionStatus: 'connected',
          isFollowing: true,
          connectionsCount: (prev.connectionsCount || 0) + 1,
          followersCount: (prev.followersCount || 0) + 1
        }));
      }
    } catch (err) {
      console.error('Accept connection error:', err);
    }
  };

  const handleRejectConnectionRequest = async () => {
    if (!profile?._id) return;
    try {
      const connId = profile.connectionId || profile._id;
      const res = await API.post(`/connections/reject/${connId}`);
      if (res.data?.success) {
        setProfileData(prev => ({
          ...prev,
          connectionStatus: 'not_connected'
        }));
      }
    } catch (err) {
      console.error('Reject connection error:', err);
    }
  };

  const handleCancelConnectionRequest = async () => {
    if (!profile?._id) return;
    try {
      const connId = profile.connectionId || profile._id;
      const res = await API.post(`/connections/cancel/${connId}`);
      if (res.data?.success) {
        setProfileData(prev => ({
          ...prev,
          connectionStatus: 'not_connected'
        }));
      }
    } catch (err) {
      console.error('Cancel connection error:', err);
    }
  };

  const handleRemoveConnection = async () => {
    if (!profile?._id) return;
    try {
      const res = await API.delete(`/connections/${profile._id}`);
      if (res.data?.success) {
        setProfileData(prev => ({
          ...prev,
          connectionStatus: 'not_connected',
          connectionsCount: Math.max(0, (prev.connectionsCount || 1) - 1)
        }));
      }
    } catch (err) {
      console.error('Remove connection error:', err);
    }
  };

  // Follow Handler (Independent from Connection)
  const handleToggleFollow = async () => {
    if (!profile?._id) return;
    try {
      const res = await API.post(`/users/${profile._id}/follow`);
      if (res.data?.success) {
        setProfileData(prev => ({
          ...prev,
          isFollowing: res.data.isFollowing,
          followersCount: res.data.followersCount !== undefined ? res.data.followersCount : prev.followersCount
        }));
      }
    } catch (err) {
      console.error('Follow toggle error:', err);
    }
  };

  // Open Direct Conversation
  const handleOpenConversation = () => {
    if (!profile?._id) return;
    navigate(`/messages?dm=${profile._id}`);
  };

  // Save Sectional Profile Edit
  const handleSaveProfileSection = async (e) => {
    e.preventDefault();
    try {
      setSavingEdit(true);
      const parsedSkills = editForm.skillsStr.split(',').map((s) => s.trim()).filter(Boolean);

      const updatePayload = {
        fullName: editForm.fullName,
        username: editForm.username,
        bio: editForm.bio,
        avatarUrl: editForm.avatarUrl,
        department: editForm.department,
        titleOrDesignation: editForm.titleOrDesignation,
        skills: parsedSkills,
        professional: {
          role: editForm.role,
          company: editForm.company,
          githubUrl: editForm.githubUrl,
          linkedinUrl: editForm.linkedinUrl,
          portfolioUrl: editForm.portfolioUrl
        },
        certifications: editForm.certifications
      };

      const res = await API.put('/users/profile', updatePayload);
      if (res.data?.success) {
        setProfileData(res.data.user);
        if (isSelf && updateUser) updateUser(res.data.user);
        setShowEditModal(false);
      }
    } catch (err) {
      console.error('Save profile error:', err);
    } finally {
      setSavingEdit(false);
    }
  };

  // Add Certification
  const handleAddCertification = () => {
    if (!certName.trim()) return;
    const newCert = {
      name: certName.trim(),
      issuingOrganization: certOrg.trim(),
      issueDate: certDate || new Date().toISOString().split('T')[0],
      credentialUrl: certLink.trim()
    };
    setEditForm((prev) => ({
      ...prev,
      certifications: [...prev.certifications, newCert]
    }));
    setCertName('');
    setCertOrg('');
    setCertDate('');
    setCertLink('');
  };

  // Remove Certification
  const handleRemoveCertification = (idxToRemove) => {
    setEditForm((prev) => ({
      ...prev,
      certifications: prev.certifications.filter((_, idx) => idx !== idxToRemove)
    }));
  };

  // Post Actions for Profile Feed Stream
  const handleLikePost = async (postId) => {
    try {
      const res = await API.post(`/posts/${postId}/like`);
      if (res.data?.success) {
        setUserPosts(prev => prev.map(p => {
          if (p._id === postId) {
            return {
              ...p,
              isLiked: res.data.isLiked,
              likesCount: res.data.likesCount
            };
          }
          return p;
        }));
      }
    } catch (err) {
      console.error('Error toggling like on profile post:', err);
    }
  };

  const handleBookmarkPost = async (postId) => {
    try {
      const res = await API.post(`/posts/${postId}/save`);
      if (res.data?.success) {
        setUserPosts(prev => prev.map(p => {
          if (p._id === postId) {
            return { ...p, isBookmarked: res.data.isSaved };
          }
          return p;
        }));
      }
    } catch (err) {
      console.error('Error saving post from profile:', err);
    }
  };

  const handleDeletePost = async (postId) => {
    try {
      const res = await API.delete(`/posts/${postId}`);
      if (res.data?.success) {
        setUserPosts(prev => prev.filter(p => p._id !== postId));
      }
    } catch (err) {
      console.error('Error deleting post from profile:', err);
    }
  };

  const handleRepostPost = async (postId, commentary = '') => {
    try {
      const res = await API.post(`/posts/${postId}/repost`, { commentary });
      if (res.data?.success) {
        if (res.data.isReposted) {
          if (res.data.repostPost) {
            setUserPosts(prev => [
              res.data.repostPost,
              ...prev.map(p => p._id === postId ? { ...p, isReposted: true, repostsCount: res.data.repostsCount } : p)
            ]);
          } else {
            setUserPosts(prev => prev.map(p => p._id === postId ? { ...p, isReposted: true, repostsCount: res.data.repostsCount } : p));
          }
        } else {
          setUserPosts(prev =>
            prev
              .filter(p => !(p.isRepost && (p.originalPost?._id === postId || p.originalPost === postId) && (p.author?._id === authUser?._id || p.author === authUser?._id)))
              .map(p => p._id === postId ? { ...p, isReposted: false, repostsCount: res.data.repostsCount } : p)
          );
        }
      }
    } catch (err) {
      console.error('Error reposting from profile:', err);
    }
  };

  if (loading) {
    return (
      <div style={{ maxWidth: '1000px', margin: '0 auto', width: '100%' }}>
        <div className="hive-card" style={{ padding: '32px', borderRadius: '20px' }}>
          <div className="skeleton-box" style={{ width: '80px', height: '80px', borderRadius: '50%', marginBottom: '16px' }} />
          <div className="skeleton-box" style={{ width: '200px', height: '24px', marginBottom: '10px' }} />
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div style={{ maxWidth: '1000px', margin: '0 auto', textAlign: 'center', padding: '48px 0' }}>
        <h2>User profile not found.</h2>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', maxWidth: '1000px', margin: '0 auto' }}>
      {/* PROFESSIONAL PROFILE HERO CARD */}
      <div className="hive-card" style={{ padding: '28px', borderRadius: '20px', background: 'var(--bg-surface)', marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
          {/* Avatar & Main Info */}
          <div style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
            <img
              src={profile.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${profile.email}`}
              alt={profile.fullName}
              style={{ width: '84px', height: '84px', borderRadius: '50%', objectFit: 'cover', border: '3px solid var(--border-subtle-gray)' }}
            />

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <h1 className="heading-font" style={{ fontSize: '1.4rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
                  {profile.fullName}
                </h1>
                <span className="badge-royal" style={{ textTransform: 'capitalize', fontSize: '0.72rem' }}>
                  {profile.role || 'Member'}
                </span>
              </div>
              <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)', display: 'block', marginTop: '2px' }}>
                @{profile.username || profile.rollNo || 'user'} • {profile.department || 'PSG College of Arts and Science'}
              </span>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginTop: '8px', marginBottom: 0, lineHeight: '1.4' }}>
                {profile.bio || 'No bio specified yet.'}
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            {!isSelf && (
              <>
                {/* CONNECTION BUTTONS */}
                {profile.connectionStatus === 'connected' ? (
                  <button
                    onClick={handleRemoveConnection}
                    title="Connected. Click to remove connection."
                    className="btn-secondary"
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: '700' }}
                  >
                    <span>🤜🤛 Connected</span>
                  </button>
                ) : profile.connectionStatus === 'pending_outgoing' ? (
                  <button
                    onClick={handleCancelConnectionRequest}
                    title="Request sent. Click to cancel."
                    className="btn-secondary"
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: '700', color: '#f59e0b' }}
                  >
                    <span>⏳ Request Sent</span>
                  </button>
                ) : profile.connectionStatus === 'pending_incoming' ? (
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      onClick={handleAcceptConnectionRequest}
                      className="btn-primary"
                      style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: '700' }}
                    >
                      <span>🤜🤛 Accept</span>
                    </button>
                    <button
                      onClick={handleRejectConnectionRequest}
                      className="btn-secondary"
                      style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: '700', color: '#ef4444' }}
                    >
                      <span>🫷 Reject</span>
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={handleSendConnectionRequest}
                    className="btn-primary"
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: '700' }}
                  >
                    <span>🤛 Connect</span>
                  </button>
                )}

                {/* FOLLOW BUTTON (👀) - Shown unless incoming request where Accept/Reject is priority */}
                {profile.connectionStatus !== 'pending_incoming' && (
                  <button
                    onClick={handleToggleFollow}
                    className="btn-secondary"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 16px',
                      borderRadius: '10px',
                      fontSize: '0.84rem',
                      fontWeight: '700',
                      background: profile.isFollowing ? 'var(--bg-surface-secondary)' : undefined
                    }}
                  >
                    <span>{profile.isFollowing ? '👀 Following' : '👀 Follow'}</span>
                  </button>
                )}

                {/* MESSAGE BUTTON */}
                {profile.canMessage !== false ? (
                  <button
                    onClick={handleOpenConversation}
                    className="btn-secondary"
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: '700' }}
                  >
                    <MessageCircle size={16} />
                    <span>Message</span>
                  </button>
                ) : (
                  <button
                    disabled
                    title={profile.messagePrivacyReason || 'This user accepts direct messages from connections only.'}
                    className="btn-secondary"
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: '700', opacity: 0.5, cursor: 'not-allowed' }}
                  >
                    <MessageCircle size={16} />
                    <span>Message</span>
                  </button>
                )}
              </>
            )}

            {isSelf && (
              <button
                onClick={() => setShowEditModal(true)}
                className="btn-secondary"
                style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: '700' }}
              >
                <Edit3 size={16} />
                <span>Edit Profile</span>
              </button>
            )}
          </div>
        </div>

        {/* METRICS & QUICK LINKS */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginTop: '20px', paddingTop: '16px', borderTop: '1px solid var(--border-subtle-gray)' }}>
          <div style={{ display: 'flex', gap: '20px', fontSize: '0.86rem' }}>
            <div
              onClick={() => isSelf && navigate('/circle')}
              style={{ cursor: isSelf ? 'pointer' : 'default', transition: 'opacity 0.15s' }}
              title={isSelf ? 'View your Circle & Connections' : undefined}
            >
              <strong style={{ color: 'var(--text-primary)' }}>{profile.connectionsCount !== undefined ? profile.connectionsCount : 0}</strong> <span style={{ color: 'var(--text-muted)' }}>Connections</span>
            </div>
            <div
              onClick={() => isSelf && navigate('/circle')}
              style={{ cursor: isSelf ? 'pointer' : 'default', transition: 'opacity 0.15s' }}
              title={isSelf ? 'View your Followers' : undefined}
            >
              <strong style={{ color: 'var(--text-primary)' }}>{profile.followersCount !== undefined ? profile.followersCount : (profile.followers?.length || 0)}</strong> <span style={{ color: 'var(--text-muted)' }}>Followers</span>
            </div>
            <div
              onClick={() => isSelf && navigate('/circle')}
              style={{ cursor: isSelf ? 'pointer' : 'default', transition: 'opacity 0.15s' }}
              title={isSelf ? 'View who you are Following' : undefined}
            >
              <strong style={{ color: 'var(--text-primary)' }}>{profile.followingCount !== undefined ? profile.followingCount : (profile.following?.length || 0)}</strong> <span style={{ color: 'var(--text-muted)' }}>Following</span>
            </div>
            <div>
              <strong style={{ color: 'var(--text-primary)' }}>{userPosts.length}</strong> <span style={{ color: 'var(--text-muted)' }}>Posts</span>
            </div>
          </div>

          {/* Social Links */}
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            {profile.professional?.githubUrl && (
              <a href={profile.professional.githubUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--text-primary)' }}>
                <Github size={18} />
              </a>
            )}
            {profile.professional?.linkedinUrl && (
              <a href={profile.professional.linkedinUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--text-primary)' }}>
                <Linkedin size={18} />
              </a>
            )}
            {profile.professional?.portfolioUrl && (
              <a href={profile.professional.portfolioUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--text-primary)' }}>
                <Globe size={18} />
              </a>
            )}
          </div>
        </div>
      </div>

      {/* SECTIONAL OVERVIEW & SKILLS */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px', marginBottom: '20px' }}>
        {/* SKILLS CARD */}
        <div className="hive-card" style={{ padding: '20px', borderRadius: '16px', background: 'var(--bg-surface)' }}>
          <h3 className="heading-font" style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '12px' }}>
            Skills & Expertise
          </h3>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {(profile.skills || []).map((sk, idx) => (
              <span
                key={idx}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  fontSize: '0.78rem',
                  fontWeight: '600',
                  background: 'var(--bg-surface-secondary)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle-gray)'
                }}
              >
                {sk}
              </span>
            ))}
            {(!profile.skills || profile.skills.length === 0) && (
              <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No skills added.</span>
            )}
          </div>
        </div>

        {/* CERTIFICATIONS CARD */}
        <div className="hive-card" style={{ padding: '20px', borderRadius: '16px', background: 'var(--bg-surface)' }}>
          <h3 className="heading-font" style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '12px' }}>
            Certifications & Licenses
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {(profile.certifications || []).map((c, idx) => (
              <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Award size={18} color="var(--accent-primary)" />
                <div>
                  <span style={{ fontSize: '0.86rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>
                    {c.name}
                  </span>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    {c.issuingOrganization} • {c.issueDate}
                  </span>
                </div>
              </div>
            ))}
            {(!profile.certifications || profile.certifications.length === 0) && (
              <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No certifications listed.</span>
            )}
          </div>
        </div>
      </div>

      {/* USER POSTS FEED STREAM */}
      <div className="hive-card" style={{ padding: '24px', borderRadius: '16px', background: 'var(--bg-surface)', marginBottom: '20px' }}>
        <h3 className="heading-font" style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '16px' }}>
          {isSelf ? 'Your Posts' : `Posts by ${profile?.fullName || 'User'}`}
        </h3>

        {postsLoading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="skeleton-box" style={{ height: '140px', borderRadius: '14px' }} />
            <div className="skeleton-box" style={{ height: '140px', borderRadius: '14px' }} />
          </div>
        ) : userPosts.length === 0 ? (
          <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)', background: 'var(--bg-surface-secondary)', borderRadius: '12px' }}>
            <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: '600' }}>
              {isSelf ? "You haven't published any posts yet." : "This user hasn't published any posts yet."}
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {userPosts.map((post) => (
              <PostCard
                key={post._id}
                post={post}
                currentUser={authUser}
                onLike={handleLikePost}
                onBookmark={handleBookmarkPost}
                onDelete={handleDeletePost}
                onRepost={handleRepostPost}
              />
            ))}
          </div>
        )}
      </div>

      {/* SECTIONAL EDIT PROFILE MODAL */}
      {showEditModal && (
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
          <div
            className="hive-card"
            style={{
              width: '100%',
              maxWidth: '680px',
              borderRadius: '20px',
              background: 'var(--bg-surface)',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              maxHeight: '90vh'
            }}
          >
            {/* Modal Header */}
            <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--border-subtle-gray)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="heading-font" style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                Edit Profile
              </h3>
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Section Tabs */}
            <div style={{ display: 'flex', gap: '4px', background: 'var(--bg-surface-secondary)', padding: '6px 12px', overflowX: 'auto' }}>
              {[
                { id: 'personal', label: 'Personal' },
                { id: 'academic', label: 'Academic' },
                { id: 'professional', label: 'Professional' },
                { id: 'social', label: 'Social Links' },
                { id: 'certifications', label: 'Certifications' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setEditSectionTab(tab.id)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '8px',
                    border: 'none',
                    background: editSectionTab === tab.id ? 'var(--bg-surface)' : 'transparent',
                    color: editSectionTab === tab.id ? 'var(--text-primary)' : 'var(--text-muted)',
                    fontWeight: editSectionTab === tab.id ? '700' : '500',
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Modal Form Content */}
            <form onSubmit={handleSaveProfileSection} style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}>
              {/* SECTION: PERSONAL */}
              {editSectionTab === 'personal' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={editForm.fullName}
                      onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                      className="hive-input"
                      style={{ width: '100%', borderRadius: '10px' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                      Username / Handle
                    </label>
                    <input
                      type="text"
                      value={editForm.username}
                      onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
                      className="hive-input"
                      style={{ width: '100%', borderRadius: '10px' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                      Bio
                    </label>
                    <textarea
                      value={editForm.bio}
                      onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })}
                      className="hive-input"
                      rows={3}
                      style={{ width: '100%', borderRadius: '10px', resize: 'vertical' }}
                    />
                  </div>
                </div>
              )}

              {/* SECTION: ACADEMIC */}
              {editSectionTab === 'academic' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                      Department
                    </label>
                    <input
                      type="text"
                      value={editForm.department}
                      onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                      className="hive-input"
                      style={{ width: '100%', borderRadius: '10px' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                      Academic Title / Designation
                    </label>
                    <input
                      type="text"
                      value={editForm.titleOrDesignation}
                      onChange={(e) => setEditForm({ ...editForm, titleOrDesignation: e.target.value })}
                      className="hive-input"
                      style={{ width: '100%', borderRadius: '10px' }}
                    />
                  </div>
                </div>
              )}

              {/* SECTION: PROFESSIONAL */}
              {editSectionTab === 'professional' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                      Current Role / Job Title
                    </label>
                    <input
                      type="text"
                      value={editForm.role}
                      onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                      placeholder="e.g. Software Engineer Intern"
                      className="hive-input"
                      style={{ width: '100%', borderRadius: '10px' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                      Company / Organization
                    </label>
                    <input
                      type="text"
                      value={editForm.company}
                      onChange={(e) => setEditForm({ ...editForm, company: e.target.value })}
                      placeholder="e.g. TechCorp Solutions"
                      className="hive-input"
                      style={{ width: '100%', borderRadius: '10px' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                      Skills (comma separated)
                    </label>
                    <input
                      type="text"
                      value={editForm.skillsStr}
                      onChange={(e) => setEditForm({ ...editForm, skillsStr: e.target.value })}
                      placeholder="React, Node.js, Python, SQL"
                      className="hive-input"
                      style={{ width: '100%', borderRadius: '10px' }}
                    />
                  </div>
                </div>
              )}

              {/* SECTION: SOCIAL LINKS */}
              {editSectionTab === 'social' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                      GitHub Profile URL
                    </label>
                    <input
                      type="url"
                      value={editForm.githubUrl}
                      onChange={(e) => setEditForm({ ...editForm, githubUrl: e.target.value })}
                      placeholder="https://github.com/username"
                      className="hive-input"
                      style={{ width: '100%', borderRadius: '10px' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                      LinkedIn Profile URL
                    </label>
                    <input
                      type="url"
                      value={editForm.linkedinUrl}
                      onChange={(e) => setEditForm({ ...editForm, linkedinUrl: e.target.value })}
                      placeholder="https://linkedin.com/in/username"
                      className="hive-input"
                      style={{ width: '100%', borderRadius: '10px' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                      Portfolio Website URL
                    </label>
                    <input
                      type="url"
                      value={editForm.portfolioUrl}
                      onChange={(e) => setEditForm({ ...editForm, portfolioUrl: e.target.value })}
                      placeholder="https://yourportfolio.com"
                      className="hive-input"
                      style={{ width: '100%', borderRadius: '10px' }}
                    />
                  </div>
                </div>
              )}

              {/* SECTION: CERTIFICATIONS */}
              {editSectionTab === 'certifications' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {editForm.certifications.map((c, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'var(--bg-surface-secondary)', borderRadius: '8px' }}>
                        <div>
                          <span style={{ fontSize: '0.84rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>{c.name}</span>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{c.issuingOrganization}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveCertification(idx)}
                          style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div style={{ borderTop: '1px solid var(--border-subtle-gray)', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-primary)' }}>Add New Certification</span>
                    <input
                      type="text"
                      value={certName}
                      onChange={(e) => setCertName(e.target.value)}
                      placeholder="Certification Name (e.g. AWS Certified Developer)"
                      className="hive-input"
                      style={{ width: '100%', borderRadius: '8px', fontSize: '0.82rem' }}
                    />
                    <input
                      type="text"
                      value={certOrg}
                      onChange={(e) => setCertOrg(e.target.value)}
                      placeholder="Issuing Organization (e.g. Amazon Web Services)"
                      className="hive-input"
                      style={{ width: '100%', borderRadius: '8px', fontSize: '0.82rem' }}
                    />
                    <button
                      type="button"
                      onClick={handleAddCertification}
                      className="btn-secondary"
                      style={{ padding: '6px 12px', borderRadius: '8px', fontSize: '0.8rem', alignSelf: 'flex-start' }}
                    >
                      + Add Certification
                    </button>
                  </div>
                </div>
              )}

              {/* Form Actions Footer */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px', borderTop: '1px solid var(--border-subtle-gray)', paddingTop: '14px' }}>
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="btn-secondary"
                  style={{ padding: '8px 16px', borderRadius: '10px', fontSize: '0.84rem' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="btn-primary"
                  style={{ padding: '8px 18px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: '700' }}
                >
                  {savingEdit ? 'Saving...' : 'Save Section'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProfilePage;
