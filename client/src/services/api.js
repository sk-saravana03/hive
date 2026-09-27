import axios from 'axios';

const API = axios.create({
  baseURL:
    import.meta.env.VITE_API_BASE_URL ||
    (typeof window !== 'undefined' && window.location.hostname !== 'localhost'
      ? `${window.location.origin}/api`
      : 'http://localhost:5000/api'),
  headers: {
    'Content-Type': 'application/json'
  }
});

// Interceptor to add Authorization Bearer token to requests
API.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('hive_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

export default API;
