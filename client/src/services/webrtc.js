// WebRTC Engine for 1-to-1 and Group Voice/Video Calls in Hive

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

export class WebRTCEngine {
  constructor(socket, roomId, localUserId, onRemoteStream, onPeerLeft) {
    this.socket = socket;
    this.roomId = roomId;
    this.localUserId = localUserId;
    this.onRemoteStream = onRemoteStream;
    this.onPeerLeft = onPeerLeft;
    this.peers = new Map(); // targetSocketId -> RTCPeerConnection
    this.localStream = null;
  }

  async getLocalMedia(video = true, audio = true) {
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        video: video ? { width: { ideal: 1280 }, height: { ideal: 720 } } : false,
        audio: audio ? { echoCancellation: true, noiseSuppression: true } : false
      });
      return this.localStream;
    } catch (err) {
      console.warn('Fallback audio-only media access:', err.message);
      this.localStream = await navigator.mediaDevices.getUserMedia({
        video: false,
        audio: true
      });
      return this.localStream;
    }
  }

  createPeerConnection(targetSocketId, isInitiator) {
    if (this.peers.has(targetSocketId)) {
      return this.peers.get(targetSocketId);
    }

    const pc = new RTCPeerConnection(ICE_SERVERS);
    this.peers.set(targetSocketId, pc);

    // Add local tracks to connection
    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream);
      });
    }

    // ICE Candidate handler
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.socket.emit('call:signal', {
          targetSocketId,
          roomId: this.roomId,
          signal: { candidate: event.candidate }
        });
      }
    };

    // Track handler for remote streams
    pc.ontrack = (event) => {
      if (event.streams && event.streams[0] && this.onRemoteStream) {
        this.onRemoteStream(targetSocketId, event.streams[0]);
      }
    };

    if (isInitiator) {
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .then(() => {
          this.socket.emit('call:signal', {
            targetSocketId,
            roomId: this.roomId,
            signal: { sdp: pc.localDescription }
          });
        })
        .catch((err) => console.error('Error creating SDP offer:', err));
    }

    return pc;
  }

  async handleSignal(senderSocketId, signal) {
    let pc = this.peers.get(senderSocketId);

    if (!pc) {
      pc = this.createPeerConnection(senderSocketId, false);
    }

    if (signal.sdp) {
      await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
      if (signal.sdp.type === 'offer') {
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.socket.emit('call:signal', {
          targetSocketId: senderSocketId,
          roomId: this.roomId,
          signal: { sdp: pc.localDescription }
        });
      }
    } else if (signal.candidate) {
      await pc.addIceCandidate(new RTCIceCandidate(signal.candidate)).catch((err) => {
        console.warn('Error adding ICE candidate:', err.message);
      });
    }
  }

  toggleAudio(enable) {
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((t) => (t.enabled = enable));
    }
  }

  toggleVideo(enable) {
    if (this.localStream) {
      this.localStream.getVideoTracks().forEach((t) => (t.enabled = enable));
    }
  }

  cleanup() {
    this.peers.forEach((pc) => pc.close());
    this.peers.clear();
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
  }
}

