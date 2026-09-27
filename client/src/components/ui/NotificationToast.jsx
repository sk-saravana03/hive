import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, X, Heart, MessageCircle, AtSign, Users, Briefcase, GraduationCap, Check } from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';

const NotificationToast = ({ toast, onClose, onNavigate }) => {
  const navigate = useNavigate();
  const { acceptConnection, rejectConnection } = useNotifications();
  const [actionStatus, setActionStatus] = useState(null); // 'accepted' | 'rejected' | null
  const [loading, setLoading] = useState(false);

  const isConnReq = toast && (toast.type === 'CONNECTION_REQUEST' || toast.entityType === 'connection');

  useEffect(() => {
    if (!toast) return;
    // For pending connection requests, give user 15 seconds; otherwise 5 seconds
    const timeoutDuration = isConnReq && !actionStatus ? 15000 : 5000;
    const timer = setTimeout(() => {
      onClose();
    }, timeoutDuration);
    return () => clearTimeout(timer);
  }, [toast, isConnReq, actionStatus, onClose]);

  if (!toast) return null;

  const senderId = toast.sender?._id || toast.sender;
  const senderName = toast.sender?.fullName || toast.senderName || 'Campus Member';
  const senderAvatar = toast.sender?.avatarUrl || toast.senderAvatar;

  const handleClick = () => {
    onClose();
    if (toast.link) {
      navigate(toast.link);
    } else if (senderId) {
      navigate(`/profile/${senderId}`);
    }
    if (onNavigate) onNavigate(toast);
  };

  const handleAccept = async (e) => {
    e.stopPropagation();
    setLoading(true);
    try {
      const targetId = toast.entityId || senderId;
      await acceptConnection(toast._id, targetId);
      setActionStatus('accepted');
      setTimeout(() => {
        onClose();
      }, 2500);
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async (e) => {
    e.stopPropagation();
    setLoading(true);
    try {
      const targetId = toast.entityId || senderId;
      await rejectConnection(toast._id, targetId);
      setActionStatus('rejected');
      setTimeout(() => {
        onClose();
      }, 2000);
    } finally {
      setLoading(false);
    }
  };

  const getIcon = (type) => {
    switch (type) {
      case 'CONNECTION_REQUEST':
      case 'connection_request':
      case 'CONNECTION_ACCEPTED':
      case 'FOLLOW':
      case 'connection':
        return <Users size={16} color="#10b981" />;
      case 'POST_LIKE':
      case 'like':
        return <Heart size={16} color="#ef4444" fill="#ef4444" />;
      case 'POST_COMMENT':
      case 'COMMENT_REPLY':
      case 'comment':
        return <MessageCircle size={16} color="#3b82f6" />;
      case 'MENTION':
      case 'mention':
        return <AtSign size={16} color="#8b5cf6" />;
      case 'MENTORSHIP_REQUEST':
      case 'MENTORSHIP_ACCEPTED':
      case 'MENTORSHIP_REJECTED':
      case 'mentorship':
        return <GraduationCap size={16} color="#f59e0b" />;
      case 'OPPORTUNITY':
      case 'placement':
        return <Briefcase size={16} color="#ec4899" />;
      default:
        return <Bell size={16} color="var(--accent-primary)" />;
    }
  };

  let title = toast.title || 'New Notification';
  let body = toast.content || toast.message || toast.body || 'You have a new update.';

  if (isConnReq) {
    if (actionStatus === 'accepted' || toast.status === 'accepted') {
      title = '🤝 Connection Accepted';
      body = `You are now connected with ${senderName}.`;
    } else if (actionStatus === 'rejected' || toast.status === 'rejected') {
      title = 'Connection Request Declined';
      body = 'Connection request declined.';
    } else {
      title = '🤝 Connection Request';
      body = `${senderName} wants to connect with you.`;
    }
  }

  return (
    <div
      onClick={handleClick}
      style={{
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        width: '340px',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-medium)',
        borderRadius: '12px',
        padding: '14px',
        boxShadow: 'var(--shadow-md, 0 8px 24px rgba(0,0,0,0.15))',
        zIndex: 9999,
        cursor: 'pointer',
        display: 'flex',
        gap: '12px',
        alignItems: 'flex-start',
        animation: 'slideUp 0.25s ease-out'
      }}
    >
      <style>{`
        @keyframes slideUp {
          from { transform: translateY(20px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
      `}</style>

      {/* Avatar or Type Icon */}
      <div style={{ position: 'relative', flexShrink: 0 }}>
        <img
          src={senderAvatar || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(senderName)}`}
          alt={senderName}
          onClick={(e) => {
            if (senderId) {
              e.stopPropagation();
              onClose();
              navigate(`/profile/${senderId}`);
            }
          }}
          style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', cursor: senderId ? 'pointer' : 'default' }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: '-2px',
            right: '-2px',
            background: 'var(--bg-surface)',
            borderRadius: '50%',
            padding: '2px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '1px solid var(--border-subtle-gray)'
          }}
        >
          {getIcon(toast.type)}
        </div>
      </div>

      {/* Content */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
          <span style={{ fontSize: '0.84rem', fontWeight: '800', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {title}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}
          >
            <X size={14} />
          </button>
        </div>
        <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: 0, lineHeight: '1.35' }}>
          {body}
        </p>

        {/* Action buttons directly on toast for pending connection requests */}
        {isConnReq && !actionStatus && (!toast.status || toast.status === 'pending') && (
          <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
            <button
              onClick={handleAccept}
              disabled={loading}
              className="btn-primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '5px 12px',
                borderRadius: '8px',
                fontSize: '0.78rem',
                fontWeight: '700',
                cursor: 'pointer'
              }}
            >
              <span>🤜🤛 Accept</span>
            </button>
            <button
              onClick={handleReject}
              disabled={loading}
              className="btn-secondary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '5px 12px',
                borderRadius: '8px',
                fontSize: '0.78rem',
                fontWeight: '700',
                color: '#ef4444',
                cursor: 'pointer'
              }}
            >
              <span>🫷 Reject</span>
            </button>
          </div>
        )}

        {actionStatus === 'accepted' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '6px', color: '#10b981', fontSize: '0.75rem', fontWeight: '700' }}>
            <Check size={12} /> Connected!
          </div>
        )}

        <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'block', marginTop: '4px' }}>
          Just now
        </span>
      </div>
    </div>
  );
};

export default NotificationToast;

