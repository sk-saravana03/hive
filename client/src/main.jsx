import React from 'react';
import ReactDOM from 'react-dom/client';
import { io } from 'socket.io-client';
import App from './App';
import './index.css';

// Ensure socket.io-client is globally available
if (typeof window !== 'undefined') {
  window.io = io;
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
