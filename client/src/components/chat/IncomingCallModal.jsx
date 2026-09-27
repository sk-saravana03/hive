import React from 'react';
import { Phone, PhoneOff, Video, Mic } from 'lucide-react';
import API from '../../services/api';

const IncomingCallModal = ({ incomingCall, onAccept, onReject }) => {
  if (!incomingCall) return null;

  const { callRoom, caller } = incomingCall;
  const isVideo = callRoom?.roomType === 'direct_video' || callRoom?.roomType === 'group_video';

  const handleAccept = async () => {
    try {
      const res = await API.post(`/calls/${callRoom._id}/accept`);
      if (res.data.success && res.data.callRoom) {
        if (onAccept) onAccept(res.data.callRoom);
      }
    } catch (err) {
      console.error('Error accepting call:', err);
    }
  };

  const handleReject = async () => {
    try {
      await API.post(`/calls/${callRoom._id}/reject`);
    } catch (err) {
      console.error('Error rejecting call:', err);
    } finally {
      if (onReject) onReject();
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        zIndex: 10000,
        background: '#1e293b',
        border: '1px solid rgba(255, 255, 255, 0.15)',
        borderRadius: '16px',
        padding: '20px',
        width: '320px',
        boxShadow: '0 10px 30px rgba(0, 0, 0, 0.5)',
        color: '#ffffff',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
        animation: 'slideUp 0.3s ease-out'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
        <img
          src={caller?.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${caller?.fullName || 'User'}`}
          alt={caller?.fullName}
          style={{ width: '54px', height: '54px', borderRadius: '50%', border: '2px solid #3b82f6' }}
        />
        <div>
          <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: '700', color: '#f8fafc' }}>
            {caller?.fullName || 'Campus Member'}
          </h4>
          <span style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
            {isVideo ? <Video size={14} color="#3b82f6" /> : <Mic size={14} color="#22c55e" />}
            Incoming {isVideo ? 'Video' : 'Audio'} Call...
          </span>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '12px', justifyContent: 'space-between' }}>
        <button
          onClick={handleReject}
          style={{
            flex: 1,
            padding: '10px 16px',
            borderRadius: '10px',
            border: 'none',
            background: '#ef4444',
            color: '#ffffff',
            fontWeight: '600',
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            cursor: 'pointer'
          }}
        >
          <PhoneOff size={16} />
          Decline
        </button>

        <button
          onClick={handleAccept}
          style={{
            flex: 1,
            padding: '10px 16px',
            borderRadius: '10px',
            border: 'none',
            background: '#22c55e',
            color: '#ffffff',
            fontWeight: '600',
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(34, 197, 94, 0.3)'
          }}
        >
          <Phone size={16} />
          Accept
        </button>
      </div>
    </div>
  );
};

export default IncomingCallModal;

