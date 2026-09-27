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
    acceptConnection,
    rejectConnection,
    fetchNotifications
  } = useNotifications();

  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'high' | 'connections' | 'social'
  const [actionLoading, setActionLoading] = useState({});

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

  const handleAcceptRequest = async (e, n) => {
    e.stopPropagation();
    const targetId = n.entityId || n.sender?._id || n.sender;
    setActionLoading((prev) => ({ ...prev, [n._id]: true }));
    try {
      await acceptConnection(n._id, targetId);
    } finally {
      setActionLoading((prev) => ({ ...prev, [n._id]: false }));
    }
  };

  const handleRejectRequest = async (e, n) => {
    e.stopPropagation();
    const targetId = n.entityId || n.sender?._id || n.sender;
    setActionLoading((prev) => ({ ...prev, [n._id]: true }));
    try {
      await rejectConnection(n._id, targetId);
    } finally {
      setActionLoading((prev) => ({ ...prev, [n._id]: false }));
    }
  };

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'CONNECTION_REQUEST':
      case 'connection_request':
      case 'CONNECTION_ACCEPTED':
      case 'FOLLOW':
      case 'connection':
        return <Users size={16} color="var(--text-primary)" />;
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
            Stay updated with post interactions, connection requests, and campus announcements.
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
          {notifications.map((n) => {
            const isConnectionReq = n.type === 'CONNECTION_REQUEST' || (n.entityType === 'connection' && n.status !== 'accepted' && n.status !== 'rejected');
            const senderId = n.sender?._id || n.sender;
            const senderName = n.sender?.fullName || n.senderName || 'Campus Member';
            const senderAvatar = n.sender?.avatarUrl || n.senderAvatar;
            const senderDept = n.sender?.department || n.senderDepartment;
            const senderRole = n.sender?.role || n.senderRole;
            const isPending = !n.status || n.status === 'pending';
            const isAccepted = n.status === 'accepted';
            const isRejected = n.status === 'rejected';

            let displayTitle = n.title;
            let displayContent = n.content || n.body || n.message;

            if (n.type === 'CONNECTION_REQUEST' || n.entityType === 'connection') {
              if (isAccepted) {
                displayTitle = '🤝 Connection Accepted';
                displayContent = `You are now connected with ${senderName}.`;
              } else if (isRejected) {
                displayTitle = 'Connection Request Declined';
                displayContent = 'Connection request declined.';
              } else {
                displayTitle = '🤝 Connection Request';
                displayContent = `${senderName} wants to connect with you.`;
              }
            }

            return (
              <div
                key={n._id}
                onClick={() => handleNotificationClick(n)}
                className="hive-card-interactive"
                style={{
                  padding: '14px 16px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: '12px',
                  background: n.isRead ? 'var(--bg-surface)' : 'var(--bg-surface-hover)',
                  borderLeft: !n.isRead ? '3px solid var(--text-primary)' : '1px solid var(--border-subtle)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', flex: 1, minWidth: 0 }}>
                  {/* Sender Avatar or Icon */}
                  {senderAvatar ? (
                    <img
                      src={senderAvatar}
                      alt={senderName}
                      onClick={(e) => {
                        if (senderId) {
                          e.stopPropagation();
                          navigate(`/profile/${senderId}`);
                        }
                      }}
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: '50%',
                        objectFit: 'cover',
                        flexShrink: 0,
                        border: '1px solid var(--border-medium)',
                        cursor: senderId ? 'pointer' : 'default'
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '8px',
                        background: 'var(--bg-canvas)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        border: '1px solid var(--border-medium)',
                        flexShrink: 0
                      }}
                    >
                      {getNotificationIcon(n.type)}
                    </div>
                  )}

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '2px' }}>
                      <h4 style={{ fontSize: '0.88rem', fontWeight: n.isRead ? '600' : '700', color: 'var(--text-primary)', margin: 0 }}>
                        {displayTitle}
                      </h4>
                      {senderDept && (
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          • {senderDept}
                        </span>
                      )}
                      {senderRole && (
                        <span style={{ fontSize: '0.68rem', textTransform: 'capitalize', padding: '1px 6px', borderRadius: '4px', background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                          {senderRole}
                        </span>
                      )}
                    </div>

                    <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: '1.4', margin: '2px 0 4px 0' }}>
                      {displayContent}
                    </p>

                    {/* Interactive Accept / Reject Actions directly from Notification */}
                    {isConnectionReq && isPending && (
                      <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                        <button
                          onClick={(e) => handleAcceptRequest(e, n)}
                          disabled={actionLoading[n._id]}
                          className="btn-primary"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '6px 14px',
                            borderRadius: '8px',
                            fontSize: '0.82rem',
                            fontWeight: '700',
                            cursor: 'pointer'
                          }}
                        >
                          <span>🤜🤛 Accept</span>
                        </button>
                        <button
                          onClick={(e) => handleRejectRequest(e, n)}
                          disabled={actionLoading[n._id]}
                          className="btn-secondary"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '6px 14px',
                            borderRadius: '8px',
                            fontSize: '0.82rem',
                            fontWeight: '700',
                            color: '#ef4444',
                            cursor: 'pointer'
                          }}
                        >
                          <span>🫷 Reject</span>
                        </button>
                      </div>
                    )}

                    {/* Accepted Status Badge */}
                    {isConnectionReq && isAccepted && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          marginTop: '6px',
                          fontSize: '0.75rem',
                          color: '#10b981',
                          fontWeight: '700',
                          background: 'rgba(16, 185, 129, 0.12)',
                          padding: '3px 8px',
                          borderRadius: '6px'
                        }}
                      >
                        <Check size={12} /> Connected
                      </span>
                    )}

                    {/* Rejected Status Badge */}
                    {isConnectionReq && isRejected && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          marginTop: '6px',
                          fontSize: '0.75rem',
                          color: 'var(--text-muted)',
                          fontWeight: '600',
                          background: 'var(--bg-canvas)',
                          padding: '3px 8px',
                          borderRadius: '6px'
                        }}
                      >
                        Declined
                      </span>
                    )}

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
            );
          })}
        </div>
      )}

    </div>
  );
};

export default NotificationsPage;
