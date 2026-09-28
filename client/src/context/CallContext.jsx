import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { useNotifications } from './NotificationContext';
import API from '../services/api';
import IncomingCallModal from '../components/chat/IncomingCallModal';
import CallModal from '../components/chat/CallModal';

const CallContext = createContext();

export const useCall = () => {
  const context = useContext(CallContext);
  if (!context) {
    throw new Error('useCall must be used within a CallProvider');
  }
  return context;
};

export const CallProvider = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const { socket } = useNotifications();

  const [incomingCall, setIncomingCall] = useState(null);
  const [activeCallRoom, setActiveCallRoom] = useState(null);
  const [callStatus, setCallStatus] = useState('idle'); // 'idle' | 'calling' | 'ringing' | 'connected' | 'ended'

  const audioCtxRef = useRef(null);
  const ringIntervalRef = useRef(null);
  const activeCallRoomRef = useRef(activeCallRoom);
  activeCallRoomRef.current = activeCallRoom;

  // Gentle synthesizer ringtone using Web Audio API (no external asset dependency)
  const startRingtone = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume();
      }

      const playChime = () => {
        if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') return;
        const now = audioCtxRef.current.currentTime;
        const osc1 = audioCtxRef.current.createOscillator();
        const osc2 = audioCtxRef.current.createOscillator();
        const gain = audioCtxRef.current.createGain();

        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(523.25, now); // C5
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(659.25, now); // E5

        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(audioCtxRef.current.destination);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 1.1);
        osc2.stop(now + 1.1);
      };

      playChime();
      if (!ringIntervalRef.current) {
        ringIntervalRef.current = setInterval(playChime, 2400);
      }
    } catch (e) {
      console.warn('Web Audio ringtone initialization notice:', e);
    }
  }, []);

  const stopRingtone = useCallback(() => {
    if (ringIntervalRef.current) {
      clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
  }, []);

  // Show Native OS / Browser Notification if tab is hidden
  const triggerBrowserNotification = useCallback((callData) => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission === 'granted' && document.hidden) {
      try {
        const callerName = callData.caller?.fullName || 'Campus Peer';
        const isVideo = callData.callRoom?.roomType?.includes('video');
        const notif = new Notification('Hive — Incoming Call', {
          body: `${callerName} is calling you (${isVideo ? 'Video' : 'Audio'})...`,
          icon: callData.caller?.avatarUrl || '/favicon.ico',
          tag: 'hive-call-' + (callData.callRoom?._id || Date.now()),
          renotify: true
        });
        notif.onclick = () => {
          window.focus();
          notif.close();
        };
      } catch (err) {
        console.warn('Browser notification error:', err);
      }
    }
  }, []);

  // Request browser notification permission politely if not yet determined
  const requestCallNotificationPermission = useCallback(async () => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        try {
          await Notification.requestPermission();
        } catch (e) {}
      }
    }
  }, []);

  // Accept incoming call
  const acceptCall = useCallback(async (roomId) => {
    stopRingtone();
    try {
      const res = await API.post(`/calls/${roomId}/accept`);
      if (res.data?.success && res.data.callRoom) {
        setActiveCallRoom(res.data.callRoom);
        setIncomingCall(null);
        setCallStatus('connected');
        return { success: true, callRoom: res.data.callRoom };
      }
    } catch (err) {
      console.error('Error accepting call:', err);
      setIncomingCall(null);
      setCallStatus('idle');
      return { success: false, message: err.response?.data?.message || err.message };
    }
  }, [stopRingtone]);

  // Decline incoming call
  const declineCall = useCallback(async (roomId) => {
    stopRingtone();
    setIncomingCall(null);
    setCallStatus('idle');
    try {
      await API.post(`/calls/${roomId}/reject`);
    } catch (err) {
      console.warn('Error rejecting call:', err.message);
    }
  }, [stopRingtone]);

  // Start outgoing call
  const startCall = useCallback(async ({ recipientId, conversationId, groupId, roomType = 'direct_video', title }) => {
    requestCallNotificationPermission();
    try {
      setCallStatus('calling');
      const payload = {
        recipientId,
        conversationId,
        groupId,
        roomType,
        title
      };
      const res = await API.post('/calls/initiate', payload);
      if (res.data?.success && res.data.callRoom) {
        setActiveCallRoom(res.data.callRoom);
        setCallStatus('ringing');
        return { success: true, callRoom: res.data.callRoom };
      }
      setCallStatus('idle');
      return { success: false, message: 'Could not initiate call' };
    } catch (err) {
      setCallStatus('idle');
      console.error('Error initiating call:', err);
      return { success: false, message: err.response?.data?.message || err.message };
    }
  }, [requestCallNotificationPermission]);

  // End active call
  const endCall = useCallback(() => {
    stopRingtone();
    setActiveCallRoom(null);
    setIncomingCall(null);
    setCallStatus('idle');
  }, [stopRingtone]);

  // Socket event binding for global incoming call listener
  useEffect(() => {
    if (!socket || !isAuthenticated) return;

    const handleIncomingCall = (data) => {
      console.log('📞 Global Call Listener: Incoming call received:', data);
      // Multiple call protection: If user is already in active call, auto-reject with busy
      if (activeCallRoomRef.current) {
        console.log('⚠️ Busy: User already in call. Rejecting incoming call...');
        if (data.callRoom?._id) {
          API.post(`/calls/${data.callRoom._id}/reject`).catch(() => {});
        }
        return;
      }

      setIncomingCall(data);
      setCallStatus('ringing');
      startRingtone();
      triggerBrowserNotification(data);
    };

    const handleCallCancelled = (data) => {
      console.log('📞 Call cancelled by caller:', data);
      stopRingtone();
      setIncomingCall((prev) => {
        if (!prev) return null;
        if (!data?.roomId || prev.callRoom?._id === data.roomId) {
          return null;
        }
        return prev;
      });
      setCallStatus((prev) => (prev === 'ringing' ? 'idle' : prev));
    };

    const handleCallRejected = (data) => {
      console.log('📞 Call rejected:', data);
      stopRingtone();
      setIncomingCall((prev) => {
        if (!prev) return null;
        if (!data?.roomId || prev.callRoom?._id === data.roomId) {
          return null;
        }
        return prev;
      });
      setActiveCallRoom((prev) => {
        if (!prev) return null;
        if (!data?.roomId || prev._id === data.roomId) {
          return null;
        }
        return prev;
      });
      setCallStatus('idle');
    };

    const handleCallAccepted = (data) => {
      console.log('📞 Call accepted:', data);
      stopRingtone();
      setIncomingCall(null);
      if (data?.callRoom) {
        setActiveCallRoom(data.callRoom);
        setCallStatus('connected');
      }
    };

    socket.on('call:incoming', handleIncomingCall);
    socket.on('call:cancelled', handleCallCancelled);
    socket.on('call:rejected', handleCallRejected);
    socket.on('call:accepted', handleCallAccepted);

    return () => {
      socket.off('call:incoming', handleIncomingCall);
      socket.off('call:cancelled', handleCallCancelled);
      socket.off('call:rejected', handleCallRejected);
      socket.off('call:accepted', handleCallAccepted);
      stopRingtone();
    };
  }, [socket, isAuthenticated, startRingtone, stopRingtone, triggerBrowserNotification]);

  return (
    <CallContext.Provider
      value={{
        incomingCall,
        activeCallRoom,
        callStatus,
        startCall,
        acceptCall,
        declineCall,
        endCall,
        requestCallNotificationPermission
      }}
    >
      {children}

      {/* Global Incoming Call Overlay — Mounted at Root Level */}
      {incomingCall && (
        <IncomingCallModal
          incomingCall={incomingCall}
          onAccept={(room) => acceptCall(room._id || incomingCall.callRoom._id)}
          onReject={() => declineCall(incomingCall.callRoom._id)}
        />
      )}

      {/* Global Active WebRTC Video / Audio Call Modal */}
      {activeCallRoom && (
        <CallModal
          callRoom={activeCallRoom}
          currentUser={user}
          socket={socket}
          onClose={endCall}
        />
      )}
    </CallContext.Provider>
  );
};
