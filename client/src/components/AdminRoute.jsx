import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const AdminRoute = ({ children }) => {
  const { user, loading, isAuthenticated } = useAuth();

  if (loading) {
    return (
      <div
        style={{
          minHeight: '80vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '16px'
        }}
      >
        <div
          style={{
            width: '48px',
            height: '48px',
            borderRadius: '50%',
            border: '3px solid rgba(255, 255, 255, 0.2)',
            borderTopColor: '#ffffff',
            animation: 'spin 1s linear infinite'
          }}
        />
        <span style={{ color: '#a1a1aa', fontSize: '0.9rem', fontWeight: '600' }}>
          Verifying Admin Credentials...
        </span>
        <style>{`
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}</style>
      </div>
    );
  }

  if (!isAuthenticated || !user || (user.role || '').toLowerCase() !== 'admin') {
    console.warn('Unauthorized access attempt to /admin route blocked.');
    return <Navigate to="/" replace />;
  }

  return children ? children : <Outlet />;
};

export default AdminRoute;

