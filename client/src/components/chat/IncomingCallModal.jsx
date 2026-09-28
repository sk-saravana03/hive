import React, { useEffect } from 'react';
import { Phone, PhoneOff, Video, Mic } from 'lucide-react';

const IncomingCallModal = ({ incomingCall, onAccept, onReject }) => {
  if (!incomingCall) return null;

  const { callRoom, caller } = incomingCall;
  const isVideo = callRoom?.roomType === 'direct_video' || callRoom?.roomType === 'group_video';

  // Keyboard accessibility: Enter to accept, Escape to reject
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onReject?.();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        onAccept?.(callRoom);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [callRoom, onAccept, onReject]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="incoming-call-title"
      style={{
        position: 'fixed',
        bottom: '28px',
        right: '28px',
        zIndex: 100000,
        maxWidth: '380px',
        width: 'calc(100vw - 32px)',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-medium)',
        borderRadius: '20px',
        padding: '20px',
        boxShadow: 'var(--shadow-md), 0 20px 40px rgba(0, 0, 0, 0.22)',
        color: 'var(--text-primary)',
        fontFamily: 'var(--font-main)',
        display: 'flex',
        flexDirection: 'column',
        gap: '18px',
        animation: 'hiveCallSlideUp 0.35s cubic-bezier(0.16, 1, 0.3, 1)'
      }}
    >
      <style>{`
        @keyframes hiveCallSlideUp {
          from {
            opacity: 0;
            transform: translateY(24px) scale(0.96);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
        @keyframes pulseRing {
          0% {
            box-shadow: 0 0 0 0 rgba(37, 99, 235, 0.5);
          }
          70% {
            box-shadow: 0 0 0 12px rgba(37, 99, 235, 0);
          }
          100% {
            box-shadow: 0 0 0 0 rgba(37, 99, 235, 0);
          }
        }
        .caller-avatar-pulse {
          animation: pulseRing 1.8s infinite;
        }
      `}</style>

      {/* CALLER PROFILE & STATUS */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
        <div style={{ position: 'relative' }}>
          <img
            src={caller?.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${caller?.fullName || 'Peer'}`}
            alt={caller?.fullName || 'Caller'}
            className="caller-avatar-pulse"
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              objectFit: 'cover',
              border: '2px solid var(--accent-primary)',
              background: 'var(--bg-surface-secondary)'
            }}
          />
          <div
            style={{
              position: 'absolute',
              bottom: 0,
              right: 0,
              width: '18px',
              height: '18px',
              borderRadius: '50%',
              background: isVideo ? '#2563eb' : '#16a34a',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '2px solid var(--bg-surface)'
            }}
          >
            {isVideo ? <Video size={10} color="#ffffff" /> : <Mic size={10} color="#ffffff" />}
          </div>
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            id="incoming-call-title"
            style={{
              fontSize: '1rem',
              fontWeight: '700',
              fontFamily: 'var(--font-heading)',
              color: 'var(--text-primary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}
          >
            {caller?.fullName || 'Campus Member'}
          </div>

          <div
            style={{
              fontSize: '0.8rem',
              color: 'var(--text-secondary)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              marginTop: '2px'
            }}
          >
            {caller?.role && (
              <span
                style={{
                  background: 'var(--accent-light-blue)',
                  color: 'var(--accent-light-blue-text)',
                  fontSize: '0.7rem',
                  fontWeight: '600',
                  padding: '1px 6px',
                  borderRadius: '4px',
                  textTransform: 'capitalize'
                }}
              >
                {caller.role}
              </span>
            )}
            <span>Incoming {isVideo ? 'Video' : 'Audio'} Call...</span>
          </div>
        </div>
      </div>

      {/* ACTION BUTTONS */}
      <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
        <button
          onClick={() => onReject?.()}
          aria-label="Decline incoming call"
          style={{
            flex: 1,
            padding: '10px 16px',
            borderRadius: '24px',
            border: 'none',
            background: '#ef4444',
            color: '#ffffff',
            fontWeight: '600',
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            cursor: 'pointer',
            transition: 'background-color 0.15s ease',
            outline: 'none'
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = '#dc2626')}
          onMouseLeave={(e) => (e.currentTarget.style.background = '#ef4444')}
        >
          <PhoneOff size={16} />
          <span>Decline</span>
        </button>

        <button
          onClick={() => onAccept?.(callRoom)}
          aria-label="Accept incoming call"
          style={{
            flex: 1.2,
            padding: '10px 16px',
            borderRadius: '24px',
            border: 'none',
            background: '#16a34a',
            color: '#ffffff',
            fontWeight: '600',
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            cursor: 'pointer',
            boxShadow: '0 4px 14px rgba(22, 163, 74, 0.35)',
            transition: 'all 0.15s ease',
            outline: 'none'
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = '#15803d')}
          onMouseLeave={(e) => (e.currentTarget.style.background = '#16a34a')}
        >
          {isVideo ? <Video size={16} /> : <Phone size={16} />}
          <span>Accept</span>
        </button>
      </div>
    </div>
  );
};

export default IncomingCallModal;
