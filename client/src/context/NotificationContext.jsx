import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import API from '../services/api';

const NotificationContext = createContext();

export const useNotifications = () => useContext(NotificationContext);

export const NotificationProvider = ({ children }) => {
  const { token, isAuthenticated, user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toast, setToast] = useState(null);
  const [socket, setSocket] = useState(null);

  // Fetch Unread Count and Notifications from API
  const fetchUnreadCount = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await API.get('/notifications/unread-count');
      if (res.data?.success) {
        setUnreadCount(res.data.count || 0);
      }
    } catch (err) {
      console.warn('Error fetching unread count:', err);
    }
  }, [isAuthenticated]);

  const fetchNotifications = useCallback(async (filter = 'all') => {
    if (!isAuthenticated) return;
    try {
      const res = await API.get(`/notifications?filter=${filter}`);
      if (res.data?.success) {
        setNotifications(res.data.notifications || []);
      }
    } catch (err) {
      console.warn('Error fetching notifications:', err);
    }
  }, [isAuthenticated]);

  // Socket Connection Management
  useEffect(() => {
    if (!isAuthenticated || !token || !user) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
      }
      return;
    }

    const socketUrl = import.meta.env.VITE_SOCKET_URL || (window.location.hostname === 'localhost' ? 'http://localhost:5000' : window.location.origin);
    const newSocket = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
      reconnectionDelay: 2000
    });

    newSocket.on('connect', () => {
      console.log('🔌 Socket connected successfully to real-time notification engine.');
      fetchUnreadCount();
    });

    newSocket.on('reconnect', () => {
      console.log('🔌 Socket reconnected. Synchronizing notifications...');
      fetchUnreadCount();
      fetchNotifications();
    });

    newSocket.on('notification:new', (newNotif) => {
      console.log('🔔 Real-time notification received:', newNotif);
      setNotifications((prev) => {
        if (prev.some((n) => n._id === newNotif._id)) return prev;
        return [newNotif, ...prev];
      });
      fetchUnreadCount();
      setToast(newNotif);
    });

    newSocket.on('notification:unread-count', ({ count }) => {
      if (typeof count === 'number') {
        setUnreadCount(count);
      }
    });

    newSocket.on('notification:updated', (updatedNotif) => {
      setNotifications((prev) =>
        prev.map((n) => (n._id === updatedNotif._id ? { ...n, ...updatedNotif } : n))
      );
      fetchUnreadCount();
    });

    newSocket.on('connection:request', () => {
      fetchUnreadCount();
      fetchNotifications();
    });

    newSocket.on('connection:accepted', () => {
      fetchUnreadCount();
      fetchNotifications();
    });

    newSocket.on('connection:rejected', () => {
      fetchUnreadCount();
      fetchNotifications();
    });

    setSocket(newSocket);

    // Initial fetch
    fetchUnreadCount();

    return () => {
      newSocket.disconnect();
    };
  }, [isAuthenticated, token, user, fetchUnreadCount, fetchNotifications]);

  // Mark Single Read
  const markAsRead = async (id) => {
    try {
      await API.put(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.error('Error marking read:', err);
    }
  };

  // Mark All Read
  const markAllAsRead = async () => {
    try {
      await API.put('/notifications/mark-read');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error('Error marking all read:', err);
    }
  };

  // Delete Notification
  const deleteNotification = async (id) => {
    try {
      await API.delete(`/notifications/${id}`);
      setNotifications((prev) => prev.filter((n) => n._id !== id));
      fetchUnreadCount();
    } catch (err) {
      console.error('Error deleting notification:', err);
    }
  };

  // Accept Connection Request directly from a Notification
  const acceptConnection = async (notifId, connectionIdOrUserId) => {
    try {
      const idToCall = connectionIdOrUserId || notifId;
      const res = await API.post(`/connections/accept/${idToCall}`);
      if (res.data?.success) {
        setNotifications((prev) =>
          prev.map((n) =>
            n._id === notifId
              ? {
                  ...n,
                  status: 'accepted',
                  isRead: true,
                  title: '🤝 Connection Accepted',
                  content: `You are now connected with ${n.sender?.fullName || n.senderName || 'user'}.`
                }
              : n
          )
        );
        fetchUnreadCount();
        return { success: true, data: res.data };
      }
      return { success: false, message: res.data?.message };
    } catch (err) {
      console.error('Accept connection error:', err);
      return { success: false, message: err.response?.data?.message || err.message };
    }
  };

  // Reject Connection Request directly from a Notification
  const rejectConnection = async (notifId, connectionIdOrUserId) => {
    try {
      const idToCall = connectionIdOrUserId || notifId;
      const res = await API.post(`/connections/reject/${idToCall}`);
      if (res.data?.success) {
        setNotifications((prev) =>
          prev.map((n) =>
            n._id === notifId
              ? {
                  ...n,
                  status: 'rejected',
                  isRead: true,
                  title: 'Connection Request Declined',
                  content: 'Connection request declined.'
                }
              : n
          )
        );
        fetchUnreadCount();
        return { success: true, data: res.data };
      }
      return { success: false, message: res.data?.message };
    } catch (err) {
      console.error('Reject connection error:', err);
      return { success: false, message: err.response?.data?.message || err.message };
    }
  };

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        toast,
        setToast,
        markAsRead,
        markAllAsRead,
        deleteNotification,
        acceptConnection,
        rejectConnection,
        fetchNotifications,
        fetchUnreadCount,
        socket
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

