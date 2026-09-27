import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  Lock,
  Phone,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Save,
  KeyRound,
  Mail,
  PowerOff,
  Bell,
  Laptop,
  LogOut,
  Sliders,
  UserX,
  ShieldAlert,
  User,
  Check,
  Trash2,
  RefreshCw
} from 'lucide-react';

const urlBase64ToUint8Array = (base64String) => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

const SettingsPage = ({ propUser }) => {
  const { user: authUser, updateUser, logout } = useAuth();
  const user = propUser || authUser;

  const [activeTab, setActiveTab] = useState('account'); // 'account' | 'privacy' | 'notifications' | 'security' | 'blocked'

  // Account State
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [titleOrDesignation, setTitleOrDesignation] = useState(user?.titleOrDesignation || '');
  const [phoneNumber, setPhoneNumber] = useState(user?.phoneNumber || '');
  const [deactivatePassword, setDeactivatePassword] = useState('');
  const [showDeactivateModal, setShowDeactivateModal] = useState(false);

  // Security State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Privacy State
  const [profileVisibility, setProfileVisibility] = useState(user?.privacySettings?.profileVisibility || user?.profileVisibility || 'college_only');
  const [messagePermissions, setMessagePermissions] = useState(user?.privacySettings?.messagePermissions || 'everyone');
  const [connectionPermissions, setConnectionPermissions] = useState(user?.privacySettings?.connectionPermissions || 'everyone');
  const [searchVisibility, setSearchVisibility] = useState(user?.privacySettings?.searchVisibility !== undefined ? user?.privacySettings?.searchVisibility : true);

  // Push Notification State
  const [pushPermissionStatus, setPushPermissionStatus] = useState('default');
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);

  const notifSettings = user?.notificationSettings || {};
  const [messageNotifications, setMessageNotifications] = useState(notifSettings.messageNotifications !== undefined ? notifSettings.messageNotifications : true);
  const [communityNotifications, setCommunityNotifications] = useState(notifSettings.communityNotifications !== undefined ? notifSettings.communityNotifications : true);
  const [socialNotifications, setSocialNotifications] = useState(notifSettings.socialNotifications !== undefined ? notifSettings.socialNotifications : true);
  const [alumniMuteGeneralChats, setAlumniMuteGeneralChats] = useState(user?.alumniMuteGeneralChats !== undefined ? user?.alumniMuteGeneralChats : true);

  const [prefLikes, setPrefLikes] = useState(notifSettings.likes !== false);
  const [prefComments, setPrefComments] = useState(notifSettings.comments !== false);
  const [prefMentions, setPrefMentions] = useState(notifSettings.mentions !== false);
  const [prefConnections, setPrefConnections] = useState(notifSettings.connections !== false);
  const [prefMessages, setPrefMessages] = useState(notifSettings.messages !== false);
  const [prefGroups, setPrefGroups] = useState(notifSettings.groups !== false);
  const [prefDiscussions, setPrefDiscussions] = useState(notifSettings.discussions !== false);
  const [prefCalls, setPrefCalls] = useState(notifSettings.calls !== false);
  const [prefEvents, setPrefEvents] = useState(notifSettings.events !== false);

  // Security & Sessions State
  const [activeSessions, setActiveSessions] = useState([]);

  // Blocked Users State
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [loadingBlocked, setLoadingBlocked] = useState(false);

  // Status & Feedback
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const showFeedback = (msg, isErr = false) => {
    if (isErr) {
      setErrorMessage(msg);
      setMessage('');
    } else {
      setMessage(msg);
      setErrorMessage('');
    }
    setTimeout(() => {
      setMessage('');
      setErrorMessage('');
    }, 4000);
  };

  // Fetch active sessions
  useEffect(() => {
    const fetchSessions = async () => {
      try {
        const res = await API.get('/users/settings/sessions');
        if (res.data.success) {
          setActiveSessions(res.data.sessions);
        }
      } catch (err) {
        console.error('Error fetching active sessions:', err);
      }
    };
    if (activeTab === 'security') {
      fetchSessions();
    }
  }, [activeTab]);

  // Fetch blocked users
  useEffect(() => {
    const fetchBlocked = async () => {
      try {
        setLoadingBlocked(true);
        const res = await API.get('/users/settings/blocked');
        if (res.data.success) {
          setBlockedUsers(res.data.blockedUsers || []);
        }
      } catch (err) {
        console.error('Error fetching blocked users:', err);
      } finally {
        setLoadingBlocked(false);
      }
    };
    if (activeTab === 'blocked') {
      fetchBlocked();
    }
  }, [activeTab]);

  // Save Account Profile Changes
  const handleSaveAccountProfile = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      const res = await API.put('/users/profile', {
        fullName,
        bio,
        titleOrDesignation,
        phoneNumber
      });
      if (res.data.success) {
        if (updateUser) updateUser(res.data.user);
        showFeedback('Account details updated successfully.');
      }
    } catch (err) {
      showFeedback(err.response?.data?.message || 'Error updating account details.', true);
    } finally {
      setLoading(false);
    }
  };

  // Save Privacy Settings
  const handleSavePrivacy = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      const res = await API.put('/users/settings/privacy', {
        profileVisibility,
        messagePermissions,
        whoCanMessage: messagePermissions,
        connectionPermissions,
        searchVisibility
      });

      if (res.data.success) {
        if (updateUser) updateUser(res.data.user);
        showFeedback('Privacy settings updated successfully.');
      }
    } catch (err) {
      showFeedback(err.response?.data?.message || 'Error updating privacy settings.', true);
    } finally {
      setLoading(false);
    }
  };

  // Check push notification permission
  useEffect(() => {
    if ('Notification' in window) {
      setPushPermissionStatus(Notification.permission);
    }
    if ('serviceWorker' in navigator && 'PushManager' in window) {
      navigator.serviceWorker.getRegistration('/sw.js').then((reg) => {
        if (reg) {
          reg.pushManager.getSubscription().then((sub) => {
            if (sub) setPushSubscribed(true);
          });
        }
      });
    }
  }, []);

  const handleEnablePushNotifications = async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      showFeedback('Native push notifications are not supported by your browser.', true);
      return;
    }
    try {
      setPushLoading(true);
      const permission = await Notification.requestPermission();
      setPushPermissionStatus(permission);

      if (permission === 'granted') {
        const reg = await navigator.serviceWorker.register('/sw.js');
        await navigator.serviceWorker.ready;

        const resKey = await API.get('/notifications/vapid-key');
        if (!resKey.data.success || !resKey.data.publicKey) {
          showFeedback('Failed to retrieve VAPID key from server.', true);
          return;
        }

        const applicationServerKey = urlBase64ToUint8Array(resKey.data.publicKey);
        let subscription = await reg.pushManager.getSubscription();
        if (!subscription) {
          subscription = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey
          });
        }

        await API.post('/notifications/subscribe', {
          subscription: subscription.toJSON()
        });

        setPushSubscribed(true);
        showFeedback('Native browser notifications enabled successfully!');
      } else if (permission === 'denied') {
        showFeedback('Notifications are blocked in your browser site settings.', true);
      }
    } catch (err) {
      showFeedback(err.response?.data?.message || err.message || 'Failed to enable browser notifications.', true);
    } finally {
      setPushLoading(false);
    }
  };

  // Save Notification Settings
  const handleSaveNotifications = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      const res = await API.put('/users/settings/notifications', {
        messageNotifications,
        communityNotifications,
        socialNotifications,
        likes: prefLikes,
        comments: prefComments,
        mentions: prefMentions,
        connections: prefConnections,
        messages: prefMessages,
        groups: prefGroups,
        discussions: prefDiscussions,
        calls: prefCalls,
        events: prefEvents,
        alumniMuteGeneralChats
      });

      if (res.data.success) {
        if (updateUser) updateUser(res.data.user);
        showFeedback('Notification preferences saved successfully.');
      }
    } catch (err) {
      showFeedback(err.response?.data?.message || 'Error updating notification settings.', true);
    } finally {
      setLoading(false);
    }
  };

  // Change Password
  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showFeedback('New password must be at least 6 characters.', true);
      return;
    }
    if (newPassword !== confirmNewPassword) {
      showFeedback('New passwords do not match.', true);
      return;
    }

    try {
      setLoading(true);
      const res = await API.put('/users/settings/password', {
        currentPassword,
        newPassword
      });

      if (res.data.success) {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
        showFeedback('Password changed successfully. Please sign in again if required.');
      }
    } catch (err) {
      showFeedback(err.response?.data?.message || 'Error changing password.', true);
    } finally {
      setLoading(false);
    }
  };

  // Terminate Specific Session
  const handleTerminateSession = async (sessionId) => {
    try {
      const res = await API.delete(`/users/settings/sessions/${sessionId}`);
      if (res.data.success) {
        setActiveSessions(prev => prev.filter(s => s.sessionId !== sessionId));
        showFeedback('Session terminated.');
      }
    } catch (err) {
      showFeedback('Error terminating session.', true);
    }
  };

  // Logout Other Sessions
  const handleLogoutOtherSessions = async () => {
    try {
      setLoading(true);
      const res = await API.post('/users/settings/sessions/logout-other');
      if (res.data.success) {
        setActiveSessions(prev => prev.filter(s => s.isCurrent));
        showFeedback('All other device sessions signed out.');
      }
    } catch (err) {
      showFeedback('Error logging out other sessions.', true);
    } finally {
      setLoading(false);
    }
  };

  // Logout All Sessions
  const handleLogoutAllSessions = async () => {
    try {
      setLoading(true);
      const res = await API.post('/users/settings/sessions/logout-all');
      if (res.data.success) {
        showFeedback('All sessions revoked. Redirecting to login...');
        setTimeout(() => {
          if (logout) logout();
        }, 1500);
      }
    } catch (err) {
      showFeedback('Error logging out all sessions.', true);
    } finally {
      setLoading(false);
    }
  };

  // Unblock User
  const handleUnblockUser = async (targetId) => {
    try {
      const res = await API.post(`/users/${targetId}/unblock`);
      if (res.data.success) {
        setBlockedUsers(prev => prev.filter(u => u._id !== targetId));
        showFeedback('User unblocked successfully.');
      }
    } catch (err) {
      showFeedback(err.response?.data?.message || 'Error unblocking user.', true);
    }
  };

  // Deactivate Account
  const handleDeactivateAccount = async () => {
    if (!deactivatePassword) {
      showFeedback('Please enter your password to confirm deactivation.', true);
      return;
    }
    try {
      setLoading(true);
      const res = await API.post('/users/settings/deactivate', {
        password: deactivatePassword
      });

      if (res.data.success) {
        showFeedback('Account deactivated. Logging out...');
        setShowDeactivateModal(false);
        setTimeout(() => {
          if (logout) logout();
        }, 1500);
      }
    } catch (err) {
      showFeedback(err.response?.data?.message || 'Incorrect password or error deactivating account.', true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* HEADER CARD */}
      <div className="hive-card" style={{ padding: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
          <Sliders size={20} color="var(--text-primary)" />
          <h1 className="heading-font" style={{ fontSize: '1.4rem', fontWeight: '800', color: 'var(--text-primary)' }}>
            Settings & Controls
          </h1>
        </div>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          Manage your account identity, security, server privacy policies, notification rules, and active sessions.
        </p>
      </div>

      {/* FEEDBACK BANNERS */}
      {message && (
        <div style={{
          background: 'rgba(34, 197, 94, 0.1)',
          border: '1px solid rgba(34, 197, 94, 0.3)',
          color: '#22c55e',
          padding: '10px 14px',
          borderRadius: '8px',
          fontSize: '0.85rem',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <CheckCircle2 size={16} />
          <span>{message}</span>
        </div>
      )}

      {errorMessage && (
        <div style={{
          background: 'rgba(239, 68, 68, 0.1)',
          border: '1px solid rgba(239, 68, 68, 0.3)',
          color: '#ef4444',
          padding: '10px 14px',
          borderRadius: '8px',
          fontSize: '0.85rem',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <AlertCircle size={16} />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* CATEGORY TABS */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border-subtle)', overflowX: 'auto' }}>
        {[
          { id: 'account', label: 'Account' },
          { id: 'privacy', label: 'Privacy & Visibility' },
          { id: 'security', label: 'Security & Sessions' },
          { id: 'notifications', label: 'Notifications' },
          { id: 'blocked', label: 'Blocked Users' }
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
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ACCOUNT TAB */}
      {activeTab === 'account' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <form onSubmit={handleSaveAccountProfile} className="hive-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h3 className="heading-font" style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '4px' }}>
              Account Identity
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', background: 'var(--bg-canvas)', padding: '14px', borderRadius: '8px' }}>
              <div><span style={{ color: 'var(--text-muted)', fontSize: '0.75rem', display: 'block' }}>Email (Verified)</span> <code style={{ color: 'var(--text-primary)', fontSize: '0.85rem' }}>{user?.email}</code></div>
              <div><span style={{ color: 'var(--text-muted)', fontSize: '0.75rem', display: 'block' }}>Role (Immutable)</span> <strong style={{ color: 'var(--text-primary)', fontSize: '0.85rem', textTransform: 'capitalize' }}>{user?.role}</strong></div>
              <div><span style={{ color: 'var(--text-muted)', fontSize: '0.75rem', display: 'block' }}>Department</span> <span style={{ color: 'var(--text-primary)', fontSize: '0.85rem' }}>{user?.department || 'PSGCAS'}</span></div>
              <div><span style={{ color: 'var(--text-muted)', fontSize: '0.75rem', display: 'block' }}>Account Category</span> <span style={{ color: 'var(--text-primary)', fontSize: '0.85rem', textTransform: 'capitalize' }}>{user?.accountCategory}</span></div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '8px' }}>
              <div>
                <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Full Display Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="hive-input"
                />
              </div>
              <div>
                <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Headline / Title</label>
                <input
                  type="text"
                  value={titleOrDesignation}
                  onChange={(e) => setTitleOrDesignation(e.target.value)}
                  className="hive-input"
                />
              </div>
            </div>

            <div>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Contact Phone Number</label>
              <input
                type="text"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="hive-input"
              />
            </div>

            <div>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Bio / About</label>
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="hive-input"
                rows={3}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '12px' }}>
              <button type="submit" disabled={loading} className="btn-primary">
                <Save size={15} />
                <span>{loading ? 'Saving...' : 'Save Account Changes'}</span>
              </button>
            </div>
          </form>

          {/* Account Deactivation Card */}
          <div className="hive-card" style={{ padding: '24px', border: '1px solid rgba(239, 68, 68, 0.3)' }}>
            <h3 className="heading-font" style={{ fontSize: '1rem', fontWeight: '700', color: '#ef4444', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <PowerOff size={18} />
              Account Deactivation & Data Controls
            </h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '14px' }}>
              Deactivating your account disables login, revokes all active sessions, hides your profile from search, and stops all push notifications while preserving past publication records.
            </p>
            <button
              onClick={() => setShowDeactivateModal(true)}
              className="btn-ghost"
              style={{ color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.4)', fontSize: '0.82rem' }}
            >
              Deactivate My Account
            </button>
          </div>
        </div>
      )}

      {/* PRIVACY TAB */}
      {activeTab === 'privacy' && (
        <form onSubmit={handleSavePrivacy} className="hive-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div>
            <h3 className="heading-font" style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '4px' }}>
              Profile Visibility
            </h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
              Control who can view your full academic profile, activities, and skills.
            </p>
            <select
              value={profileVisibility}
              onChange={(e) => setProfileVisibility(e.target.value)}
              className="hive-input"
            >
              <option value="public">Public (Everyone on web)</option>
              <option value="college_only">Verified College Members Only (@psgcas.ac.in)</option>
              <option value="connections_only">Direct Connections Only</option>
            </select>
          </div>

          <div>
            <h3 className="heading-font" style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '4px' }}>
              Who can message me?
            </h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
              Specify who is allowed to initiate direct 1-on-1 messages with you.
            </p>
            <select
              value={messagePermissions === 'only_connected' ? 'connections_only' : (messagePermissions === 'anyone' ? 'everyone' : messagePermissions)}
              onChange={(e) => setMessagePermissions(e.target.value)}
              className="hive-input"
            >
              <option value="everyone">Anyone</option>
              <option value="connections_only">Only connected people</option>
              <option value="department_only">My Department & Faculty Only</option>
              <option value="none">No Direct Messages</option>
            </select>
          </div>

          <div>
            <h3 className="heading-font" style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '4px' }}>
              Search Engine & Directory Visibility
            </h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
              Allow your profile to appear in campus search directory, autocomplete, and mention suggestions.
            </p>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={searchVisibility}
                onChange={(e) => setSearchVisibility(e.target.checked)}
              />
              Show my profile in campus search directory
            </label>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid var(--border-subtle)', paddingTop: '16px' }}>
            <button type="submit" disabled={loading} className="btn-primary">
              <Save size={15} />
              <span>{loading ? 'Saving...' : 'Save Privacy Settings'}</span>
            </button>
          </div>
        </form>
      )}

      {/* NOTIFICATIONS TAB */}
      {activeTab === 'notifications' && (
        <form onSubmit={handleSaveNotifications} className="hive-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          {/* NATIVE BROWSER PUSH NOTIFICATIONS */}
          <div style={{ padding: '16px', background: 'var(--bg-canvas)', borderRadius: '8px', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h4 className="heading-font" style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Bell size={18} />
                  Native OS / Browser Push Notifications
                </h4>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Receive real-time native browser popups even when Hive is in the background.
                </p>
              </div>
              <div>
                {pushPermissionStatus === 'granted' ? (
                  <span style={{ padding: '4px 10px', borderRadius: '12px', background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e', fontSize: '0.75rem', fontWeight: '700' }}>
                    Enabled
                  </span>
                ) : pushPermissionStatus === 'denied' ? (
                  <span style={{ padding: '4px 10px', borderRadius: '12px', background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', fontSize: '0.75rem', fontWeight: '700' }}>
                    Blocked in Browser
                  </span>
                ) : (
                  <span style={{ padding: '4px 10px', borderRadius: '12px', background: 'rgba(234, 179, 8, 0.15)', color: '#eab308', fontSize: '0.75rem', fontWeight: '700' }}>
                    Not Enabled
                  </span>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <button
                type="button"
                onClick={handleEnablePushNotifications}
                disabled={pushLoading}
                className="btn-primary"
                style={{ fontSize: '0.82rem', padding: '8px 16px' }}
              >
                <span>{pushLoading ? 'Enabling...' : (pushPermissionStatus === 'granted' ? 'Re-Sync Push Notifications' : 'Enable Browser Notifications')}</span>
              </button>
            </div>
          </div>

          {/* CATEGORY PREFERENCES */}
          <div>
            <h3 className="heading-font" style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '4px' }}>
              Notification Categories
            </h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
              Choose which social activities trigger in-app and push alerts.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                <input type="checkbox" checked={prefLikes} onChange={(e) => setPrefLikes(e.target.checked)} />
                Likes
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                <input type="checkbox" checked={prefComments} onChange={(e) => setPrefComments(e.target.checked)} />
                Comments
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                <input type="checkbox" checked={prefMentions} onChange={(e) => setPrefMentions(e.target.checked)} />
                Mentions (@name)
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                <input type="checkbox" checked={prefConnections} onChange={(e) => setPrefConnections(e.target.checked)} />
                Connections
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                <input type="checkbox" checked={prefMessages} onChange={(e) => setPrefMessages(e.target.checked)} />
                Direct Messages
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                <input type="checkbox" checked={prefGroups} onChange={(e) => setPrefGroups(e.target.checked)} />
                Groups & Communities
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                <input type="checkbox" checked={prefDiscussions} onChange={(e) => setPrefDiscussions(e.target.checked)} />
                Discussions
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                <input type="checkbox" checked={prefCalls} onChange={(e) => setPrefCalls(e.target.checked)} />
                Calls
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                <input type="checkbox" checked={prefEvents} onChange={(e) => setPrefEvents(e.target.checked)} />
                Events & Webinars
              </label>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid var(--border-subtle)', paddingTop: '16px' }}>
            <button type="submit" disabled={loading} className="btn-primary">
              <Save size={15} />
              <span>{loading ? 'Saving...' : 'Save Notification Preferences'}</span>
            </button>
          </div>
        </form>
      )}

      {/* SECURITY TAB */}
      {activeTab === 'security' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          {/* Change Password */}
          <form onSubmit={handleChangePassword} className="hive-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <h3 className="heading-font" style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '4px' }}>
              Change Account Password
            </h3>

            <div>
              <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Current Password</label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="hive-input"
                required
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>New Password</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="hive-input"
                  required
                />
              </div>
              <div>
                <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Confirm New Password</label>
                <input
                  type="password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="hive-input"
                  required
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
              <button type="submit" disabled={loading} className="btn-primary">
                <span>{loading ? 'Updating...' : 'Update Password'}</span>
              </button>
            </div>
          </form>

          {/* Active Sessions */}
          <div className="hive-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="heading-font" style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                Active Devices & Sessions
              </h3>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={handleLogoutOtherSessions}
                  disabled={loading}
                  className="btn-ghost"
                  style={{ fontSize: '0.75rem' }}
                >
                  Logout Other Devices
                </button>
                <button
                  type="button"
                  onClick={handleLogoutAllSessions}
                  disabled={loading}
                  className="btn-ghost"
                  style={{ fontSize: '0.75rem', color: '#ef4444' }}
                >
                  Logout All Devices
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {activeSessions.length === 0 ? (
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No active sessions recorded.</div>
              ) : (
                activeSessions.map((session, idx) => (
                  <div key={session.sessionId || idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', background: 'var(--bg-canvas)', borderRadius: '8px', fontSize: '0.82rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <Laptop size={18} color="var(--text-primary)" />
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <strong style={{ color: 'var(--text-primary)' }}>{session.device || 'Web Browser'}</strong>
                          {session.isCurrent && (
                            <span style={{ padding: '2px 6px', borderRadius: '4px', background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e', fontSize: '0.68rem', fontWeight: '700' }}>
                              Current Session
                            </span>
                          )}
                        </div>
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>
                          {session.browser || 'Browser'} · {session.ip || '127.0.0.1'}
                        </span>
                      </div>
                    </div>
                    {!session.isCurrent && (
                      <button onClick={() => handleTerminateSession(session.sessionId)} className="btn-ghost" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Sign Out
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

        </div>
      )}

      {/* BLOCKED USERS TAB */}
      {activeTab === 'blocked' && (
        <div className="hive-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h3 className="heading-font" style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '4px' }}>
            Blocked Users
          </h3>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
            Users on your blocklist cannot view your profile, message you, search for you, or interact with your posts.
          </p>

          {loadingBlocked ? (
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Loading blocked list...</div>
          ) : blockedUsers.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', background: 'var(--bg-canvas)', borderRadius: '8px' }}>
              <UserX size={28} color="var(--text-muted)" style={{ margin: '0 auto 8px auto' }} />
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>You haven't blocked any users.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {blockedUsers.map((bUser) => (
                <div key={bUser._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', background: 'var(--bg-canvas)', borderRadius: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <img
                      src={bUser.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${bUser._id}`}
                      alt={bUser.fullName}
                      style={{ width: '36px', height: '36px', borderRadius: '50%' }}
                    />
                    <div>
                      <strong style={{ color: 'var(--text-primary)', fontSize: '0.88rem', display: 'block' }}>{bUser.fullName}</strong>
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>{bUser.department || 'PSGCAS'} · {bUser.role}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => handleUnblockUser(bUser._id)}
                    className="btn-ghost"
                    style={{ fontSize: '0.78rem' }}
                  >
                    Unblock
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* DEACTIVATION MODAL */}
      {showDeactivateModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.6)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div className="hive-card" style={{ width: '400px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h3 className="heading-font" style={{ fontSize: '1.1rem', fontWeight: '700', color: '#ef4444', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldAlert size={20} />
              Confirm Account Deactivation
            </h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Please enter your password to confirm deactivation. This action will log you out of all devices immediately.
            </p>
            <div>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Password Confirmation</label>
              <input
                type="password"
                value={deactivatePassword}
                onChange={(e) => setDeactivatePassword(e.target.value)}
                className="hive-input"
                placeholder="Enter your current password"
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button onClick={() => setShowDeactivateModal(false)} className="btn-ghost" style={{ fontSize: '0.8rem' }}>
                Cancel
              </button>
              <button onClick={handleDeactivateAccount} disabled={loading} className="btn-primary" style={{ background: '#ef4444', borderColor: '#ef4444', fontSize: '0.8rem' }}>
                {loading ? 'Deactivating...' : 'Confirm Deactivation'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default SettingsPage;
