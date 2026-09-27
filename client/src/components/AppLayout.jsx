import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import TopBar from './TopBar';
import AppSidebar from './AppSidebar';

const AppLayout = () => {
  const location = useLocation();
  const isMessagesPage = location.pathname.startsWith('/messages');

  return (
    <div style={{ display: 'flex', minHeight: '100vh', width: '100vw', background: 'var(--bg-canvas)' }}>
    <div
      style={{
        display: 'flex',
        minHeight: '100vh',
        height: isMessagesPage ? '100vh' : 'auto',
        maxHeight: isMessagesPage ? '100vh' : 'none',
        width: '100vw',
        background: 'var(--bg-canvas)',
        overflow: isMessagesPage ? 'hidden' : 'visible'
      }}
    >
      {/* TopBar Global Header */}
      <TopBar />

      {/* Left Collapsible Hover Sidebar & Mobile Bottom Navigation */}
      <AppSidebar />

      {/* Main Content Workspace (Positioned to the right of the 72px sidebar) */}
      <div
        className="app-main-workspace"
        style={{
          flex: 1,
          minWidth: 0,
          width: '100%'
          width: '100%',
          height: isMessagesPage ? '100vh' : 'auto',
          maxHeight: isMessagesPage ? '100vh' : 'none',
          minHeight: 0,
          overflow: isMessagesPage ? 'hidden' : 'visible',
          display: isMessagesPage ? 'flex' : 'block',
          flexDirection: isMessagesPage ? 'column' : 'initial'
        }}
      >
        <style>{`
          @media (min-width: 900px) {
            .app-main-workspace {
              margin-left: 72px !important;
              width: calc(100vw - 72px) !important;
            }
            .dashboard-wrapper-layout {
              max-width: 1360px !important;
              margin: 0 auto !important;
              padding: 84px 32px 80px !important;
            }
          }
          @media (max-width: 899px) {
            .app-main-workspace {
              margin-left: 0 !important;
              width: 100vw !important;
            }
            .dashboard-wrapper-layout {
              padding: 72px 16px 80px !important;
            }
          }
        `}</style>

        {isMessagesPage ? (
          <div
            className="messages-wrapper-layout"
            style={{
              width: '100%',
              height: '100vh',
              maxHeight: '100vh',
              margin: 0,
              padding: 0,
              overflow: 'hidden'
              overflow: 'hidden',
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              flex: 1,
              minHeight: 0
            }}
          >
            <style>{`
              @media (min-width: 900px) {
                .messages-wrapper-layout {
                  padding-top: 60px !important;
                  height: 100vh !important;
                  box-sizing: border-box !important;
                }
              }
              @media (max-width: 899px) {
                .messages-wrapper-layout {
                  padding-top: 60px !important;
                  padding-bottom: 60px !important;
                  height: 100vh !important;
                  box-sizing: border-box !important;
                }
              }
            `}</style>
            <main style={{ minWidth: 0, width: '100%', height: '100%' }}>
            <main
              style={{
                minWidth: 0,
                width: '100%',
                height: '100%',
                flex: 1,
                minHeight: 0,
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                boxSizing: 'border-box'
              }}
            >
              <Outlet />
            </main>
          </div>
        ) : (
          <div className="dashboard-wrapper-layout">
            {/* Dynamic Router Outlet */}
            <main style={{ minWidth: 0, width: '100%' }}>
              <Outlet />
            </main>
          </div>
        )}
      </div>
    </div>
  );
};

export default AppLayout;
