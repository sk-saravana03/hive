import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../context/NotificationContext';
import API from '../services/api';
import {
  Bell,
  Briefcase,
  Building,
  MessageSquare,
  CheckCheck,
  GraduationCap,
  Users,
  Heart,
  MessageCircle,
  AlertTriangle,
  Trash2,
  Check,
  AtSign
} from 'lucide-react';

const NotificationsPage = () => {
  const navigate = useNavigate();
  const {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    fetchNotifications
  } = useNotifications();

  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'high' | 'connections' | 'social'

  useEffect(() => {
    fetchNotifications(activeTab);
  }, [activeTab, fetchNotifications]);

  const handleNotificationClick = (n) => {
    if (!n.isRead) {
      markAsRead(n._id);
    }
    if (n.link) {
      navigate(n.link);
    }
  };

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'OPPORTUNITY':
      case 'placement':
        return <Briefcase size={16} color="var(--text-primary)" />;
      case 'MENTORSHIP_REQUEST':
      case 'MENTORSHIP_ACCEPTED':
      case 'MENTORSHIP_REJECTED':
      case 'mentorship':
        return <GraduationCap size={16} color="var(--text-primary)" />;
      case 'COMMUNITY_INVITE':
      case 'COMMUNITY_JOIN_ACCEPTED':
      case 'COMMUNITY_JOIN_REJECTED':
      case 'COMMUNITY_ANNOUNCEMENT':
      case 'department':
        return <Building size={16} color="var(--text-primary)" />;
      case 'FOLLOW':
      case 'connection':
        return <Users size={16} color="var(--text-primary)" />;
      case 'MESSAGE':
      case 'message':
        return <MessageSquare size={16} color="var(--text-primary)" />;
      case 'MENTION':
      case 'mention':
        return <AtSign size={16} color="var(--text-primary)" />;
      case 'POST_LIKE':
      case 'like':
        return <Heart size={16} color="var(--text-primary)" />;
      case 'POST_COMMENT':
      case 'COMMENT_REPLY':
      case 'comment':
        return <MessageCircle size={16} color="var(--text-primary)" />;
      default:
        return <Bell size={16} color="var(--text-primary)" />;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* HEADER BAR */}
      <div className="hive-card" style={{ padding: '24px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <Bell size={20} color="var(--text-primary)" />
            <h1 className="heading-font" style={{ fontSize: '1.4rem', fontWeight: '800', color: 'var(--text-primary)' }}>
              Notifications
            </h1>
          </div>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Stay updated with post interactions, mentorship inquiries, and campus announcements.
          </p>
        </div>

        {unreadCount > 0 && (
          <button onClick={markAllAsRead} className="btn-secondary" style={{ gap: '6px' }}>
            <CheckCheck size={16} />
            <span>Mark All as Read</span>
          </button>
        )}
      </div>

      {/* TABS */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border-subtle)' }}>
        {[
          { id: 'all', label: 'All Alerts' },
          { id: 'high', label: 'Priority' },
          { id: 'connections', label: 'Mentorship & Connections' },
          { id: 'social', label: 'Post Activity' }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: '8px 16px',
              borderRadius: '6px 6px 0 0',
              border: 'none',
              background: activeTab === tab.id ? 'var(--bg-surface-hover)' : 'transparent',
              borderBottom: activeTab === tab.id ? '2px solid var(--text-primary)' : '2px solid transparent',
              color: activeTab === tab.id ? 'var(--text-primary)' : 'var(--text-muted)',
              fontWeight: activeTab === tab.id ? '600' : '500',
              fontSize: '0.85rem',
              cursor: 'pointer'
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* NOTIFICATIONS LIST */}
      {notifications.length === 0 ? (
        <div className="hive-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
          No notifications found in this view.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {notifications.map((n) => (
            <div
              key={n._id}
              onClick={() => handleNotificationClick(n)}
              className="hive-card-interactive"
              style={{
                padding: '14px 16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                background: n.isRead ? 'var(--bg-surface)' : 'var(--bg-surface-hover)',
                borderLeft: !n.isRead ? '3px solid var(--text-primary)' : '1px solid var(--border-subtle)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', flex: 1 }}>
                <div style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '6px',
                  background: 'var(--bg-canvas)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1px solid var(--border-medium)',
                  flexShrink: 0
                }}>
                  {getNotificationIcon(n.type)}
                </div>

                <div>
                  <h4 style={{ fontSize: '0.88rem', fontWeight: n.isRead ? '600' : '700', color: 'var(--text-primary)', marginBottom: '2px' }}>
                    {n.title}
                  </h4>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
                    {n.content || n.body || n.message}
                  </p>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginTop: '4px' }}>
                    {n.createdAt ? new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  onClick={(e) => { e.stopPropagation(); deleteNotification(n._id); }}
                  className="btn-ghost"
                  style={{ padding: '4px', color: 'var(--text-muted)' }}
                  title="Dismiss"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

    </div>
  );
};

export default NotificationsPage;
