import React, { useState, useEffect } from 'react';
import { Music, Play, Pause, Disc, Plus, Radio, Volume2 } from 'lucide-react';
import API from '../../services/api';

const MusicPlayerRoom = ({ group, currentUser, socket }) => {
  const [musicState, setMusicState] = useState(
    group?.musicState || {
      currentTrack: {
        title: 'Campus Synthwave 2026',
        artist: 'PSG Music Club',
        url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
        duration: 372
      },
      isPlaying: false,
      playbackTime: 0
    }
  );

  const [trackTitle, setTrackTitle] = useState('');
  const [trackArtist, setTrackArtist] = useState('');
  const [trackUrl, setTrackUrl] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  useEffect(() => {
    if (group?.musicState) {
      setMusicState(group.musicState);
    }

    if (socket && group?._id) {
      socket.emit('chat:join-room', `group:${group._id}`);

      const handleMusicSync = (state) => {
        if (state) setMusicState(state);
      };

      socket.on('music:state-updated', handleMusicSync);

      return () => {
        socket.off('music:state-updated', handleMusicSync);
      };
    }
  }, [group, socket]);

  const handleTogglePlay = async () => {
    const nextIsPlaying = !musicState.isPlaying;
    const updated = {
      ...musicState,
      isPlaying: nextIsPlaying
    };

    setMusicState(updated);

    try {
      if (group?._id) {
        await API.put(`/groups/${group._id}/music`, {
          title: musicState.currentTrack?.title,
          artist: musicState.currentTrack?.artist,
          url: musicState.currentTrack?.url,
          isPlaying: nextIsPlaying
        });
      }
    } catch (err) {
      console.warn('Error updating music state:', err.message);
    }

    if (socket && group?._id) {
      socket.emit('music:sync-state', {
        groupId: group._id,
        musicState: updated
      });
    }
  };

  const handleShareTrack = async (e) => {
    e.preventDefault();
    if (!trackTitle.trim()) return;

    const newTrack = {
      title: trackTitle.trim(),
      artist: trackArtist.trim() || 'Hive Media',
      url: trackUrl.trim() || 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
      duration: 240
    };

    const updated = {
      currentTrack: newTrack,
      isPlaying: true,
      playbackTime: 0
    };

    setMusicState(updated);

    try {
      if (group?._id) {
        await API.put(`/groups/${group._id}/music`, {
          title: newTrack.title,
          artist: newTrack.artist,
          url: newTrack.url,
          isPlaying: true
        });
      }
    } catch (err) {
      console.warn('Error sharing track:', err.message);
    }

    if (socket && group?._id) {
      socket.emit('music:sync-state', {
        groupId: group._id,
        musicState: updated
      });
    }

    setTrackTitle('');
    setTrackArtist('');
    setTrackUrl('');
    setShowAddForm(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', padding: '20px' }}>
      
      {/* NOW PLAYING CARD */}
      <div className="hive-card" style={{ padding: '24px', display: 'flex', alignItems: 'center', gap: '20px', background: 'var(--bg-canvas)' }}>
        <div style={{
          width: '72px',
          height: '72px',
          borderRadius: '16px',
          background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#ffffff',
          boxShadow: '0 8px 16px rgba(59, 130, 246, 0.25)',
          flexShrink: 0
        }}>
          <Disc size={36} className={musicState.isPlaying ? 'spin-animation' : ''} />
        </div>

        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <Radio size={16} color="var(--text-primary)" />
            <span style={{ fontSize: '0.72rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
              Group Media Lounge ({group?.name || 'Batch Group'})
            </span>
          </div>
          <h3 className="heading-font" style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--text-primary)' }}>
            {musicState.currentTrack?.title || 'No Track Playing'}
          </h3>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            {musicState.currentTrack?.artist || 'Shared by group member'}
          </p>
        </div>

        <button
          onClick={handleTogglePlay}
          className="btn-primary"
          style={{ width: '48px', height: '48px', borderRadius: '50%', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          {musicState.isPlaying ? <Pause size={20} /> : <Play size={20} style={{ marginLeft: '2px' }} />}
        </button>
      </div>

      {/* SHARE TRACK BUTTON & FORM */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h4 className="heading-font" style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)' }}>
          Shared Group Playlist
        </h4>
        <button onClick={() => setShowAddForm(!showAddForm)} className="btn-secondary" style={{ fontSize: '0.82rem', gap: '6px' }}>
          <Plus size={15} />
          <span>{showAddForm ? 'Cancel' : 'Share Track / Link'}</span>
        </button>
      </div>

      {showAddForm && (
        <form onSubmit={handleShareTrack} className="hive-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div>
            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Song / Track Title</label>
            <input
              type="text"
              value={trackTitle}
              onChange={(e) => setTrackTitle(e.target.value)}
              placeholder="e.g. Hackathon Chill Beats"
              className="hive-input"
              required
            />
          </div>

          <div>
            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Artist / Channel</label>
            <input
              type="text"
              value={trackArtist}
              onChange={(e) => setTrackArtist(e.target.value)}
              placeholder="e.g. Lofi Girl / College Band"
              className="hive-input"
            />
          </div>

          <div>
            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Audio MP3 or Stream Link (Optional)</label>
            <input
              type="url"
              value={trackUrl}
              onChange={(e) => setTrackUrl(e.target.value)}
              placeholder="https://..."
              className="hive-input"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '4px' }}>
            <button type="submit" className="btn-primary" style={{ fontSize: '0.82rem' }}>
              Broadcast to Group
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export default MusicPlayerRoom;

