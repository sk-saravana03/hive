import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  MapPin,
  Users,
  Plus,
  Filter,
  Search,
  CheckCircle,
  XCircle,
  Video,
  Globe,
  Tag,
  Building,
  UserCheck,
  Edit,
  Trash2,
  ExternalLink,
  ChevronRight,
  Info,
  CalendarDays,
  Sparkles
} from 'lucide-react';
import API from '../services/api';

const EVENT_TYPES = [
  { value: 'all', label: 'All Types' },
  { value: 'workshop', label: 'Workshop' },
  { value: 'seminar', label: 'Seminar' },
  { value: 'hackathon', label: 'Hackathon' },
  { value: 'cultural', label: 'Cultural' },
  { value: 'sports', label: 'Sports' },
  { value: 'webinar', label: 'Webinar' },
  { value: 'conference', label: 'Conference' },
  { value: 'other', label: 'Other' }
];

const TABS = [
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'today', label: 'Today' },
  { id: 'past', label: 'Past' },
  { id: 'my_registered', label: 'My Registrations' },
  { id: 'my_organized', label: 'My Events' }
];

export default function EventsPage() {
  const [activeTab, setActiveTab] = useState('upcoming');
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedType, setSelectedType] = useState('all');

  // Modals state
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showAttendeesModal, setShowAttendeesModal] = useState(false);
  const [attendees, setAttendees] = useState([]);
  const [attendeesLoading, setAttendeesLoading] = useState(false);
  const [userRegistration, setUserRegistration] = useState(null);
  const [canManageSelected, setCanManageSelected] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    eventType: 'workshop',
    startDate: '',
    endDate: '',
    location: '',
    isOnline: false,
    meetingUrl: '',
    organizer: '',
    capacity: 0,
    registrationDeadline: '',
    visibility: 'institution'
  });
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [rsvpLoadingId, setRsvpLoadingId] = useState(null);

  useEffect(() => {
    fetchEvents();
  }, [activeTab, selectedType]);

  const fetchEvents = async () => {
    setLoading(true);
    try {
      const res = await API.get('/events', {
        params: {
          tab: activeTab,
          eventType: selectedType !== 'all' ? selectedType : undefined,
          search: search || undefined
        }
      });
      if (res.data.success) {
        setEvents(res.data.events || []);
      }
    } catch (err) {
      console.error('Error loading events:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchEvents();
  };

  const handleOpenDetail = async (eventId) => {
    try {
      const res = await API.get(`/events/${eventId}`);
      if (res.data.success) {
        setSelectedEvent(res.data.event);
        setUserRegistration(res.data.userRegistration);
        setCanManageSelected(res.data.canManage);
      }
    } catch (err) {
      console.error('Error fetching event details:', err);
    }
  };

  const handleQuickRegister = async (eventId, e) => {
    if (e) e.stopPropagation();
    setRsvpLoadingId(eventId);
    try {
      const res = await API.post(`/events/${eventId}/register`);
      if (res.data.success) {
        setEvents((prev) =>
          prev.map((ev) =>
            ev._id === eventId
              ? { ...ev, isRegistered: true, attendeesCount: (ev.attendeesCount || 0) + 1 }
              : ev
          )
        );
        if (selectedEvent && selectedEvent._id === eventId) {
          setUserRegistration({ isRegistered: true, status: 'registered' });
          setSelectedEvent((prev) => ({ ...prev, attendeesCount: (prev.attendeesCount || 0) + 1 }));
        }
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to register');
    } finally {
      setRsvpLoadingId(null);
    }
  };

  const handleQuickCancelRegistration = async (eventId, e) => {
    if (e) e.stopPropagation();
    setRsvpLoadingId(eventId);
    try {
      const res = await API.post(`/events/${eventId}/cancel-registration`);
      if (res.data.success) {
        setEvents((prev) =>
          prev.map((ev) =>
            ev._id === eventId
              ? { ...ev, isRegistered: false, attendeesCount: Math.max(0, (ev.attendeesCount || 1) - 1) }
              : ev
          )
        );
        if (selectedEvent && selectedEvent._id === eventId) {
          setUserRegistration({ isRegistered: false, status: 'cancelled' });
          setSelectedEvent((prev) => ({
            ...prev,
            attendeesCount: Math.max(0, (prev.attendeesCount || 1) - 1)
          }));
        }
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to cancel registration');
    } finally {
      setRsvpLoadingId(null);
    }
  };

  const handleFetchAttendees = async (eventId) => {
    setAttendeesLoading(true);
    setShowAttendeesModal(true);
    try {
      const res = await API.get(`/events/${eventId}/registrations`);
      if (res.data.success) {
        setAttendees(res.data.registrations || []);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Access denied to registrations list.');
      setShowAttendeesModal(false);
    } finally {
      setAttendeesLoading(false);
    }
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!formData.title || !formData.description || !formData.startDate || !formData.endDate || !formData.location) {
      setFormError('Please fill in all required fields.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await API.post('/events', formData);
      if (res.data.success) {
        setShowCreateModal(false);
        setFormData({
          title: '',
          description: '',
          eventType: 'workshop',
          startDate: '',
          endDate: '',
          location: '',
          isOnline: false,
          meetingUrl: '',
          organizer: '',
          capacity: 0,
          registrationDeadline: '',
          visibility: 'institution'
        });
        fetchEvents();
      }
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to create event');
    } finally {
      setSubmitting(false);
    }
  };

  const formatEventDate = (dateStr) => {
    if (!dateStr) return { month: 'TBD', day: '00', time: '', year: '' };
    const d = new Date(dateStr);
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    return {
      month: months[d.getMonth()] || 'UPC',
      day: String(d.getDate()).padStart(2, '0'),
      year: d.getFullYear(),
      time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* 1. Header Banner */}
      <div
        className="hive-card"
        style={{
          padding: '28px',
          borderRadius: '20px',
          background: 'linear-gradient(135deg, rgba(37,99,235,0.12) 0%, rgba(124,58,237,0.12) 100%)',
          border: '1px solid var(--border-subtle-gray)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px'
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '12px',
                background: 'var(--accent-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#ffffff'
              }}
            >
              <Calendar size={22} />
            </div>
            <h1 className="heading-font" style={{ fontSize: '1.6rem', fontWeight: 900, color: 'var(--text-primary)', margin: 0 }}>
              Campus Events & Workshops
            </h1>
          </div>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', margin: 0, maxWidth: '640px', lineHeight: 1.5 }}>
            Discover and participate in workshops, hackathons, academic seminars, sports meets, and club activities across Hive.
          </p>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="hive-btn-primary"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 20px',
            borderRadius: '12px',
            fontSize: '0.88rem',
            fontWeight: 700,
            cursor: 'pointer'
          }}
        >
          <Plus size={18} /> Host an Event
        </button>
      </div>

      {/* 2. Navigation Tabs & Search Controls */}
      <div
        className="hive-card"
        style={{
          padding: '16px 20px',
          borderRadius: '16px',
          border: '1px solid var(--border-subtle-gray)'
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '14px',
            paddingBottom: '14px',
            borderBottom: '1px solid var(--border-subtle-gray)'
          }}
        >
          {/* Tab Selection */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '10px',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    border: isActive ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle-gray)',
                    background: isActive ? 'var(--accent-primary)' : 'var(--bg-surface)',
                    color: isActive ? '#ffffff' : 'var(--text-secondary)'
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Event Type Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Filter size={15} color="var(--text-muted)" />
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle-gray)',
                color: 'var(--text-primary)',
                fontSize: '0.84rem',
                borderRadius: '10px',
                padding: '7px 12px',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              {EVENT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Search Bar */}
        <form onSubmit={handleSearchSubmit} style={{ position: 'relative', marginTop: '14px' }}>
          <Search
            size={16}
            style={{
              position: 'absolute',
              left: '14px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)'
            }}
          />
          <input
            type="text"
            placeholder="Search events by title, organizer, location, or department..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: '100%',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle-gray)',
              borderRadius: '12px',
              padding: '10px 90px 10px 42px',
              fontSize: '0.88rem',
              color: 'var(--text-primary)',
              outline: 'none',
              boxSizing: 'border-box'
            }}
          />
          <button
            type="submit"
            style={{
              position: 'absolute',
              right: '6px',
              top: '50%',
              transform: 'translateY(-50%)',
              background: 'var(--accent-primary)',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              padding: '6px 14px',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            Search
          </button>
        </form>
      </div>

      {/* 3. Events Grid */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 0' }}>
          <div
            className="animate-spin"
            style={{
              width: '36px',
              height: '36px',
              border: '3px solid var(--accent-primary)',
              borderTopColor: 'transparent',
              borderRadius: '50%',
              margin: '0 auto'
            }}
          />
          <p style={{ marginTop: '14px', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            Loading campus events...
          </p>
        </div>
      ) : events.length === 0 ? (
        <div
          className="hive-card"
          style={{
            padding: '50px 20px',
            textAlign: 'center',
            borderRadius: '16px',
            border: '1px solid var(--border-subtle-gray)'
          }}
        >
          <CalendarDays size={48} color="var(--text-muted)" style={{ margin: '0 auto 12px auto' }} />
          <h3 className="heading-font" style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
            No events found
          </h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', margin: 0 }}>
            {activeTab === 'today'
              ? 'No campus events scheduled for today. Check upcoming events!'
              : activeTab === 'my_registered'
              ? 'You have not registered for any events yet. Explore upcoming workshops and hackathons!'
              : 'There are no events matching your selected criteria right now.'}
          </p>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
            gap: '20px'
          }}
        >
          {events.map((event) => {
            const dateInfo = formatEventDate(event.startDate);
            const isRegistered = !!event.isRegistered;
            const isPast = activeTab === 'past' || (event.endDate && new Date(event.endDate) < new Date());

            return (
              <div
                key={event._id}
                className="hive-card"
                style={{
                  borderRadius: '16px',
                  border: '1px solid var(--border-subtle-gray)',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  boxShadow: 'var(--shadow-sm)',
                  transition: 'transform 0.15s ease, box-shadow 0.15s ease'
                }}
              >
                <div>
                  {/* Event Banner */}
                  <div
                    style={{
                      height: '130px',
                      background: event.coverImage
                        ? `linear-gradient(to bottom, rgba(0,0,0,0.2), rgba(0,0,0,0.75)), url(${event.coverImage}) center/cover no-repeat`
                        : `linear-gradient(135deg, #1e3a8a 0%, #312e81 50%, #4c1d95 100%)`,
                      padding: '14px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      position: 'relative'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span
                        style={{
                          background: 'rgba(37, 99, 235, 0.9)',
                          backdropFilter: 'blur(4px)',
                          color: '#ffffff',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.5px',
                          padding: '4px 10px',
                          borderRadius: '8px'
                        }}
                      >
                        {event.eventType || 'Event'}
                      </span>

                      {event.isOnline && (
                        <span
                          style={{
                            background: 'rgba(16, 185, 129, 0.9)',
                            backdropFilter: 'blur(4px)',
                            color: '#ffffff',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            padding: '4px 8px',
                            borderRadius: '8px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                        >
                          <Video size={12} /> Virtual
                        </span>
                      )}
                    </div>

                    {/* Date Pill inside Banner */}
                    <div
                      style={{
                        background: 'rgba(0, 0, 0, 0.75)',
                        backdropFilter: 'blur(6px)',
                        padding: '6px 10px',
                        borderRadius: '8px',
                        border: '1px solid rgba(255, 255, 255, 0.15)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        color: '#ffffff',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        width: 'max-content'
                      }}
                    >
                      <Clock size={13} color="#60a5fa" />
                      <span>
                        {dateInfo.month} {dateInfo.day} • {dateInfo.time}
                      </span>
                    </div>
                  </div>

                  {/* Body Content */}
                  <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <h3
                      className="heading-font"
                      onClick={() => handleOpenDetail(event._id)}
                      style={{
                        fontSize: '1.05rem',
                        fontWeight: 800,
                        color: 'var(--text-primary)',
                        margin: 0,
                        cursor: 'pointer',
                        lineHeight: 1.3
                      }}
                    >
                      {event.title}
                    </h3>

                    <p
                      style={{
                        fontSize: '0.8rem',
                        color: 'var(--text-secondary)',
                        margin: 0,
                        lineHeight: 1.45,
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden'
                      }}
                    >
                      {event.description}
                    </p>

                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                        paddingTop: '8px',
                        borderTop: '1px solid var(--border-subtle-gray)',
                        fontSize: '0.78rem',
                        color: 'var(--text-secondary)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <MapPin size={13} color="var(--text-muted)" />
                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {event.location}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Users size={13} color="var(--text-muted)" />
                        <span>
                          {event.attendeesCount || 0}{' '}
                          {event.capacity > 0 ? `/ ${event.capacity}` : ''} Registered
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Building size={13} color="var(--text-muted)" />
                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          Hosted by {event.organizer || event.createdBy?.fullName || 'Campus Organization'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer Actions */}
                <div
                  style={{
                    padding: '12px 16px',
                    borderTop: '1px solid var(--border-subtle-gray)',
                    background: 'var(--bg-surface-hover)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px'
                  }}
                >
                  {/* RSVP / Interested Button */}
                  {!isPast && (
                    isRegistered ? (
                      <button
                        onClick={(e) => handleQuickCancelRegistration(event._id, e)}
                        disabled={rsvpLoadingId === event._id}
                        style={{
                          background: 'rgba(16, 185, 129, 0.12)',
                          color: '#10b981',
                          border: '1px solid rgba(16, 185, 129, 0.3)',
                          borderRadius: '8px',
                          padding: '6px 12px',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px'
                        }}
                      >
                        <CheckCircle size={14} /> Registered
                      </button>
                    ) : (
                      <button
                        onClick={(e) => handleQuickRegister(event._id, e)}
                        disabled={rsvpLoadingId === event._id}
                        style={{
                          background: 'var(--accent-primary)',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '8px',
                          padding: '6px 12px',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        {rsvpLoadingId === event._id ? 'Saving...' : 'Interested / RSVP'}
                      </button>
                    )
                  )}

                  <button
                    onClick={() => handleOpenDetail(event._id)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--accent-primary)',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      marginLeft: 'auto'
                    }}
                  >
                    View Details <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. Event Detail Modal */}
      {selectedEvent && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100,
            backgroundColor: 'rgba(0,0,0,0.7)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <div
            className="hive-card"
            style={{
              maxWidth: '620px',
              width: '100%',
              borderRadius: '20px',
              border: '1px solid var(--border-subtle-gray)',
              padding: '24px',
              position: 'relative',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: 'var(--shadow-md)',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px'
            }}
          >
            <button
              onClick={() => setSelectedEvent(null)}
              style={{
                position: 'absolute',
                top: '16px',
                right: '16px',
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer'
              }}
            >
              <XCircle size={22} />
            </button>

            <div>
              <span
                style={{
                  background: 'rgba(37, 99, 235, 0.1)',
                  color: 'var(--accent-primary)',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  padding: '4px 10px',
                  borderRadius: '6px'
                }}
              >
                {selectedEvent.eventType || 'Campus Event'}
              </span>
              <h2 className="heading-font" style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)', margin: '8px 0 4px 0' }}>
                {selectedEvent.title}
              </h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0 }}>
                Organized by <strong style={{ color: 'var(--text-primary)' }}>{selectedEvent.organizer}</strong>
              </p>
            </div>

            {/* Schedule & Location Box */}
            <div
              style={{
                background: 'var(--bg-surface-hover)',
                border: '1px solid var(--border-subtle-gray)',
                borderRadius: '12px',
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                fontSize: '0.84rem',
                color: 'var(--text-primary)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Calendar size={15} color="var(--accent-primary)" />
                <span>
                  {new Date(selectedEvent.startDate).toLocaleString()} — {new Date(selectedEvent.endDate).toLocaleString()}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <MapPin size={15} color="#10b981" />
                <span>{selectedEvent.location} {selectedEvent.isOnline ? '(Virtual Event)' : ''}</span>
              </div>
              {selectedEvent.isOnline && selectedEvent.meetingUrl && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Video size={15} color="#8b5cf6" />
                  <a
                    href={selectedEvent.meetingUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: 'var(--accent-primary)', textDecoration: 'underline' }}
                  >
                    Join Online Meeting
                  </a>
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Users size={15} color="#f59e0b" />
                <span>
                  {selectedEvent.attendeesCount || 0} Registered{' '}
                  {selectedEvent.capacity > 0 ? `(Capacity: ${selectedEvent.capacity})` : '(Unlimited capacity)'}
                </span>
              </div>
            </div>

            {/* Description */}
            <div>
              <h4 style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                Event Description
              </h4>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0, whiteSpace: 'pre-line' }}>
                {selectedEvent.description}
              </p>
            </div>

            {/* Action Bar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingTop: '16px',
                borderTop: '1px solid var(--border-subtle-gray)',
                flexWrap: 'wrap',
                gap: '10px'
              }}
            >
              {userRegistration?.isRegistered ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#10b981', fontWeight: 700, fontSize: '0.84rem' }}>
                    <CheckCircle size={16} /> You are Registered!
                  </span>
                  <button
                    onClick={() => handleQuickCancelRegistration(selectedEvent._id)}
                    disabled={rsvpLoadingId === selectedEvent._id}
                    style={{
                      background: 'rgba(239, 68, 68, 0.1)',
                      color: '#ef4444',
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                      borderRadius: '8px',
                      padding: '6px 12px',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Cancel RSVP
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => handleQuickRegister(selectedEvent._id)}
                  disabled={rsvpLoadingId === selectedEvent._id || selectedEvent.status !== 'published'}
                  style={{
                    background: 'var(--accent-primary)',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '10px',
                    padding: '8px 18px',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {rsvpLoadingId === selectedEvent._id ? 'Processing...' : 'Register / RSVP Now'}
                </button>
              )}

              {canManageSelected && (
                <button
                  onClick={() => handleFetchAttendees(selectedEvent._id)}
                  style={{
                    background: 'var(--bg-surface-hover)',
                    border: '1px solid var(--border-subtle-gray)',
                    color: 'var(--text-primary)',
                    borderRadius: '8px',
                    padding: '6px 12px',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <UserCheck size={14} color="var(--accent-primary)" /> View Attendees
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5. Attendees List Modal */}
      {showAttendeesModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 110,
            backgroundColor: 'rgba(0,0,0,0.7)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <div
            className="hive-card"
            style={{
              maxWidth: '520px',
              width: '100%',
              borderRadius: '20px',
              border: '1px solid var(--border-subtle-gray)',
              padding: '20px',
              maxHeight: '80vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: 'var(--shadow-md)'
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingBottom: '12px',
                borderBottom: '1px solid var(--border-subtle-gray)'
              }}
            >
              <h3 className="heading-font" style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Users size={18} color="var(--accent-primary)" /> Registered Attendees ({attendees.length})
              </h3>
              <button
                onClick={() => setShowAttendeesModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <XCircle size={20} />
              </button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {attendeesLoading ? (
                <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '20px 0' }}>Loading attendees...</p>
              ) : attendees.length === 0 ? (
                <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '20px 0' }}>No registrations recorded yet.</p>
              ) : (
                attendees.map((reg) => (
                  <div
                    key={reg._id}
                    style={{
                      padding: '10px 14px',
                      borderRadius: '10px',
                      background: 'var(--bg-surface-hover)',
                      border: '1px solid var(--border-subtle-gray)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                        {reg.user?.fullName}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        {reg.user?.email} • {reg.user?.role} ({reg.user?.department || 'General'})
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        padding: '3px 8px',
                        borderRadius: '6px',
                        background: 'rgba(16, 185, 129, 0.1)',
                        color: '#10b981',
                        border: '1px solid rgba(16, 185, 129, 0.25)'
                      }}
                    >
                      {reg.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 6. Host Event Modal */}
      {showCreateModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 110,
            backgroundColor: 'rgba(0,0,0,0.7)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <div
            className="hive-card"
            style={{
              maxWidth: '580px',
              width: '100%',
              borderRadius: '20px',
              border: '1px solid var(--border-subtle-gray)',
              padding: '24px',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: 'var(--shadow-md)',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px'
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingBottom: '12px',
                borderBottom: '1px solid var(--border-subtle-gray)'
              }}
            >
              <h2 className="heading-font" style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Plus size={20} color="var(--accent-primary)" /> Host New Campus Event
              </h2>
              <button
                onClick={() => setShowCreateModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <XCircle size={22} />
              </button>
            </div>

            {formError && (
              <div
                style={{
                  padding: '10px 14px',
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  borderRadius: '10px',
                  color: '#ef4444',
                  fontSize: '0.8rem'
                }}
              >
                {formError}
              </div>
            )}

            <form onSubmit={handleCreateSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.84rem' }}>
              <div>
                <label style={{ display: 'block', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                  Event Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. AI & Robotics National Hackathon 2026"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  style={{
                    width: '100%',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle-gray)',
                    borderRadius: '10px',
                    padding: '8px 12px',
                    color: 'var(--text-primary)',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                    Event Type
                  </label>
                  <select
                    value={formData.eventType}
                    onChange={(e) => setFormData({ ...formData, eventType: e.target.value })}
                    style={{
                      width: '100%',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle-gray)',
                      borderRadius: '10px',
                      padding: '8px 12px',
                      color: 'var(--text-primary)',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                  >
                    {EVENT_TYPES.filter((t) => t.value !== 'all').map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                    Organizer / Host
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Department of Computer Science"
                    value={formData.organizer}
                    onChange={(e) => setFormData({ ...formData, organizer: e.target.value })}
                    style={{
                      width: '100%',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle-gray)',
                      borderRadius: '10px',
                      padding: '8px 12px',
                      color: 'var(--text-primary)',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                  Description *
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Detailed description, agenda, eligibility, guidelines..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  style={{
                    width: '100%',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle-gray)',
                    borderRadius: '10px',
                    padding: '8px 12px',
                    color: 'var(--text-primary)',
                    outline: 'none',
                    resize: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                    Start Date & Time *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={formData.startDate}
                    onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                    style={{
                      width: '100%',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle-gray)',
                      borderRadius: '10px',
                      padding: '8px 12px',
                      color: 'var(--text-primary)',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                    End Date & Time *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={formData.endDate}
                    onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                    style={{
                      width: '100%',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle-gray)',
                      borderRadius: '10px',
                      padding: '8px 12px',
                      color: 'var(--text-primary)',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                    Location / Venue *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Main Auditorium Hall B"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    style={{
                      width: '100%',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle-gray)',
                      borderRadius: '10px',
                      padding: '8px 12px',
                      color: 'var(--text-primary)',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                    Max Capacity (0 = Unlimited)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formData.capacity}
                    onChange={(e) => setFormData({ ...formData, capacity: e.target.value })}
                    style={{
                      width: '100%',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle-gray)',
                      borderRadius: '10px',
                      padding: '8px 12px',
                      color: 'var(--text-primary)',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="checkbox"
                  id="modalIsOnline"
                  checked={formData.isOnline}
                  onChange={(e) => setFormData({ ...formData, isOnline: e.target.checked })}
                />
                <label htmlFor="modalIsOnline" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', cursor: 'pointer' }}>
                  This is a virtual / online event
                </label>
              </div>

              {formData.isOnline && (
                <div>
                  <label style={{ display: 'block', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                    Meeting URL / Link
                  </label>
                  <input
                    type="url"
                    placeholder="https://meet.google.com/xyz-abc"
                    value={formData.meetingUrl}
                    onChange={(e) => setFormData({ ...formData, meetingUrl: e.target.value })}
                    style={{
                      width: '100%',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle-gray)',
                      borderRadius: '10px',
                      padding: '8px 12px',
                      color: 'var(--text-primary)',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle-gray)' }}>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  style={{
                    background: 'var(--bg-surface-hover)',
                    border: '1px solid var(--border-subtle-gray)',
                    color: 'var(--text-secondary)',
                    borderRadius: '8px',
                    padding: '8px 16px',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    background: 'var(--accent-primary)',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '8px 18px',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {submitting ? 'Publishing...' : 'Publish Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
