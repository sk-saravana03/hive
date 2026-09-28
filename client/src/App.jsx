import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { NotificationProvider, useNotifications } from './context/NotificationContext';
import { CallProvider } from './context/CallContext';
import NotificationToast from './components/ui/NotificationToast';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute from './components/AdminRoute';
import ManagementRoute from './components/ManagementRoute';
import ModerationRoute from './components/ModerationRoute';
import AppLayout from './components/AppLayout';
import ErrorBoundary from './components/ErrorBoundary';

import AuthPage from './pages/AuthPage';
import HomeFeedPage from './pages/HomeFeedPage';
import SearchPage from './pages/SearchPage';
import MessagesPage from './pages/MessagesPage';
import NotificationsPage from './pages/NotificationsPage';
import CreatePostPage from './pages/CreatePostPage';
import CommunitiesPage from './pages/CommunitiesPage';
import CommunityDetailPage from './pages/CommunityDetailPage';
import AlumniConnectPage from './pages/AlumniConnectPage';
import ProfilePage from './pages/ProfilePage';
import SettingsPage from './pages/SettingsPage';
import PostDetailPage from './pages/PostDetailPage';
import DiscussionPage from './pages/DiscussionPage';
import DiscussionDetailPage from './pages/DiscussionDetailPage';
import AdminPage from './pages/AdminPage';
import ManagementDashboardPage from './pages/ManagementDashboardPage';
import EventsPage from './pages/EventsPage';
import NetworkPage from './pages/NetworkPage';
import AnalyticsPage from './pages/AnalyticsPage';
import ReportsPage from './pages/ReportsPage';
import IntelligencePage from './pages/IntelligencePage';
import ModerationPage from './pages/ModerationPage';
import SystemHealthPage from './pages/SystemHealthPage';

const ToastContainer = () => {
  const { toast, setToast, markAsRead } = useNotifications();
  return <NotificationToast toast={toast} onClose={() => setToast(null)} onNavigate={(n) => markAsRead(n._id)} />;
};

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <NotificationProvider>
            <CallProvider>
              <ToastContainer />
              <Routes>
                {/* Public Auth Route */}
                <Route path="/login" element={<AuthPage />} />
                <Route path="/auth" element={<Navigate to="/login" replace />} />

                {/* Protected Routes Guarded by ProtectedRoute & AppLayout Shell */}
                <Route element={<ProtectedRoute />}>
                  <Route element={<AppLayout />}>
                    <Route path="/" element={<HomeFeedPage />} />
                    <Route path="/home" element={<Navigate to="/" replace />} />
                    <Route path="/posts/:id" element={<PostDetailPage />} />
                    <Route path="/explore" element={<SearchPage />} />
                    <Route path="/search" element={<SearchPage />} />
                    <Route path="/communities" element={<CommunitiesPage />} />
                    <Route path="/communities/:idOrSlug" element={<CommunityDetailPage />} />
                    <Route path="/alumni" element={<AlumniConnectPage />} />
                    <Route path="/messages" element={<MessagesPage />} />
                    <Route path="/notifications" element={<NotificationsPage />} />
                    <Route path="/create-post" element={<CreatePostPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="/profile/:idOrEmail" element={<ProfilePage />} />
                    <Route path="/discussions" element={<DiscussionPage />} />
                    <Route path="/discussions/:id" element={<DiscussionDetailPage />} />
                    <Route path="/events" element={<EventsPage />} />
                    <Route path="/network" element={<NetworkPage />} />
                    <Route path="/circle" element={<NetworkPage />} />
                    <Route path="/settings" element={<SettingsPage />} />
                    <Route path="/analytics" element={<AnalyticsPage />} />
                    <Route path="/reports" element={<ReportsPage />} />
                    <Route path="/intelligence" element={<IntelligencePage />} />
                    <Route
                      path="/management"
                      element={
                        <ManagementRoute>
                          <ManagementDashboardPage />
                        </ManagementRoute>
                      }
                    />

                    {/* Admin Route Guarded by AdminRoute */}
                    <Route
                      path="/admin"
                      element={
                        <AdminRoute>
                          <AdminPage />
                        </AdminRoute>
                      }
                    />

                    {/* Moderation Route Guarded by ModerationRoute */}
                    <Route
                      path="/moderation"
                      element={
                        <ModerationRoute>
                          <ModerationPage />
                        </ModerationRoute>
                      }
                    />

                    {/* System Health Route Guarded by AdminRoute */}
                    <Route
                      path="/system-health"
                      element={
                        <AdminRoute>
                          <SystemHealthPage />
                        </AdminRoute>
                      }
                    />
                  </Route>
                </Route>

                {/* Catch-all Fallback */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </CallProvider>
          </NotificationProvider>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
