import React, { useState } from 'react';
import {
  Home,
  User,
  Search,
  Bell,
  MessageSquare,
  PlusSquare,
  Settings,
  ShieldCheck
} from 'lucide-react';

const SidebarNav = ({ activePage, setActivePage, unreadCount = 0, messageCount = 0 }) => {
  const [hoveredId, setHoveredId] = useState(null);

  const navItems = [
    { id: 'home', label: 'Home Feed', icon: Home, badge: null },
    { id: 'profile', label: 'Profile', icon: User, badge: null },
    { id: 'search', label: 'Search', icon: Search, badge: null },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    { id: 'messages', label: 'Messages', icon: MessageSquare, badge: messageCount },
    { id: 'create-post', label: 'Create Post', icon: PlusSquare, badge: null, isAction: true },
    { id: 'settings', label: 'Settings', icon: Settings, badge: null }
  ];

  return (
    <>
      <style>{`
        /* Responsive Navigation Modes */
        @media (max-width: 899px) {
          .desktop-symbol-nav {
            display: none !important;
          }
          .mobile-bottom-symbol-nav {
            display: flex !important;
          }
        }
        @media (min-width: 900px) {
          .mobile-bottom-symbol-nav {
            display: none !important;
          }
        }
      `}</style>

      {/* DESKTOP SYMBOLS-ONLY NAVIGATION BAR WITH HOVER TOOLTIPS */}
      <aside className="desktop-symbol-nav" style={{
        width: '76px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '12px',
        position: 'sticky',
        top: '90px',
        height: 'fit-content'
      }}>
        <div className="glass-panel" style={{
          padding: '16px 10px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '12px',
          width: '100%'
        }}>
          <nav style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%', alignItems: 'center' }}>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              const isHovered = hoveredId === item.id;

              return (
                <div
                  key={item.id}
                  style={{ position: 'relative', width: '100%', display: 'flex', justifyContent: 'center' }}
                  onMouseEnter={() => setHoveredId(item.id)}
                  onMouseLeave={() => setHoveredId(null)}
                >
                  <button
                    onClick={() => setActivePage(item.id)}
                    style={{
                      width: '52px',
                      height: '52px',
                      borderRadius: '16px',
                      border: isActive ? '1px solid #ffffff' : item.isAction ? '1px solid rgba(255, 255, 255, 0.4)' : '1px solid rgba(255, 255, 255, 0.15)',
                      background: isActive
                        ? '#ffffff'
                        : item.isAction
                        ? 'rgba(255, 255, 255, 0.2)'
                        : isHovered
                        ? 'rgba(255, 255, 255, 0.15)'
                        : 'rgba(10, 10, 10, 0.6)',
                      color: isActive ? '#000000' : '#ffffff',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                      boxShadow: isActive ? '0 0 20px rgba(255, 255, 255, 0.35)' : 'none',
                      position: 'relative'
                    }}
                    aria-label={item.label}
                  >
                    <Icon size={22} color={isActive ? '#000000' : '#ffffff'} />

                    {item.badge && (
                      <span style={{
                        position: 'absolute',
                        top: '4px',
                        right: '4px',
                        background: '#ffffff',
                        color: '#000000',
                        fontSize: '0.62rem',
                        fontWeight: '800',
                        width: '16px',
                        height: '16px',
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 2px 6px rgba(0,0,0,0.8)'
                      }}>
                        {item.badge}
                      </span>
                    )}
                  </button>

                  {/* HOVER TOOLTIP POPUP */}
                  {isHovered && (
                    <div style={{
                      position: 'absolute',
                      left: '68px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: '#ffffff',
                      color: '#000000',
                      padding: '8px 14px',
                      borderRadius: '10px',
                      fontSize: '0.85rem',
                      fontWeight: '800',
                      whiteSpace: 'nowrap',
                      boxShadow: '0 10px 30px rgba(0, 0, 0, 0.8), 0 0 15px rgba(255, 255, 255, 0.3)',
                      zIndex: 1000,
                      pointerEvents: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}>
                      <span>{item.label}</span>
                      <div style={{
                        position: 'absolute',
                        left: '-6px',
                        top: '50%',
                        transform: 'translateY(-50%) rotate(45deg)',
                        width: '10px',
                        height: '10px',
                        background: '#ffffff'
                      }} />
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Shield Icon Badge */}
        <div className="glass-panel" style={{
          width: '52px',
          height: '52px',
          borderRadius: '16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 0
        }} title="PSGCAS Ecosystem Node">
          <ShieldCheck size={24} color="#ffffff" />
        </div>
      </aside>

      {/* MOBILE BOTTOM BAR WITH HOVER/TOUCH SYMBOLS */}
      <div className="mobile-bottom-symbol-nav" style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 1000,
        background: 'rgba(8, 8, 8, 0.95)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        borderTop: '1px solid rgba(255, 255, 255, 0.2)',
        padding: '10px 14px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between'
      }}>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          const isHovered = hoveredId === item.id;

          return (
            <div
              key={item.id}
              style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center' }}
              onMouseEnter={() => setHoveredId(item.id)}
              onMouseLeave={() => setHoveredId(null)}
            >
              <button
                onClick={() => setActivePage(item.id)}
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '14px',
                  border: isActive ? '1px solid #ffffff' : '1px solid rgba(255, 255, 255, 0.15)',
                  background: isActive ? '#ffffff' : 'rgba(20, 20, 20, 0.8)',
                  color: isActive ? '#000000' : '#ffffff',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all 0.2s ease',
                  position: 'relative'
                }}
                aria-label={item.label}
              >
                <Icon size={20} color={isActive ? '#000000' : '#ffffff'} />
                {item.badge && (
                  <span style={{
                    position: 'absolute',
                    top: '2px',
                    right: '2px',
                    background: '#ffffff',
                    color: '#000000',
                    fontSize: '0.55rem',
                    fontWeight: '800',
                    width: '14px',
                    height: '14px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    {item.badge}
                  </span>
                )}
              </button>

              {isHovered && (
                <span style={{
                  position: 'absolute',
                  top: '-32px',
                  background: '#ffffff',
                  color: '#000000',
                  padding: '4px 8px',
                  borderRadius: '6px',
                  fontSize: '0.7rem',
                  fontWeight: '800',
                  whiteSpace: 'nowrap'
                }}>
                  {item.label}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
};

export default SidebarNav;
