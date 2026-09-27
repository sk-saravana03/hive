import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  RotateCcw,
  RotateCw,
  Settings,
  PictureInPicture,
  AlertCircle,
  RefreshCw,
  Loader2
} from 'lucide-react';
import { resolveMediaUrl } from '../../utils/mediaUtils';

const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

const HiveVideoPlayer = ({
  videoUrl,
  poster = '',
  title = '',
  className = '',
  style = {}
}) => {
  const containerRef = useRef(null);
  const videoRef = useRef(null);
  const controlsTimeoutRef = useRef(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedPercent, setBufferedPercent] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPipActive, setIsPipActive] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);

  // Time format helper
  const formatTime = (secs) => {
    if (isNaN(secs) || secs < 0) return '0:00';
    const hours = Math.floor(secs / 3600);
    const minutes = Math.floor((secs % 3600) / 60);
    const seconds = Math.floor(secs % 60);

    if (hours > 0) {
      return `${hours}:${minutes < 10 ? '0' : ''}${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
    }
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
  };

  // Play / Pause Toggle
  const togglePlay = useCallback(() => {
    if (!videoRef.current) return;
    if (videoRef.current.paused || videoRef.current.ended) {
      videoRef.current.play().catch(() => {});
      setIsPlaying(true);
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  }, []);

  // Seek
  const handleSeek = (e) => {
    const targetTime = parseFloat(e.target.value);
    setCurrentTime(targetTime);
    if (videoRef.current) {
      videoRef.current.currentTime = targetTime;
    }
  };

  // Volume & Mute
  const handleVolumeChange = (e) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    const muted = val === 0;
    setIsMuted(muted);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = muted;
    }
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    videoRef.current.muted = nextMuted;
    if (!nextMuted && volume === 0) {
      setVolume(0.5);
      videoRef.current.volume = 0.5;
    }
  };

  // Speed selector
  const handleSpeedSelect = (rate) => {
    setPlaybackRate(rate);
    if (videoRef.current) {
      videoRef.current.playbackRate = rate;
    }
    setShowSpeedMenu(false);
  };

  // Fullscreen
  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  // Picture in Picture
  const togglePiP = async () => {
    if (!videoRef.current) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        setIsPipActive(false);
      } else if (document.pictureInPictureEnabled && videoRef.current.requestPictureInPicture) {
        await videoRef.current.requestPictureInPicture();
        setIsPipActive(true);
      }
    } catch (pipErr) {
      console.warn('PiP error:', pipErr.message);
    }
  };

  // Skip seconds
  const skipTime = (seconds) => {
    if (!videoRef.current) return;
    const newTime = Math.min(Math.max(0, videoRef.current.currentTime + seconds), duration);
    videoRef.current.currentTime = newTime;
    setCurrentTime(newTime);
  };

  // Retry on error
  const handleRetry = () => {
    setHasError(false);
    setIsLoading(true);
    if (videoRef.current) {
      videoRef.current.load();
      videoRef.current.play().catch(() => {});
    }
  };

  // Mouse activity controls autohide
  const handleMouseMove = () => {
    setShowControls(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => {
      if (isPlaying && !showSpeedMenu) {
        setShowControls(false);
      }
    }, 2500);
  };

  // Fullscreen event listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Update buffer progress
  const updateBuffer = () => {
    if (!videoRef.current) return;
    const v = videoRef.current;
    if (v.buffered.length > 0 && v.duration > 0) {
      const bufferedEnd = v.buffered.end(v.buffered.length - 1);
      setBufferedPercent((bufferedEnd / v.duration) * 100);
    }
  };

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;
  const resolvedUrl = resolveMediaUrl(videoUrl);

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target.tagName === 'INPUT' && e.target.type === 'range') return;
        if (e.key === ' ' || e.key === 'k') {
          e.preventDefault();
          togglePlay();
        } else if (e.key === 'm' || e.key === 'M') {
          e.preventDefault();
          toggleMute();
        } else if (e.key === 'f' || e.key === 'F') {
          e.preventDefault();
          toggleFullscreen();
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          skipTime(5);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          skipTime(-5);
        }
      }}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => isPlaying && !showSpeedMenu && setShowControls(false)}
      onContextMenu={(e) => e.preventDefault()}
      className={`hive-custom-video-player ${className}`}
      style={{
        position: 'relative',
        width: '100%',
        backgroundColor: '#050505',
        borderRadius: isFullscreen ? '0px' : '12px',
        overflow: 'hidden',
        userSelect: 'none',
        outline: 'none',
        aspectRatio: isFullscreen ? 'auto' : '16 / 9',
        maxHeight: isFullscreen ? '100vh' : '480px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        ...style
      }}
    >
      {/* HTML5 VIDEO ELEMENT (NO BROWSER CONTROLS) */}
      <video
        ref={videoRef}
        src={resolvedUrl}
        poster={poster ? resolveMediaUrl(poster) : undefined}
        playsInline
        preload="metadata"
        controls={false}
        controlsList="nodownload"
        disablePictureInPicture={false}
        onTimeUpdate={() => {
          if (videoRef.current) {
            setCurrentTime(videoRef.current.currentTime);
            updateBuffer();
          }
        }}
        onLoadedMetadata={() => {
          if (videoRef.current) {
            setDuration(videoRef.current.duration);
            setIsLoading(false);
            setHasError(false);
          }
        }}
        onWaiting={() => setIsLoading(true)}
        onCanPlay={() => setIsLoading(false)}
        onPlaying={() => {
          setIsPlaying(true);
          setIsLoading(false);
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        onError={() => {
          setIsLoading(false);
          setHasError(true);
        }}
        onClick={togglePlay}
        style={{
          width: '100%',
          height: '100%',
          maxHeight: isFullscreen ? '100vh' : '480px',
          objectFit: 'contain',
          backgroundColor: '#000',
          cursor: 'pointer'
        }}
      />

      {/* CENTER OVERLAY: LOADING SPINNER WITH TEXT */}
      {isLoading && !hasError && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            backgroundColor: 'rgba(0,0,0,0.45)',
            pointerEvents: 'none',
            zIndex: 3
          }}
        >
          <Loader2 size={42} className="animate-spin" color="#3b82f6" />
          <span style={{ color: '#f3f4f6', fontSize: '0.85rem', fontWeight: 600, textShadow: '0 1px 3px rgba(0,0,0,0.8)' }}>
            Loading...
          </span>
        </div>
      )}

      {/* CENTER OVERLAY: ERROR RETRY STATE */}
      {hasError && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px',
            backgroundColor: 'rgba(0,0,0,0.88)',
            zIndex: 4,
            padding: '20px',
            textAlign: 'center'
          }}
        >
          <AlertCircle size={42} color="#ef4444" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ color: '#f3f4f6', fontSize: '0.92rem', fontWeight: 700 }}>
              Unable to play this video.
            </span>
            <span style={{ color: '#9ca3af', fontSize: '0.82rem' }}>
              Try again.
            </span>
          </div>
          <button
            type="button"
            onClick={handleRetry}
            className="btn-primary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 18px',
              fontSize: '0.82rem',
              borderRadius: '8px',
              marginTop: '4px',
              cursor: 'pointer'
            }}
          >
            <RefreshCw size={14} />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* CENTER OVERLAY: LARGE WATERMARK PLAY/PAUSE */}
      {!isPlaying && !isLoading && !hasError && (
        <div
          onClick={togglePlay}
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: '60px',
            height: '60px',
            borderRadius: '50%',
            backgroundColor: 'rgba(37, 99, 235, 0.9)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            cursor: 'pointer',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.6)',
            transition: 'transform 0.15s ease',
            zIndex: 3
          }}
          onMouseEnter={(e) => (e.currentTarget.style.transform = 'translate(-50%, -50%) scale(1.1)')}
          onMouseLeave={(e) => (e.currentTarget.style.transform = 'translate(-50%, -50%) scale(1.0)')}
        >
          <Play size={28} fill="#fff" style={{ marginLeft: '4px' }} />
        </div>
      )}

      {/* TOP TITLE BAR (VISIBLE ON HOVER / FULLSCREEN) */}
      {title && (
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            padding: '12px 16px',
            background: 'linear-gradient(to bottom, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0) 100%)',
            color: '#fff',
            fontSize: '0.85rem',
            fontWeight: 700,
            textShadow: '0 1px 3px rgba(0,0,0,0.9)',
            opacity: showControls ? 1 : 0,
            transition: 'opacity 0.25s ease',
            pointerEvents: 'none',
            zIndex: 3
          }}
        >
          {title}
        </div>
      )}

      {/* CUSTOM BOTTOM CONTROL BAR */}
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          background: 'linear-gradient(to top, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.6) 65%, rgba(0,0,0,0) 100%)',
          padding: '12px 14px 10px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          opacity: showControls || !isPlaying ? 1 : 0,
          transition: 'opacity 0.25s ease',
          zIndex: 3
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* SEEK SCRUBBER WITH BUFFER INDICATOR */}
        <div style={{ position: 'relative', width: '100%', height: '16px', display: 'flex', alignItems: 'center' }}>
          {/* Buffer Bar */}
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: '50%',
              transform: 'translateY(-50%)',
              width: `${bufferedPercent}%`,
              height: '4px',
              backgroundColor: 'rgba(255,255,255,0.25)',
              borderRadius: '2px',
              pointerEvents: 'none'
            }}
          />
          {/* Scrubber Input */}
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.1}
            value={currentTime}
            onChange={handleSeek}
            style={{
              position: 'relative',
              width: '100%',
              height: '4px',
              borderRadius: '2px',
              background: `linear-gradient(to right, #3b82f6 ${progressPercent}%, transparent ${progressPercent}%)`,
              appearance: 'none',
              cursor: 'pointer',
              outline: 'none',
              zIndex: 2
            }}
          />
        </div>

        {/* CONTROLS ROW */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#fff' }}>
          {/* LEFT GROUP: Play, Rewind/Forward, Volume, Time */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {/* Play/Pause */}
            <button
              type="button"
              onClick={togglePlay}
              style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: '2px' }}
              title={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <Pause size={18} fill="#fff" /> : <Play size={18} fill="#fff" />}
            </button>

            {/* Rewind 10s */}
            <button
              type="button"
              onClick={() => skipTime(-10)}
              style={{ background: 'none', border: 'none', color: '#e5e7eb', cursor: 'pointer', padding: '2px' }}
              title="Rewind 10 seconds"
            >
              <RotateCcw size={15} />
            </button>

            {/* Forward 10s */}
            <button
              type="button"
              onClick={() => skipTime(10)}
              style={{ background: 'none', border: 'none', color: '#e5e7eb', cursor: 'pointer', padding: '2px' }}
              title="Forward 10 seconds"
            >
              <RotateCw size={15} />
            </button>

            {/* Volume & Mute */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                onClick={toggleMute}
                style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: '2px' }}
                title={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted || volume === 0 ? <VolumeX size={17} /> : <Volume2 size={17} />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                style={{
                  width: '56px',
                  height: '3px',
                  accentColor: '#3b82f6',
                  cursor: 'pointer'
                }}
              />
            </div>

            {/* Time Display */}
            <span style={{ fontSize: '0.74rem', color: '#d1d5db', fontVariantNumeric: 'tabular-nums' }}>
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          {/* RIGHT GROUP: Speed, PiP, Fullscreen */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', position: 'relative' }}>
            {/* Playback Speed Button & Dropdown */}
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => setShowSpeedMenu(!showSpeedMenu)}
                style={{
                  background: showSpeedMenu ? 'rgba(255,255,255,0.2)' : 'none',
                  border: 'none',
                  color: '#fff',
                  cursor: 'pointer',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  padding: '3px 6px',
                  borderRadius: '4px'
                }}
                title="Playback Speed"
              >
                {playbackRate}x
              </button>

              {showSpeedMenu && (
                <div
                  style={{
                    position: 'absolute',
                    bottom: '28px',
                    right: 0,
                    backgroundColor: '#18181b',
                    border: '1px solid #27272a',
                    borderRadius: '8px',
                    padding: '4px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '2px',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
                    zIndex: 10,
                    minWidth: '70px'
                  }}
                >
                  {PLAYBACK_RATES.map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => handleSpeedSelect(rate)}
                      style={{
                        background: rate === playbackRate ? 'rgba(59, 130, 246, 0.25)' : 'none',
                        border: 'none',
                        color: rate === playbackRate ? '#60a5fa' : '#fff',
                        fontWeight: rate === playbackRate ? 700 : 500,
                        fontSize: '0.72rem',
                        padding: '4px 8px',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        textAlign: 'left'
                      }}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Picture-in-Picture */}
            {document.pictureInPictureEnabled && (
              <button
                type="button"
                onClick={togglePiP}
                style={{ background: 'none', border: 'none', color: isPipActive ? '#60a5fa' : '#e5e7eb', cursor: 'pointer', padding: '2px' }}
                title="Picture in Picture"
              >
                <PictureInPicture size={16} />
              </button>
            )}

            {/* Fullscreen */}
            <button
              type="button"
              onClick={toggleFullscreen}
              style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: '2px' }}
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? <Minimize size={17} /> : <Maximize size={17} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HiveVideoPlayer;
