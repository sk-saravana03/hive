import React, { useState, useEffect } from 'react';
import API from '../../services/api';
import {
  X,
  Search,
  Send,
  Link2,
  Share2,
  Check,
  User,
  Users,
  Loader2
} from 'lucide-react';

const ShareModal = ({ post, currentUser, onClose, showToast, onShareSuccess }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [messageText, setMessageText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  const postUrl = `${window.location.origin}/posts/${post?._id}`;

  useEffect(() => {
    fetchUsers('');
  }, []);

  const fetchUsers = async (q) => {
    try {
      setLoadingUsers(true);
      const res = await API.get(`/search/mentions?q=${encodeURIComponent(q || '')}`);
      if (res.data?.success && Array.isArray(res.data.users)) {
        // Exclude current user from candidate recipients
        const filtered = res.data.users.filter((u) => u._id !== currentUser?._id);
        setUsers(filtered);
      }
    } catch (err) {
      console.warn('Failed to fetch recipients for share:', err);
    } finally {
      setLoadingUsers(false);
    }
  };

  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearchQuery(val);
    fetchUsers(val);
  };

  const toggleSelectUser = (userId) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(postUrl);
      setIsCopied(true);
      if (showToast) showToast('Post link copied to clipboard!');
      setTimeout(() => setIsCopied(false), 2500);

      // Track link copy as share event on backend
      try {
        await API.post(`/posts/${post._id}/share`, { shareType: 'link' });
        if (onShareSuccess) onShareSuccess();
      } catch (err) {
        console.warn('Share track error:', err);
      }
    } catch (err) {
      console.error('Clipboard copy error:', err);
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Post by ${post.author?.fullName || 'Hive Member'}`,
          text: post.content ? post.content.substring(0, 100) : 'Check out this post on Hive',
          url: postUrl
        });
        await API.post(`/posts/${post._id}/share`, { shareType: 'native' });
        if (onShareSuccess) onShareSuccess();
        if (showToast) showToast('Post shared successfully!');
        if (onClose) onClose();
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.warn('Native share failed, falling back to copy:', err);
          handleCopyLink();
        }
      }
    } else {
      handleCopyLink();
    }
  };

  const handleSendInApp = async () => {
    if (selectedUserIds.length === 0) {
      if (showToast) showToast('Select at least one recipient.');
      return;
    }

    try {
      setIsSending(true);
      const res = await API.post(`/posts/${post._id}/share`, {
        targetUserIds: selectedUserIds,
        message: messageText.trim()
      });

      if (res.data?.success) {
        if (showToast) showToast(`Post shared with ${selectedUserIds.length} recipient(s)!`);
        if (onShareSuccess) onShareSuccess();
        if (onClose) onClose();
      } else {
        if (showToast) showToast(res.data?.message || 'Failed to share post.');
      }
    } catch (err) {
      console.error('Error sharing post in-app:', err);
      if (showToast) showToast(err.response?.data?.message || 'Error sharing post.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(6px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      <div
        className="hive-card"
        style={{
          width: '100%',
          maxWidth: '460px',
          maxHeight: '88vh',
          backgroundColor: 'var(--bg-surface-elevated)',
          borderRadius: '16px',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: 'var(--shadow-xl)',
          overflow: 'hidden'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 20px',
            borderBottom: '1px solid var(--border-subtle-gray)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Share2 size={18} color="var(--accent-primary)" />
            <h3 style={{ fontSize: '0.96rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>
              Share Post
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '4px'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Quick External Actions Row: Copy Link & Native Share */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '12px 20px',
            background: 'var(--bg-surface-secondary)',
            borderBottom: '1px solid var(--border-subtle-gray)'
          }}
        >
          <button
            type="button"
            onClick={handleCopyLink}
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid var(--border-medium)',
              background: isCopied ? '#10b981' : 'var(--bg-surface)',
              color: isCopied ? '#ffffff' : 'var(--text-primary)',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.2s ease'
            }}
          >
            {isCopied ? <Check size={14} /> : <Link2 size={14} />}
            <span>{isCopied ? 'Link Copied!' : 'Copy Link'}</span>
          </button>

          {typeof navigator !== 'undefined' && navigator.share && (
            <button
              type="button"
              onClick={handleNativeShare}
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '8px 12px',
                borderRadius: '8px',
                border: '1px solid var(--border-medium)',
                background: 'var(--bg-surface)',
                color: 'var(--text-primary)',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              <Share2 size={14} />
              <span>Share via...</span>
            </button>
          )}
        </div>

        {/* Search Recipients */}
        <div style={{ padding: '12px 20px 8px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background: 'var(--bg-surface-secondary)',
              border: '1px solid var(--border-medium)',
              borderRadius: '10px',
              padding: '6px 12px'
            }}
          >
            <Search size={15} color="var(--text-muted)" />
            <input
              type="text"
              placeholder="Search people to send to..."
              value={searchQuery}
              onChange={handleSearchChange}
              style={{
                flex: 1,
                border: 'none',
                background: 'transparent',
                outline: 'none',
                fontSize: '0.84rem',
                color: 'var(--text-primary)'
              }}
            />
          </div>
        </div>

        {/* User Selection List */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 20px', minHeight: '180px', maxHeight: '280px' }}>
          {loadingUsers ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '24px', color: 'var(--text-muted)' }}>
              <Loader2 size={20} className="hive-spin" style={{ animation: 'spin 1s linear infinite' }} />
            </div>
          ) : users.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
              No campus members found.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', paddingBottom: '8px' }}>
              {users.map((u) => {
                const isSelected = selectedUserIds.includes(u._id);
                return (
                  <div
                    key={u._id}
                    onClick={() => toggleSelectUser(u._id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      background: isSelected ? 'rgba(37, 99, 235, 0.08)' : 'transparent',
                      transition: 'background 0.15s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <img
                        src={u.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(u.email || 'user')}`}
                        alt={u.fullName}
                        style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover' }}
                      />
                      <div>
                        <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-primary)', display: 'block' }}>
                          {u.fullName}
                        </span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          @{u.handle || 'user'} {u.department ? `· ${u.department}` : ''}
                        </span>
                      </div>
                    </div>

                    <div
                      style={{
                        width: '20px',
                        height: '20px',
                        borderRadius: '50%',
                        border: isSelected ? 'none' : '2px solid var(--border-medium)',
                        backgroundColor: isSelected ? 'var(--accent-primary)' : 'transparent',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#fff'
                      }}
                    >
                      {isSelected && <Check size={12} strokeWidth={3} />}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Message Input & Send Button Footer */}
        <div
          style={{
            padding: '12px 20px 16px',
            borderTop: '1px solid var(--border-subtle-gray)',
            background: 'var(--bg-surface-elevated)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}
        >
          <input
            type="text"
            placeholder="Write a message (optional)..."
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            className="hive-input"
            style={{ fontSize: '0.82rem', padding: '8px 12px' }}
          />

          <button
            type="button"
            onClick={handleSendInApp}
            disabled={selectedUserIds.length === 0 || isSending}
            className="btn-primary"
            style={{
              width: '100%',
              padding: '9px 16px',
              fontSize: '0.86rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            {isSending ? (
              <Loader2 size={16} className="hive-spin" style={{ animation: 'spin 1s linear infinite' }} />
            ) : (
              <Send size={15} />
            )}
            <span>
              {isSending
                ? 'Sending...'
                : selectedUserIds.length > 0
                ? `Send to ${selectedUserIds.length} ${selectedUserIds.length === 1 ? 'person' : 'people'}`
                : 'Select recipient to send'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ShareModal;

