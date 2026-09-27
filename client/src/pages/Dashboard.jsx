import React from 'react';
import { useAuth } from '../context/AuthContext';

import HomeFeedPage from './HomeFeedPage';
import ProfilePage from './ProfilePage';
import SearchPage from './SearchPage';
import NotificationsPage from './NotificationsPage';
import MessagesPage from './MessagesPage';
import CreatePostPage from './CreatePostPage';
import SettingsPage from './SettingsPage';
import AnalyticsPage from './AnalyticsPage';
import ReportsPage from './ReportsPage';

const Dashboard = ({ activePage = 'home', setActivePage }) => {
  const { user } = useAuth();

  if (!user) return null;

  const renderActivePage = () => {
    switch (activePage) {
      case 'home':
        return <HomeFeedPage user={user} onNavigateToCreatePost={() => setActivePage('create-post')} />;
      case 'profile':
        return <ProfilePage user={user} />;
      case 'search':
        return <SearchPage />;
      case 'notifications':
        return <NotificationsPage />;
      case 'messages':
        return <MessagesPage user={user} />;
      case 'create-post':
        return <CreatePostPage user={user} onPostSuccess={() => setActivePage('home')} />;
      case 'settings':
        return <SettingsPage user={user} />;
      case 'analytics':
        return <AnalyticsPage user={user} />;
      case 'reports':
        return <ReportsPage user={user} />;
      default:
        return <HomeFeedPage user={user} onNavigateToCreatePost={() => setActivePage('create-post')} />;
    }
  };

  return (
    <div className="dashboard-wrapper-layout" style={{ maxWidth: '1280px', margin: '24px auto', padding: '0 24px 80px' }}>
      <style>{`
        /* Offset content for Desktop YouTube Leftmost Collapsible Navbar (72px) */
        @media (min-width: 900px) {
          .dashboard-wrapper-layout {
            margin-left: 88px !important;
          }
        }
      `}</style>

      {/* Main Page Area */}
      <main style={{ minWidth: 0, width: '100%' }}>
        {renderActivePage()}
      </main>
    </div>
  );
};

export default Dashboard;
