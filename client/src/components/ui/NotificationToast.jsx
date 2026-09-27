import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, X, Heart, MessageCircle, AtSign, Users, Briefcase, GraduationCap } from 'lucide-react';

const NotificationToast = ({ toast, onClose, onNavigate }) => {
  const navigate = useNavigate();

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      onClose();
    }, 5000);
    return () => clearTimeout(timer);
  }, [toast, onClose]);

  if (!toast) return null;

  const handleClick = () => {
    onClose();
    if (toast.link) {
      navigate(toast.link);
    }
    if (onNavigate) onNavigate(toast);
  };

  const getIcon = (type) => {
    switch (type) {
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
      case 'FOLLOW':
      case 'connection':
        return <Users size={16} color="#10b981" />;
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

  return (
    <div
      onClick={handleClick}
      style={{
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        width: '320px',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-medium)',
        borderRadius: '12px',
        padding: '12px 14px',
        boxShadow: 'var(--shadow-md)',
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
          src={toast.senderAvatar || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(toast.senderName || 'user')}`}
          alt={toast.senderName || 'User'}
          style={{ width: '38px', height: '38px', borderRadius: '50%', objectFit: 'cover' }}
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
          <span style={{ fontSize: '0.8rem', fontWeight: '800', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {toast.title || 'New Notification'}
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
        <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: 0, lineHeight: '1.35', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
          {toast.content || toast.message || toast.body || 'You have a new update.'}
        </p>
        <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'block', marginTop: '4px' }}>
          Just now
        </span>
      </div>
    </div>
  );
};

export default NotificationToast;

