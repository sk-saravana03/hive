import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import API from '../services/api';
import ThemeToggle from './ui/ThemeToggle';
import {
  Hexagon,
  Search,
  Bell,
  User as UserIcon,
  Users,
  Settings,
  LogOut,
  ChevronDown,
  ArrowRight,
  Sparkles,
  ShieldAlert,
  Activity
} from 'lucide-react';

const TopBar = () => {
  const { user, logout, isAuthenticated } = useAuth();
  const { unreadCount, notifications } = useNotifications();
  const navigate = useNavigate();
  const location = useLocation();

  const isHomePage = location.pathname === '/' || location.pathname === '/home';

  const [searchQuery, setSearchQuery] = useState('');
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  const notifRef = useRef(null);
  const userMenuRef = useRef(null);

  const quickNotifs = (notifications || []).slice(0, 3);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setIsNotifOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/explore?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  if (!isAuthenticated || !user) return null;

  const firstName = user.fullName?.split(' ')[0] || 'User';

  return (
    <header
      className="hive-topbar"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        height: '60px',
        background: 'var(--bg-surface)',
        borderBottom: '1px solid var(--border-subtle-gray)',
        zIndex: 900,
        display: 'flex',
        alignItems: 'center'
      }}
    >
      <style>{`
        @media (min-width: 900px) {
          header.hive-topbar {
            left: 72px !important;
            width: calc(100vw - 72px) !important;
          }
          .hive-topbar-inner {
            max-width: 1360px !important;
            margin: 0 auto !important;
            padding: 0 32px !important;
          }
        }
        @media (max-width: 899px) {
          header.hive-topbar {
            padding-left: 16px !important;
            left: 0 !important;
            width: 100vw !important;
          }
          .hive-topbar-inner {
            padding: 0 16px !important;
          }
          .hive-topbar-mobile-logo {
            display: flex !important;
          }
        }
      `}</style>

      <div
        className="hive-topbar-inner"
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px'
        }}
      >
        {/* LEFT / SEARCH BAR CONTAINER */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: 1, maxWidth: '640px' }}>
          {/* Mobile Logo */}
          <div
            onClick={() => navigate('/')}
            className="hive-topbar-mobile-logo"
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '6px',
              background: 'var(--bg-surface-secondary)',
              display: 'none',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1px solid var(--border-medium)',
              cursor: 'pointer'
            }}
          >
            <Hexagon size={16} color="var(--text-primary)" strokeWidth={2.4} />
          </div>

          {/* Global Search Bar (Hidden on Home Feed) */}
          {isHomePage ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="heading-font" style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
                Home
              </span>
            </div>
          ) : (
            <form onSubmit={handleSearchSubmit} style={{ width: '100%', position: 'relative' }}>
            <Search
              size={16}
              color="var(--text-muted)"
              style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search people, posts, communities, discussions..."
              className="hive-input"
              style={{
                width: '100%',
                paddingLeft: '38px',
                paddingRight: searchQuery ? '40px' : '64px',
                height: '38px',
                fontSize: '0.82rem',
                borderRadius: '20px',
                background: 'var(--bg-surface-secondary)',
                border: '1px solid var(--border-subtle-gray)'
              }}
            />

            {!searchQuery && (
              <span
                style={{
                  position: 'absolute',
                  right: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  fontSize: '0.68rem',
                  color: 'var(--text-muted)',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle-gray)',
                  borderRadius: '4px',
                  padding: '2px 6px',
                  fontWeight: '600',
                  pointerEvents: 'none'
                }}
              >
                Ctrl K
              </span>
            )}

            {searchQuery && (
              <button
                type="submit"
                style={{
                  position: 'absolute',
                  right: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  padding: '4px'
                }}
              >
                <ArrowRight size={15} />
              </button>
            )}
          </form>
          )}
        </div>

        {/* RIGHT ACTIONS: THEME TOGGLE, NOTIFICATIONS, USER DROPDOWN */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <ThemeToggle />

          {/* NOTIFICATIONS */}
          <div ref={notifRef} style={{ position: 'relative' }}>
            <button
              onClick={() => setIsNotifOpen(!isNotifOpen)}
              style={{
                position: 'relative',
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                background: isNotifOpen ? 'var(--bg-surface-hover)' : 'transparent',
                border: 'none',
                color: 'var(--text-primary)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.15s ease'
              }}
              title="Notifications"
            >
              <Bell size={18} color="var(--text-primary)" />
              {unreadCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: '2px',
                    right: '2px',
                    background: '#ef4444',
                    color: '#ffffff',
                    fontSize: '0.6rem',
                    fontWeight: '700',
                    minWidth: '15px',
                    height: '15px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '0 3px',
                    border: '2px solid var(--bg-surface)'
                  }}
                >
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {isNotifOpen && (
              <div
                style={{
                  position: 'absolute',
                  top: '46px',
                  right: 0,
                  width: '290px',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-medium)',
                  borderRadius: '12px',
                  padding: '12px',
                  boxShadow: 'var(--shadow-md)',
                  zIndex: 1100
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingBottom: '8px',
                    borderBottom: '1px solid var(--border-subtle-gray)',
                    marginBottom: '8px'
                  }}
                >
                  <span style={{ fontSize: '0.85rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                    Notifications
                  </span>
                  <span className="badge-royal" style={{ fontSize: '0.65rem' }}>
                    {unreadCount} Unread
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '8px' }}>
                  {quickNotifs.length > 0 ? (
                    quickNotifs.map((n, idx) => (
                      <div
                        key={n._id || idx}
                        onClick={() => { setIsNotifOpen(false); navigate('/notifications'); }}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '2px',
                          padding: '8px',
                          borderRadius: '6px',
                          background: 'var(--bg-surface-secondary)',
                          cursor: 'pointer'
                        }}
                      >
                        <span style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                          {n.title}
                        </span>
                        <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                          {n.createdAt ? new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recent'}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center', padding: '12px 0' }}>
                      No unread notifications
                    </div>
                  )}
                </div>

                <button
                  onClick={() => { setIsNotifOpen(false); navigate('/notifications'); }}
                  style={{
                    width: '100%',
                    background: 'none',
                    border: 'none',
                    color: 'var(--accent-primary)',
                    fontSize: '0.78rem',
                    fontWeight: '600',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    paddingTop: '8px',
                    borderTop: '1px solid var(--border-subtle-gray)'
                  }}
                >
                  <span>View All Notifications</span>
                  <ArrowRight size={13} />
                </button>
              </div>
            )}
          </div>

          {/* LOGGED IN USER AVATAR & DROPDOWN */}
          <div ref={userMenuRef} style={{ position: 'relative' }}>
            <button
              onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                padding: '2px 4px'
              }}
            >
              <img
                src={user.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(user.email)}`}
                alt={user.fullName}
                style={{ width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover' }}
              />
              <span style={{ fontSize: '0.85rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                {firstName}
              </span>
              <ChevronDown size={14} color="var(--text-muted)" />
            </button>

            {isUserMenuOpen && (
              <div
                style={{
                  position: 'absolute',
                  top: '46px',
                  right: 0,
                  width: '200px',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-medium)',
                  borderRadius: '12px',
                  padding: '6px',
                  boxShadow: 'var(--shadow-md)',
                  zIndex: 1100
                }}
              >
                <div
                  onClick={() => { setIsUserMenuOpen(false); navigate('/profile'); }}
                  style={{
                    padding: '8px',
                    borderRadius: '8px',
                    background: 'var(--bg-surface-secondary)',
                    cursor: 'pointer',
                    marginBottom: '6px'
                  }}
                >
                  <span style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>
                    {user.fullName}
                  </span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block' }}>
                    {user.titleOrDesignation || user.role || 'Member'}
                  </span>
                </div>

                <button
                  onClick={() => { setIsUserMenuOpen(false); navigate('/profile'); }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    width: '100%',
                    padding: '8px',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-primary)',
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    borderRadius: '6px'
                  }}
                >
                  <UserIcon size={15} />
                  <span>Your Profile</span>
                </button>

                <button
                  onClick={() => { setIsUserMenuOpen(false); navigate('/circle'); }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    width: '100%',
                    padding: '8px',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-primary)',
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    borderRadius: '6px'
                  }}
                >
                  <Users size={15} color="var(--accent-primary)" />
                  <span>Circle (Network)</span>
                </button>

                <button
                  onClick={() => { setIsUserMenuOpen(false); navigate('/settings'); }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    width: '100%',
                    padding: '8px',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-primary)',
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    borderRadius: '6px'
                  }}
                >
                  <Settings size={15} />
                  <span>Account Settings</span>
                </button>

                <button
                  onClick={() => { setIsUserMenuOpen(false); navigate('/intelligence'); }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    width: '100%',
                    padding: '8px',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-primary)',
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    borderRadius: '6px'
                  }}
                >
                  <Sparkles size={15} color="var(--accent-primary)" />
                  <span>Campus Intelligence</span>
                </button>

                {((user?.role || '').toLowerCase() === 'admin' ||
                  (user?.role || '').toLowerCase() === 'management' ||
                  (user?.organizations || []).some(m => ['admin', 'management', 'lead'].includes(m.role))) && (
                  <button
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      navigate('/moderation');
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      width: '100%',
                      padding: '8px',
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-primary)',
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                      borderRadius: '6px'
                    }}
                  >
                    <ShieldAlert size={15} color="#f59e0b" />
                    <span>Trust & Moderation</span>
                  </button>
                )}

                {(user?.role || '').toLowerCase() === 'admin' && (
                  <button
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      navigate('/system-health');
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      width: '100%',
                      padding: '8px',
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-primary)',
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                      borderRadius: '6px'
                    }}
                  >
                    <Activity size={15} color="#10b981" />
                    <span>System Health</span>
                  </button>
                )}

                <div style={{ borderTop: '1px solid var(--border-subtle-gray)', margin: '4px 0' }} />

                <button
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    logout();
                    navigate('/login');
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    width: '100%',
                    padding: '8px',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-secondary)',
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    borderRadius: '6px'
                  }}
                >
                  <LogOut size={15} />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default TopBar;
