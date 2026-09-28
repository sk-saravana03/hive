import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import API from '../../services/api';
import { useNotifications } from '../../context/NotificationContext';
import {
  Calendar,
  Users,
  UserPlus,
  Clock,
  MapPin,
  Sparkles,
  TrendingUp,
  Hash,
  ChevronRight
} from 'lucide-react';

const RightSidebar = ({ user, showToast }) => {
  const navigate = useNavigate();
  const { socket } = useNotifications();

  const [suggestedUsers, setSuggestedUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [followingMap, setFollowingMap] = useState({});

  // Real Database Events (No hardcoded demo data)
  const [events, setEvents] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(true);

  // Real Database Trending Hashtags (No hardcoding)
  const [trendingTags, setTrendingTags] = useState([]);
  const [loadingTrending, setLoadingTrending] = useState(true);

  const firstName = user?.fullName?.split(' ')[0] || 'Member';

  // Fetch Real Trending Hashtags
  useEffect(() => {
    const fetchTrending = async () => {
      try {
        setLoadingTrending(true);
        const res = await API.get('/posts/trending');
        if (res.data?.success && Array.isArray(res.data.tags)) {
          setTrendingTags(res.data.tags.slice(0, 5));
        } else if (res.data?.success && Array.isArray(res.data.trending)) {
          setTrendingTags(res.data.trending.slice(0, 5).map((t) => ({
            tag: t.hashtag || t.canonical,
            count: t.countNum,
            category: t.category
          })));
        } else {
          setTrendingTags([]);
        }
      } catch (err) {
        console.warn('Failed to load trending hashtags:', err.message);
        setTrendingTags([]);
      } finally {
        setLoadingTrending(false);
      }
    };

    fetchTrending();
  }, []);

  // Listen to Real-Time Trending Hashtag Updates via Socket.IO
  useEffect(() => {
    if (!socket) return;

    const handleTrendingUpdated = (data) => {
      if (data?.trending && Array.isArray(data.trending)) {
        setTrendingTags(
          data.trending.slice(0, 5).map((t) => ({
            tag: t.hashtag || t.canonical,
            count: t.countNum,
            category: t.category
          }))
        );
      }
    };

    socket.on('hashtags:trending-updated', handleTrendingUpdated);
    return () => {
      socket.off('hashtags:trending-updated', handleTrendingUpdated);
    };
  }, [socket]);

  // Fetch Real Upcoming Events from Database
  useEffect(() => {
    const fetchEvents = async () => {
      try {
        setLoadingEvents(true);
        const res = await API.get('/events?tab=upcoming&limit=4');
        if (res.data?.success && Array.isArray(res.data.events)) {
          // Sort nearest upcoming first
          const sorted = [...res.data.events].sort(
            (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
          );
          setEvents(sorted.slice(0, 3));
        } else {
          setEvents([]);
        }
      } catch (err) {
        console.warn('Failed to load real upcoming events:', err.message);
        setEvents([]);
      } finally {
        setLoadingEvents(false);
      }
    };

    fetchEvents();
  }, []);

  // Fetch Suggested Users
  useEffect(() => {
    const fetchSuggestions = async () => {
      try {
        setLoadingUsers(true);
        const res = await API.get('/search/suggestions');
        if (res.data?.success && Array.isArray(res.data.suggestedUsers)) {
          const list = res.data.suggestedUsers.slice(0, 3);
          setSuggestedUsers(list);

          const initialFollowing = {};
          list.forEach((u) => {
            const isF = u.followers
              ? u.followers.some((f) => f === user?._id || f._id === user?._id)
              : false;
            initialFollowing[u._id] = isF;
          });
          setFollowingMap(initialFollowing);
        } else {
          setSuggestedUsers([]);
        }
      } catch (err) {
        console.warn('Failed to load suggested users:', err.message);
        setSuggestedUsers([]);
      } finally {
        setLoadingUsers(false);
      }
    };

    fetchSuggestions();
  }, [user]);

  // Handle User Follow Toggle
  const handleToggleFollow = async (targetUserId) => {
    try {
      const res = await API.post(`/users/${targetUserId}/follow`);
      if (res.data?.success) {
        setFollowingMap((prev) => ({
          ...prev,
          [targetUserId]: res.data.isFollowing
        }));
        if (showToast) showToast(res.data.isFollowing ? 'Following user!' : 'Unfollowed user.');
      } else {
        setFollowingMap((prev) => ({ ...prev, [targetUserId]: !prev[targetUserId] }));
      }
    } catch (err) {
      setFollowingMap((prev) => ({ ...prev, [targetUserId]: !prev[targetUserId] }));
    }
  };

  const formatEventDate = (dateStr) => {
    if (!dateStr) return { month: 'TBD', day: '00', time: '' };
    const d = new Date(dateStr);
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const month = months[d.getMonth()] || 'UPC';
    const day = d.getDate();
    const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return { month, day, time };
  };

  return (
    <aside style={{ display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 }}>
      {/* 1. WELCOME HERO CARD */}
      <div>
        <div
          style={{
            position: 'relative',
            height: '130px',
            borderRadius: '16px',
            overflow: 'hidden',
            background: `linear-gradient(to bottom, rgba(0,0,0,0.1), rgba(0,0,0,0.8)), url('https://images.unsplash.com/photo-1541829070764-84a7d30dd3f3?q=80&w=800&auto=format&fit=crop') center/cover no-repeat`,
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
            color: '#ffffff',
            boxShadow: 'var(--shadow-sm)'
          }}
        >
          <span style={{ fontSize: '0.8rem', color: 'rgba(255, 255, 255, 0.85)', fontWeight: '500' }}>
            Welcome back,
          </span>
          <h2 className="heading-font" style={{ fontSize: '1.35rem', fontWeight: '900', color: '#ffffff', lineHeight: 1.1, marginBottom: '4px' }}>
            {firstName}
          </h2>
          <span style={{ fontSize: '0.74rem', color: 'rgba(255, 255, 255, 0.9)' }}>
            Good ideas, better people, brighter campus.
          </span>
        </div>

        {/* Quote subblock */}
        <div
          style={{
            marginTop: '8px',
            padding: '10px 14px',
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle-gray)',
            borderRadius: '12px',
            fontSize: '0.78rem',
            color: 'var(--text-secondary)',
            fontStyle: 'italic'
          }}
        >
          "A small step today leads to a bigger opportunity tomorrow."
        </div>
      </div>

      {/* 2. REAL TRENDING HASHTAGS CARD */}
      <div className="hive-card" style={{ padding: '18px', borderRadius: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <TrendingUp size={16} color="var(--accent-primary, #2563eb)" />
            <h3 className="heading-font" style={{ fontSize: '0.9rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
              Trending on Campus
            </h3>
          </div>
          <button
            onClick={() => navigate('/search')}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--accent-primary, #2563eb)',
              fontSize: '0.76rem',
              fontWeight: '600',
              cursor: 'pointer'
            }}
          >
            Explore
          </button>
        </div>

        {loadingTrending ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {[1, 2, 3].map((n) => (
              <div key={n} className="skeleton-box" style={{ height: '32px', width: '100%', borderRadius: '8px' }} />
            ))}
          </div>
        ) : trendingTags.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '16px 0', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
            No trending topics yet. Add hashtags to your posts!
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {trendingTags.map((item, idx) => {
              const cleanTag = item.tag.startsWith('#') ? item.tag : `#${item.tag}`;
              return (
                <div
                  key={idx}
                  onClick={() => navigate(`/search?q=${encodeURIComponent(cleanTag)}`)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '6px 8px',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    transition: 'background 0.15s ease'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-surface-hover)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div
                      style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '6px',
                        backgroundColor: 'rgba(37, 99, 235, 0.1)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--accent-primary, #2563eb)'
                      }}
                    >
                      <Hash size={13} />
                    </div>
                    <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {cleanTag}
                    </span>
                  </div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {item.count} {item.count === 1 ? 'post' : 'posts'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. REAL UPCOMING EVENTS CARD */}
      <div className="hive-card" style={{ padding: '18px', borderRadius: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Calendar size={16} color="var(--accent-primary, #2563eb)" />
            <h3 className="heading-font" style={{ fontSize: '0.9rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
              Upcoming Events
            </h3>
          </div>
          <button
            onClick={() => navigate('/events')}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--accent-primary, #2563eb)',
              fontSize: '0.76rem',
              fontWeight: '600',
              cursor: 'pointer'
            }}
          >
            View all
          </button>
        </div>

        {loadingEvents ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {[1, 2, 3].map((n) => (
              <div key={n} className="skeleton-box" style={{ height: '42px', width: '100%', borderRadius: '8px' }} />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '16px 0', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
            No upcoming events.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {events.map((evt) => {
              const { month, day, time } = formatEventDate(evt.startDate);

              return (
                <div
                  key={evt._id}
                  onClick={() => navigate('/events')}
                  style={{
                    display: 'flex',
                    gap: '12px',
                    alignItems: 'flex-start',
                    cursor: 'pointer',
                    padding: '4px',
                    borderRadius: '8px',
                    transition: 'background 0.15s ease'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-surface-hover)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  {/* Date Box: e.g. MAR 28 */}
                  <div
                    style={{
                      minWidth: '40px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '2px 0'
                    }}
                  >
                    <span style={{ fontSize: '0.62rem', fontWeight: '800', color: '#ef4444', textTransform: 'uppercase' }}>
                      {month}
                    </span>
                    <span style={{ fontSize: '1rem', fontWeight: '900', color: 'var(--text-primary)', lineHeight: 1 }}>
                      {day}
                    </span>
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {evt.title}
                    </span>
                    {time && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                        <Clock size={11} />
                        <span>{time}</span>
                      </div>
                    )}
                    {evt.location && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '1px' }}>
                        <MapPin size={11} />
                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{evt.location}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. PEOPLE YOU MAY KNOW CARD */}
      <div className="hive-card" style={{ padding: '18px', borderRadius: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <h3 className="heading-font" style={{ fontSize: '0.9rem', fontWeight: '800', color: 'var(--text-primary)' }}>
            People You May Know
          </h3>
          <button
            onClick={() => navigate('/alumni')}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--accent-primary, #2563eb)',
              fontSize: '0.78rem',
              fontWeight: '600',
              cursor: 'pointer'
            }}
          >
            View all
          </button>
        </div>

        {loadingUsers ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {[1, 2, 3].map((n) => (
              <div key={n} className="skeleton-box" style={{ height: '38px', width: '100%', borderRadius: '8px' }} />
            ))}
          </div>
        ) : suggestedUsers.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '12px 0', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
            No suggestions available.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {suggestedUsers.map((u) => {
              const isFollowing = followingMap[u._id];

              return (
                <div key={u._id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <div
                    onClick={() => navigate(`/profile/${u._id}`)}
                    style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', flex: 1, minWidth: 0 }}
                  >
                    <img
                      src={u.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(u.fullName || 'user')}`}
                      alt={u.fullName}
                      style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', border: '1px solid var(--border-medium)' }}
                    />

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {u.fullName}
                      </span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {u.subtitle || u.role || 'Campus Member'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleFollow(u._id)}
                    className="btn-secondary"
                    style={{
                      padding: '4px 14px',
                      fontSize: '0.78rem',
                      height: '30px',
                      color: isFollowing ? 'var(--text-secondary)' : 'var(--accent-primary, #2563eb)',
                      borderColor: isFollowing ? 'var(--border-medium)' : 'var(--btn-secondary-border)'
                    }}
                  >
                    {isFollowing ? 'Following' : 'Follow'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 5. CAMPUS DISCOVERY & INTELLIGENCE CARD */}
      <div
        className="hive-card"
        onClick={() => navigate('/intelligence')}
        style={{
          padding: '16px',
          borderRadius: '16px',
          background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.08) 0%, rgba(168, 85, 247, 0.08) 100%)',
          border: '1px solid rgba(99, 102, 241, 0.2)',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          transition: 'transform 0.15s ease, box-shadow 0.15s ease'
        }}
      >
        <div
          style={{
            width: '36px',
            height: '36px',
            borderRadius: '10px',
            background: 'var(--accent-primary, #2563eb)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            flexShrink: 0
          }}
        >
          <Sparkles size={18} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <span style={{ fontSize: '0.84rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>
            Campus Discovery
          </span>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', display: 'block' }}>
            Personalized mentors, peers & events
          </span>
        </div>
      </div>
    </aside>
  );
};

export default RightSidebar;
