import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  Home,
  Search,
  MessageSquareCode,
  MessageSquare,
  User as UserIcon,
  Settings,
  Hexagon
} from 'lucide-react';

const AppSidebar = () => {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [isHovered, setIsHovered] = useState(false);

  if (!isAuthenticated || !user) return null;

  // STRICT REQUIREMENT: Primary navigation MUST contain EXACTLY 6 items:
  // 1. Home
  // 2. Search
  // 3. Discussion
  // 4. Messages
  // 5. Profile
  // 6. Settings
  const primaryNavItems = [
    { id: 'home', label: 'Home', path: '/', icon: Home },
    { id: 'search', label: 'Search', path: '/explore', icon: Search },
    { id: 'discussions', label: 'Discussion', path: '/discussions', icon: MessageSquareCode },
    { id: 'messages', label: 'Messages', path: '/messages', icon: MessageSquare },
    { id: 'profile', label: 'Profile', path: '/profile', icon: UserIcon },
    { id: 'settings', label: 'Settings', path: '/settings', icon: Settings }
  ];

  if (user?.role === 'admin' || user?.isManagementUser || user?.role === 'management') {
    primaryNavItems.push({ id: 'management', label: 'Management', path: '/management', icon: Hexagon });
  }

  const isItemActive = (itemPath) => {
    if (itemPath === '/') {
      return location.pathname === '/' || location.pathname === '/home';
    }
    return location.pathname.startsWith(itemPath);
  };

  const isSettingsActive = location.pathname.startsWith('/settings');
  const isProfileActive = location.pathname.startsWith('/profile');

  return (
    <>
      <style>{`
        @media (min-width: 900px) {
          .hive-app-sidebar {
            display: flex !important;
            flex-direction: column !important;
            position: fixed !important;
            top: 0 !important;
            left: 0 !important;
            bottom: 0 !important;
            z-index: 1000 !important;
            width: 72px;
            transition: width 0.22s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.22s ease !important;
            overflow-x: hidden !important;
            overflow-y: auto !important;
            background: var(--bg-surface) !important;
            border-right: 1px solid var(--border-subtle-gray) !important;
          }

          .hive-app-sidebar:hover, .hive-app-sidebar.expanded {
            width: 240px !important;
            box-shadow: 4px 0 24px rgba(0, 0, 0, 0.25) !important;
          }

          .hive-mobile-bottom-bar {
            display: none !important;
          }
        }

        @media (max-width: 899px) {
          .hive-app-sidebar {
            display: none !important;
          }
          .hive-mobile-bottom-bar {
            display: flex !important;
          }
        }
      `}</style>

      {/* DESKTOP COLLAPSIBLE HOVER SIDEBAR */}
      <aside
        className={`hive-app-sidebar ${isHovered ? 'expanded' : ''}`}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        style={{
          padding: '16px 12px',
          justifyContent: 'space-between'
        }}
      >
        <div style={{ width: '100%' }}>
          {/* Hive Brand Logo Header */}
          <div
            onClick={() => navigate('/')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '6px 10px',
              cursor: 'pointer',
              marginBottom: '24px'
            }}
          >
            <div
              style={{
                width: '32px',
                height: '32px',
                minWidth: '32px',
                borderRadius: '8px',
                background: 'var(--accent-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#ffffff'
              }}
            >
              <Hexagon size={18} strokeWidth={2.4} />
            </div>
            <span
              className="heading-font"
              style={{
                opacity: isHovered ? 1 : 0,
                transition: 'opacity 0.15s ease',
                fontSize: '1.25rem',
                fontWeight: '900',
                color: 'var(--text-primary)',
                letterSpacing: '-0.03em',
                lineHeight: 1,
                whiteSpace: 'nowrap'
              }}
            >
              HIVE
            </span>
          </div>

          {/* Primary Navigation Items */}
          <nav style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '100%' }}>
            {primaryNavItems.slice(0, 4).map((item) => {
              const Icon = item.icon;
              const active = isItemActive(item.path);

              return (
                <button
                  key={item.id}
                  onClick={() => navigate(item.path)}
                  title={!isHovered ? item.label : undefined}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '14px',
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '12px',
                    border: 'none',
                    background: active ? 'var(--accent-light-blue)' : 'transparent',
                    color: active ? 'var(--accent-light-blue-text)' : 'var(--text-secondary)',
                    fontWeight: active ? '700' : '500',
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    textAlign: 'left',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <div style={{ minWidth: '22px', display: 'flex', justifyContent: 'center' }}>
                    <Icon
                      size={20}
                      color={active ? 'var(--accent-primary)' : 'var(--text-secondary)'}
                      strokeWidth={active ? 2.4 : 1.8}
                    />
                  </div>
                  <span
                    style={{
                      opacity: isHovered ? 1 : 0,
                      transition: 'opacity 0.15s ease',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Section: Profile & Settings */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            borderTop: '1px solid var(--border-subtle-gray)',
            paddingTop: '14px',
            width: '100%'
          }}
        >
          {/* Profile Navigation Item */}
          <div
            onClick={() => navigate('/profile')}
            style={{
              padding: '8px',
              borderRadius: '12px',
              background: isProfileActive ? 'var(--accent-light-blue)' : 'transparent',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              cursor: 'pointer',
              width: '100%'
            }}
          >
            <img
              src={user.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(user.email)}`}
              alt={user.fullName}
              style={{ minWidth: '32px', width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover' }}
            />

            <div
              style={{
                flex: 1,
                opacity: isHovered ? 1 : 0,
                transition: 'opacity 0.15s ease',
                overflow: 'hidden',
                whiteSpace: 'nowrap'
              }}
            >
              <span
                style={{
                  fontSize: '0.82rem',
                  fontWeight: '700',
                  color: isProfileActive ? 'var(--accent-light-blue-text)' : 'var(--text-primary)',
                  display: 'block',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}
              >
                {user.fullName}
              </span>
              <span
                style={{
                  fontSize: '0.68rem',
                  color: 'var(--text-muted)',
                  display: 'block',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}
              >
                Profile
              </span>
            </div>
          </div>

          {/* Settings Navigation Item */}
          <button
            onClick={() => navigate('/settings')}
            title={!isHovered ? 'Settings' : undefined}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
              width: '100%',
              padding: '10px 12px',
              borderRadius: '12px',
              border: 'none',
              background: isSettingsActive ? 'var(--accent-light-blue)' : 'transparent',
              color: isSettingsActive ? 'var(--accent-light-blue-text)' : 'var(--text-secondary)',
              fontSize: '0.88rem',
              fontWeight: isSettingsActive ? '700' : '500',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            <div style={{ minWidth: '22px', display: 'flex', justifyContent: 'center' }}>
              <Settings size={20} color={isSettingsActive ? 'var(--accent-primary)' : 'var(--text-secondary)'} />
            </div>
            <span
              style={{
                opacity: isHovered ? 1 : 0,
                transition: 'opacity 0.15s ease',
                whiteSpace: 'nowrap',
                overflow: 'hidden'
              }}
            >
              Settings
            </span>
          </button>
        </div>
      </aside>

      {/* MOBILE COMPACT BOTTOM BAR (EXACT SAME 5 DESTINATIONS) */}
      <div
        className="hive-mobile-bottom-bar"
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 1000,
          background: 'var(--bg-surface)',
          borderTop: '1px solid var(--border-subtle-gray)',
          padding: '6px 8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-around'
        }}
      >
        {primaryNavItems.map((item) => {
          const Icon = item.icon;
          const active = isItemActive(item.path);

          return (
            <button
              key={item.id}
              onClick={() => navigate(item.path)}
              style={{
                background: 'none',
                border: 'none',
                color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '2px',
                fontSize: '0.65rem',
                fontWeight: active ? '700' : '400',
                cursor: 'pointer'
              }}
            >
              <Icon size={18} color={active ? 'var(--accent-primary)' : 'var(--text-muted)'} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </>
  );
};

export default AppSidebar;
