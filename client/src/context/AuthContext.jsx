import React, { createContext, useState, useEffect, useContext } from 'react';
import API from '../services/api';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('hive_token') || '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Live database check on page load / token change
  useEffect(() => {
    let isMounted = true;
    const verifyLiveUserInDb = async () => {
      const storedToken = localStorage.getItem('hive_token');
      if (storedToken) {
        try {
          const res = await API.get('/auth/me');
          if (isMounted) {
            if (res.data && res.data.success && res.data.user) {
              setUser(res.data.user);
            } else {
              logout();
            }
          }
        } catch (err) {
          console.warn('Live Database Check: Session verification issue.', err.response?.status);
          if (isMounted) {
            if (err.response?.status === 401) {
              logout();
            }
          }
        }
      } else {
        if (isMounted) {
          setUser(null);
        }
      }
      if (isMounted) {
        setLoading(false);
      }
    };

    verifyLiveUserInDb();
    return () => {
      isMounted = false;
    };
  }, [token]);

  const login = async (email, password) => {
    setError(null);
    try {
      const res = await API.post('/auth/login', { email, password });
      if (res.data.success) {
        const { token: newToken, user: userData } = res.data;
        localStorage.setItem('hive_token', newToken);
        setToken(newToken);
        setUser(userData);
        return { success: true, message: res.data.message };
      }
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Login failed. Please check your credentials.';
      setError(errMsg);
      return { success: false, message: errMsg };
    }
  };

  const register = async (formData) => {
    setError(null);
    try {
      const res = await API.post('/auth/register', formData);
      if (res.data.success) {
        const { token: newToken, user: userData, verificationCode } = res.data;
        localStorage.setItem('hive_token', newToken);
        setToken(newToken);
        setUser(userData);
        return {
          success: true,
          message: res.data.message,
          verificationCode
        };
      }
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Registration failed. Please check your input.';
      setError(errMsg);
      return { success: false, message: errMsg };
    }
  };

  const verifyEmail = async (code, email = null) => {
    try {
      const targetEmail = email || (user && user.email);
      const res = await API.post('/auth/verify-email', { email: targetEmail, code });
      if (res.data.success && res.data.user) {
        setUser(res.data.user);
        return { success: true, message: res.data.message };
      }
      return { success: false, message: 'Verification failed.' };
    } catch (err) {
      return {
        success: false,
        message: err.response?.data?.message || 'Verification failed.'
      };
    }
  };

  const resendVerification = async (email = null) => {
    try {
      const targetEmail = email || (user && user.email);
      const res = await API.post('/auth/resend-verification', { email: targetEmail });
      return {
        success: true,
        message: res.data.message,
        verificationCode: res.data.verificationCode
      };
    } catch (err) {
      return {
        success: false,
        message: err.response?.data?.message || 'Failed to resend code.'
      };
    }
  };

  const forgotPassword = async (email) => {
    try {
      const res = await API.post('/auth/forgot-password', { email });
      return {
        success: true,
        message: res.data.message,
        resetCode: res.data.resetCode
      };
    } catch (err) {
      return {
        success: false,
        message: err.response?.data?.message || 'Failed to generate reset code.'
      };
    }
  };

  const resetPassword = async (email, code, newPassword) => {
    try {
      const res = await API.post('/auth/reset-password', { email, code, newPassword });
      return {
        success: true,
        message: res.data.message
      };
    } catch (err) {
      return {
        success: false,
        message: err.response?.data?.message || 'Password reset failed.'
      };
    }
  };

  const toggleAccountStatus = async (isActive, password) => {
    try {
      const res = await API.put('/users/settings/status', { isActive, password });
      if (res.data.success) {
        if (isActive === false) {
          logout();
        } else if (res.data.user) {
          setUser(res.data.user);
        }
        return { success: true, message: res.data.message };
      }
      return { success: false, message: 'Status update failed.' };
    } catch (err) {
      return {
        success: false,
        message: err.response?.data?.message || 'Account status update failed.'
      };
    }
  };

  const loginWithGoogle = async (googlePayload) => {
    setError(null);
    try {
      const res = await API.post('/auth/google', googlePayload);
      if (res.data.success) {
        const { token: newToken, user: userData } = res.data;
        localStorage.setItem('hive_token', newToken);
        setToken(newToken);
        setUser(userData);
        return { success: true, message: res.data.message };
      }
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Google authentication failed.';
      setError(errMsg);
      return { success: false, message: errMsg };
    }
  };

  const logout = () => {
    localStorage.removeItem('hive_token');
    setToken('');
    setUser(null);
  };

  const updateUser = (updatedData) => {
    setUser(prev => ({ ...prev, ...updatedData }));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        error,
        login,
        register,
        verifyEmail,
        resendVerification,
        forgotPassword,
        resetPassword,
        toggleAccountStatus,
        updateUser,
        loginWithGoogle,
        logout,
        isAuthenticated: !!user
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
