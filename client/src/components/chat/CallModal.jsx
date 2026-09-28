import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  Users,
  AlertCircle,
  ShieldCheck
} from 'lucide-react';
import API from '../../services/api';

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

const CallModal = ({ callRoom, currentUser, socket, onClose }) => {
  const isAudioOnly = callRoom?.roomType === 'group_audio' || callRoom?.roomType === 'direct_audio';
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(isAudioOnly);
  const [participants, setParticipants] = useState(callRoom?.participants || []);
  const [remoteStreams, setRemoteStreams] = useState({}); // userId -> MediaStream
  const [mediaError, setMediaError] = useState(null);

  const localStreamRef = useRef(null);
  const peerConnectionsRef = useRef({}); // userId -> RTCPeerConnection
  const localVideoRef = useRef(null);

  // 1. Media Stream Initialization
  useEffect(() => {
    let isMounted = true;

    async function initMedia() {
      try {
        const constraints = {
          audio: true,
          video: !isAudioOnly
        };

        let stream;
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
        } else {
          throw new Error('Media Devices API not supported by browser environment.');
        }

        if (!isMounted) return;

        localStreamRef.current = stream;
        if (localVideoRef.current && !isAudioOnly) {
          localVideoRef.current.srcObject = stream;
        }

        setMediaError(null);
      } catch (err) {
        console.warn('getUserMedia error or fallback:', err.message);
        if (isMounted) {
          setMediaError(err.message || 'Camera/Microphone permission denied or device unavailable.');
        }
      }
    }

    initMedia();

    return () => {
      isMounted = false;
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
        localStreamRef.current = null;
      }
    };
  }, [isAudioOnly]);

  // 2. Peer Connection Factory
  const createPeerConnection = (peerUserId) => {
    if (peerConnectionsRef.current[peerUserId]) {
      return peerConnectionsRef.current[peerUserId];
    }

    const pc = new RTCPeerConnection(ICE_SERVERS);

    // Add local tracks to peer connection
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current);
      });
    }

    // Handle remote track
    pc.ontrack = (event) => {
      const remoteStream = event.streams[0] || new MediaStream([event.track]);
      setRemoteStreams((prev) => ({
        ...prev,
        [peerUserId]: remoteStream
      }));
    };

    // Handle ICE candidates
    pc.onicecandidate = (event) => {
      if (event.candidate && socket && callRoom) {
        socket.emit('webrtc:ice-candidate', {
          roomId: callRoom._id,
          targetUserId: peerUserId,
          candidate: event.candidate
        });
      }
    };

    peerConnectionsRef.current[peerUserId] = pc;
    return pc;
  };

  // 3. Socket Room Join & WebRTC Signaling Handlers
  useEffect(() => {
    if (!callRoom || !socket) return;

    API.get(`/calls/${callRoom._id}`)
      .then((res) => {
        if (res.data.success && res.data.callRoom) {
          setParticipants(res.data.callRoom.participants || []);
        }
      })
      .catch((err) => console.warn('Call room fetch notice:', err.message));

    socket.emit('call:join-room', { roomId: callRoom._id });

    const handlePeerJoined = async (data) => {
      const peerId = data.peerId || data.userId;
      if (!peerId || peerId === currentUser?._id) return;

      if (data.participants) setParticipants(data.participants);

      try {
        const pc = createPeerConnection(peerId);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        socket.emit('webrtc:offer', {
          roomId: callRoom._id,
          targetUserId: peerId,
          offer
        });
      } catch (err) {
        console.error('Error creating offer for peer:', err);
      }
    };

    const handlePeerLeft = (data) => {
      const peerId = data.peerId || data.userId;
      if (peerId) {
        if (peerConnectionsRef.current[peerId]) {
          peerConnectionsRef.current[peerId].close();
          delete peerConnectionsRef.current[peerId];
        }
        setRemoteStreams((prev) => {
          const next = { ...prev };
          delete next[peerId];
          return next;
        });
      }
      if (data.participants) setParticipants(data.participants);
    };

    const handleOffer = async (data) => {
      if (data.senderId === currentUser?._id) return;
      try {
        const pc = createPeerConnection(data.senderId);
        await pc.setRemoteDescription(new RTCSessionDescription(data.offer || data.signal));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        socket.emit('webrtc:answer', {
          roomId: callRoom._id,
          targetUserId: data.senderId,
          targetSocketId: data.senderSocketId,
          answer
        });
      } catch (err) {
        console.error('Error handling offer:', err);
      }
    };

    const handleAnswer = async (data) => {
      if (data.senderId === currentUser?._id) return;
      try {
        const pc = peerConnectionsRef.current[data.senderId];
        if (pc && pc.signalingState !== 'stable') {
          await pc.setRemoteDescription(new RTCSessionDescription(data.answer || data.signal));
        }
      } catch (err) {
        console.error('Error handling answer:', err);
      }
    };

    const handleIceCandidate = async (data) => {
      if (data.senderId === currentUser?._id) return;
      try {
        const pc = peerConnectionsRef.current[data.senderId];
        if (pc && data.candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
        }
      } catch (err) {
        console.error('Error adding ICE candidate:', err);
      }
    };

    const handleMediaStateChanged = (data) => {
      setParticipants((prev) =>
        prev.map((p) => {
          if ((p.user?._id || p.user).toString() === data.userId.toString()) {
            return { ...p, isMuted: data.isMuted, isCameraOff: data.isCameraOff };
          }
          return p;
        })
      );
    };

    socket.on('call:peer-joined', handlePeerJoined);
    socket.on('call:user-joined', handlePeerJoined);
    socket.on('call:peer-left', handlePeerLeft);
    socket.on('call:user-left', handlePeerLeft);
    socket.on('webrtc:offer', handleOffer);
    socket.on('webrtc:answer', handleAnswer);
    socket.on('webrtc:ice-candidate', handleIceCandidate);
    socket.on('call:signal', (data) => {
      if (data.offer || data.signal?.type === 'offer') handleOffer(data);
      else if (data.answer || data.signal?.type === 'answer') handleAnswer(data);
      else if (data.candidate || data.signal?.candidate) handleIceCandidate(data);
    });
    socket.on('call:media-state-changed', handleMediaStateChanged);

    return () => {
      socket.emit('call:leave-room', { roomId: callRoom._id });
      socket.off('call:peer-joined', handlePeerJoined);
      socket.off('call:user-joined', handlePeerJoined);
      socket.off('call:peer-left', handlePeerLeft);
      socket.off('call:user-left', handlePeerLeft);
      socket.off('webrtc:offer', handleOffer);
      socket.off('webrtc:answer', handleAnswer);
      socket.off('webrtc:ice-candidate', handleIceCandidate);
      socket.off('call:signal');
      socket.off('call:media-state-changed', handleMediaStateChanged);

      Object.values(peerConnectionsRef.current).forEach((pc) => pc.close());
      peerConnectionsRef.current = {};
    };
  }, [callRoom, socket, currentUser]);

  // 4. Mute / Camera Control Actions
  const handleToggleMute = () => {
    const nextState = !isMuted;
    setIsMuted(nextState);

    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !nextState;
      });
    }

    if (socket && callRoom) {
      socket.emit('call:toggle-media', {
        roomId: callRoom._id,
        isMuted: nextState,
        isCameraOff
      });
    }
  };

  const handleToggleCamera = () => {
    const nextState = !isCameraOff;
    setIsCameraOff(nextState);

    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((track) => {
        track.enabled = !nextState;
      });
    }

    if (socket && callRoom) {
      socket.emit('call:toggle-media', {
        roomId: callRoom._id,
        isMuted,
        isCameraOff: nextState
      });
    }
  };

  const handleLeaveCall = async () => {
    try {
      if (callRoom) {
        await API.post(`/calls/${callRoom._id}/leave`);
      }
    } catch (err) {
      console.warn('Error leaving call room:', err.message);
    } finally {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      Object.values(peerConnectionsRef.current).forEach((pc) => pc.close());
      peerConnectionsRef.current = {};

      if (onClose) onClose();
    }
  };

  if (!callRoom) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Active Hive Call Session"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        background: 'rgba(10, 14, 26, 0.94)',
        backdropFilter: 'blur(16px)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '24px',
        color: '#ffffff',
        fontFamily: 'var(--font-main)'
      }}
    >
      {/* HEADER BAR */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              padding: '8px 16px',
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <Users size={18} color="var(--accent-primary)" />
            <span style={{ fontSize: '0.92rem', fontWeight: '700', fontFamily: 'var(--font-heading)' }}>
              {callRoom.title || 'Hive Communication Session'}
            </span>
            <span
              style={{
                fontSize: '0.75rem',
                background: 'rgba(37, 99, 235, 0.25)',
                color: '#60a5fa',
                padding: '2px 8px',
                borderRadius: '8px',
                fontWeight: '600'
              }}
            >
              {participants.length} Active
            </span>
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.75rem',
              padding: '6px 12px',
              background: 'rgba(34, 197, 94, 0.15)',
              color: '#4ade80',
              borderRadius: '12px',
              fontWeight: '600',
              border: '1px solid rgba(34, 197, 94, 0.25)'
            }}
          >
            <ShieldCheck size={14} />
            <span>Encrypted WebRTC Mesh Active</span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '0.8rem', color: 'rgba(255, 255, 255, 0.65)' }}>
            Max Capacity: 10 Peers
          </span>
        </div>
      </div>

      {/* MEDIA ERROR BANNER */}
      {mediaError && (
        <div
          style={{
            margin: '12px 0',
            padding: '10px 16px',
            background: 'rgba(239, 68, 68, 0.2)',
            border: '1px solid rgba(239, 68, 68, 0.4)',
            borderRadius: '12px',
            color: '#fca5a5',
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <AlertCircle size={16} />
          <span>{mediaError}</span>
        </div>
      )}

      {/* PARTICIPANTS GRID */}
      <div
        style={{
          flex: 1,
          margin: '20px 0',
          display: 'grid',
          gridTemplateColumns:
            participants.length <= 1
              ? '1fr'
              : participants.length === 2
              ? 'repeat(auto-fit, minmax(320px, 1fr))'
              : 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '16px',
          alignItems: 'center',
          justifyContent: 'center',
          overflowY: 'auto'
        }}
      >
        {participants.map((p, idx) => {
          const pUserId = (p.user?._id || p.user).toString();
          const isMe = pUserId === currentUser?._id?.toString();
          const remoteStream = remoteStreams[pUserId];

          return (
            <div
              key={pUserId || idx}
              style={{
                position: 'relative',
                height: participants.length <= 2 ? '380px' : '260px',
                borderRadius: '18px',
                background: 'rgba(20, 26, 42, 0.85)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                boxShadow: '0 8px 24px rgba(0, 0, 0, 0.4)'
              }}
            >
              {(isMe && isCameraOff) || (!isMe && (p.isCameraOff || !remoteStream)) ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '14px' }}>
                  <img
                    src={p.avatar || currentUser?.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${p.name || 'Peer'}`}
                    alt={p.name}
                    style={{
                      width: '80px',
                      height: '80px',
                      borderRadius: '50%',
                      objectFit: 'cover',
                      border: '3px solid var(--accent-primary)',
                      background: 'rgba(255, 255, 255, 0.05)'
                    }}
                  />
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '0.96rem', fontWeight: '700', color: '#f8fafc' }}>
                      {p.name || (isMe ? currentUser?.fullName : 'Campus Member')}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '2px' }}>
                      {isMe ? 'You' : 'Connected Peer'}
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{ width: '100%', height: '100%', background: '#090d16', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <video
                    ref={(el) => {
                      if (isMe) {
                        localVideoRef.current = el;
                        if (el && localStreamRef.current) el.srcObject = localStreamRef.current;
                      } else if (el && remoteStream) {
                        el.srcObject = remoteStream;
                      }
                    }}
                    autoPlay
                    playsInline
                    muted={isMe}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                </div>
              )}

              {/* NAME BADGE */}
              <div
                style={{
                  position: 'absolute',
                  bottom: '14px',
                  left: '14px',
                  background: 'rgba(0, 0, 0, 0.65)',
                  backdropFilter: 'blur(8px)',
                  padding: '6px 12px',
                  borderRadius: '10px',
                  fontSize: '0.8rem',
                  fontWeight: '600',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                <span>{p.name || (isMe ? `${currentUser?.fullName} (You)` : 'Member')}</span>
                {p.isMuted && <MicOff size={14} color="#ef4444" />}
              </div>
            </div>
          );
        })}
      </div>

      {/* CONTROLS BAR */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          gap: '18px',
          padding: '12px 24px',
          background: 'rgba(255, 255, 255, 0.06)',
          backdropFilter: 'blur(12px)',
          borderRadius: '24px',
          width: 'fit-content',
          margin: '0 auto',
          border: '1px solid rgba(255, 255, 255, 0.1)'
        }}
      >
        <button
          onClick={handleToggleMute}
          aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
          style={{
            width: '48px',
            height: '48px',
            borderRadius: '50%',
            border: 'none',
            background: isMuted ? '#ef4444' : 'rgba(255, 255, 255, 0.15)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transition: 'all 0.15s ease'
          }}
          title={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
        >
          {isMuted ? <MicOff size={20} /> : <Mic size={20} />}
        </button>

        <button
          onClick={handleToggleCamera}
          aria-label={isCameraOff ? 'Turn camera on' : 'Turn camera off'}
          style={{
            width: '48px',
            height: '48px',
            borderRadius: '50%',
            border: 'none',
            background: isCameraOff ? '#ef4444' : 'rgba(255, 255, 255, 0.15)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transition: 'all 0.15s ease'
          }}
          title={isCameraOff ? 'Turn Camera On' : 'Turn Camera Off'}
        >
          {isCameraOff ? <VideoOff size={20} /> : <Video size={20} />}
        </button>

        <button
          onClick={handleLeaveCall}
          aria-label="Leave call session"
          style={{
            width: '56px',
            height: '56px',
            borderRadius: '50%',
            border: 'none',
            background: '#dc2626',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            boxShadow: '0 6px 20px rgba(220, 38, 38, 0.45)',
            transition: 'all 0.15s ease'
          }}
          title="Leave Call"
        >
          <PhoneOff size={24} />
        </button>
      </div>
    </div>
  );
};

export default CallModal;
