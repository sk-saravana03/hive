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
  Info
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
  const [rsvpLoading, setRsvpLoading] = useState(false);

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

  const handleRegister = async (eventId) => {
    setRsvpLoading(true);
    try {
      const res = await API.post(`/events/${eventId}/register`);
      if (res.data.success) {
        setUserRegistration({ isRegistered: true, status: 'registered' });
        // Refresh event details and main list
        handleOpenDetail(eventId);
        fetchEvents();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to register');
    } finally {
      setRsvpLoading(false);
    }
  };

  const handleCancelRegistration = async (eventId) => {
    setRsvpLoading(true);
    try {
      const res = await API.post(`/events/${eventId}/cancel-registration`);
      if (res.data.success) {
        setUserRegistration({ isRegistered: false, status: 'cancelled' });
        handleOpenDetail(eventId);
        fetchEvents();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to cancel registration');
    } finally {
      setRsvpLoading(false);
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

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-purple-800 rounded-2xl p-6 sm:p-8 text-white shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-3">
            <Calendar className="w-8 h-8 text-yellow-400" /> Campus Events & Workshops
          </h1>
          <p className="mt-2 text-blue-100 max-w-2xl text-sm sm:text-base">
            Discover workshops, hackathons, guest lectures, cultural fests, and sports meets across the institution.
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-2 px-5 py-3 bg-yellow-400 hover:bg-yellow-300 text-slate-950 font-bold rounded-xl shadow-lg transition-all transform hover:-translate-y-0.5"
        >
          <Plus className="w-5 h-5" /> Host an Event
        </button>
      </div>

      {/* Navigation Tabs & Search Toolbar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-md space-y-4">
        <div className="flex flex-col sm:flex-row justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'upcoming', label: 'Upcoming Events' },
              { id: 'past', label: 'Past Events' },
              { id: 'my_registered', label: 'My Registrations' },
              { id: 'my_organized', label: 'My Events' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
                  activeTab === tab.id
                    ? 'bg-blue-600 text-white shadow'
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Filter Dropdown */}
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400" />
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-200 text-sm rounded-xl px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:outline-none"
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
        <form onSubmit={handleSearchSubmit} className="relative">
          <input
            type="text"
            placeholder="Search events by title, organizer, location, or topic..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-11 pr-24 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
          <Search className="w-5 h-5 text-slate-500 absolute left-3.5 top-2.5" />
          <button
            type="submit"
            className="absolute right-2 top-1.5 px-4 py-1 bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs rounded-lg transition"
          >
            Search
          </button>
        </form>
      </div>

      {/* Events Grid */}
      {loading ? (
        <div className="text-center py-16">
          <div className="animate-spin w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full mx-auto"></div>
          <p className="mt-4 text-slate-400 text-sm">Loading campus events...</p>
        </div>
      ) : events.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center">
          <Calendar className="w-16 h-16 text-slate-700 mx-auto mb-3" />
          <h3 className="text-lg font-semibold text-slate-200">No events found</h3>
          <p className="text-slate-400 text-sm mt-1">There are no events matching your criteria right now.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {events.map((event) => {
            const startDate = new Date(event.startDate);
            return (
              <div
                key={event._id}
                className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden hover:border-slate-700 transition-all flex flex-col justify-between shadow-lg"
              >
                <div>
                  {/* Event Cover Banner */}
                  <div className="h-40 bg-gradient-to-br from-slate-800 to-indigo-950 relative p-4 flex flex-col justify-between">
                    <div className="flex justify-between items-start">
                      <span className="px-3 py-1 bg-blue-600/90 backdrop-blur-md text-white font-medium text-xs rounded-full uppercase tracking-wider shadow">
                        {event.eventType}
                      </span>
                      {event.isOnline && (
                        <span className="px-2.5 py-1 bg-emerald-600/90 backdrop-blur-md text-white font-medium text-xs rounded-full flex items-center gap-1">
                          <Video className="w-3 h-3" /> Online
                        </span>
                      )}
                    </div>
                    <div className="bg-slate-950/80 backdrop-blur-md px-3 py-1.5 rounded-lg border border-slate-800/80 inline-flex items-center gap-2 text-slate-200 text-xs w-max">
                      <Calendar className="w-3.5 h-3.5 text-blue-400" />
                      {startDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                    </div>
                  </div>

                  {/* Card Content */}
                  <div className="p-5 space-y-3">
                    <h3 className="text-lg font-bold text-white line-clamp-1 hover:text-blue-400 transition cursor-pointer" onClick={() => handleOpenDetail(event._id)}>
                      {event.title}
                    </h3>
                    <p className="text-slate-400 text-xs line-clamp-2 leading-relaxed">
                      {event.description}
                    </p>

                    <div className="space-y-1.5 pt-2 border-t border-slate-800 text-xs text-slate-400">
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-slate-500" />
                        <span className="truncate">{event.location}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Users className="w-3.5 h-3.5 text-slate-500" />
                        <span>{event.attendeesCount} {event.capacity > 0 ? `/ ${event.capacity}` : ''} Registered</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Building className="w-3.5 h-3.5 text-slate-500" />
                        <span>By {event.organizer || event.createdBy?.fullName}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer Action */}
                <div className="px-5 py-3.5 bg-slate-950/60 border-t border-slate-800 flex justify-between items-center">
                  <span className="text-xs text-slate-500">
                    Status: <span className="font-semibold text-slate-300 capitalize">{event.status}</span>
                  </span>
                  <button
                    onClick={() => handleOpenDetail(event._id)}
                    className="px-3.5 py-1.5 bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-500/30 rounded-lg text-xs font-semibold transition-all flex items-center gap-1"
                  >
                    View Details <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Event Detail Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full p-6 space-y-6 shadow-2xl relative">
            <button
              onClick={() => setSelectedEvent(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white"
            >
              <XCircle className="w-6 h-6" />
            </button>

            <div className="space-y-2">
              <span className="px-3 py-1 bg-blue-600/80 text-white font-semibold text-xs rounded-full uppercase">
                {selectedEvent.eventType}
              </span>
              <h2 className="text-2xl font-bold text-white">{selectedEvent.title}</h2>
              <p className="text-xs text-slate-400">
                Organized by <span className="text-slate-200 font-medium">{selectedEvent.organizer}</span>
              </p>
            </div>

            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2 text-sm text-slate-300">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-400" />
                <span>
                  {new Date(selectedEvent.startDate).toLocaleString()} — {new Date(selectedEvent.endDate).toLocaleString()}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-emerald-400" />
                <span>{selectedEvent.location} {selectedEvent.isOnline ? '(Online)' : ''}</span>
              </div>
              {selectedEvent.isOnline && selectedEvent.meetingUrl && (
                <div className="flex items-center gap-2">
                  <Video className="w-4 h-4 text-purple-400" />
                  <a href={selectedEvent.meetingUrl} target="_blank" rel="noreferrer" className="text-blue-400 underline">
                    {selectedEvent.meetingUrl}
                  </a>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-yellow-400" />
                <span>
                  {selectedEvent.attendeesCount} Registered {selectedEvent.capacity > 0 ? `(Capacity: ${selectedEvent.capacity})` : '(Unlimited Capacity)'}
                </span>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-slate-200 mb-1">Description</h4>
              <p className="text-sm text-slate-400 leading-relaxed whitespace-pre-line">
                {selectedEvent.description}
              </p>
            </div>

            {/* Registration Action Section */}
            <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-4">
              {userRegistration?.isRegistered ? (
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1.5 text-emerald-400 font-semibold text-sm">
                    <CheckCircle className="w-5 h-5" /> You are Registered!
                  </span>
                  <button
                    onClick={() => handleCancelRegistration(selectedEvent._id)}
                    disabled={rsvpLoading}
                    className="px-3.5 py-1.5 bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white border border-red-500/30 rounded-lg text-xs font-semibold transition"
                  >
                    Cancel RSVP
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => handleRegister(selectedEvent._id)}
                  disabled={rsvpLoading || selectedEvent.status !== 'published'}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl shadow-lg transition"
                >
                  {rsvpLoading ? 'Processing...' : 'Register / RSVP Now'}
                </button>
              )}

              {canManageSelected && (
                <button
                  onClick={() => handleFetchAttendees(selectedEvent._id)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl flex items-center gap-1.5"
                >
                  <UserCheck className="w-4 h-4 text-blue-400" /> View Attendees List
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Attendees List Modal */}
      {showAttendeesModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl relative max-h-[80vh] flex flex-col">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-blue-400" /> Registered Attendees ({attendees.length})
              </h3>
              <button onClick={() => setShowAttendeesModal(false)} className="text-slate-400 hover:text-white">
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {attendeesLoading ? (
                <p className="text-slate-400 text-center py-6 text-sm">Loading attendees...</p>
              ) : attendees.length === 0 ? (
                <p className="text-slate-500 text-center py-6 text-sm">No registrations yet.</p>
              ) : (
                attendees.map((reg) => (
                  <div key={reg._id} className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-sm text-slate-200">{reg.user?.fullName}</div>
                      <div className="text-xs text-slate-500">{reg.user?.email} • {reg.user?.role} ({reg.user?.department})</div>
                    </div>
                    <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800">
                      {reg.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Host Event Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-xl w-full p-6 space-y-5 shadow-2xl relative my-8">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <Plus className="w-5 h-5 text-yellow-400" /> Host New Event
              </h2>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-white">
                <XCircle className="w-6 h-6" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-red-900/30 border border-red-500/50 rounded-xl text-red-300 text-xs">
                {formError}
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="space-y-4 text-sm">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Event Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. AI & Robotics National Hackathon 2026"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Event Type</label>
                  <select
                    value={formData.eventType}
                    onChange={(e) => setFormData({ ...formData, eventType: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-slate-100 focus:border-blue-500 focus:outline-none"
                  >
                    {EVENT_TYPES.filter(t => t.value !== 'all').map(t => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Organizer Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Department of Computer Science"
                    value={formData.organizer}
                    onChange={(e) => setFormData({ ...formData, organizer: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-slate-100 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Description *</label>
                <textarea
                  required
                  rows={3}
                  placeholder="Detailed description, agenda, eligibility, rules..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-slate-100 focus:border-blue-500 focus:outline-none resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Start Date & Time *</label>
                  <input
                    type="datetime-local"
                    required
                    value={formData.startDate}
                    onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-slate-100 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">End Date & Time *</label>
                  <input
                    type="datetime-local"
                    required
                    value={formData.endDate}
                    onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-slate-100 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Location *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Main Auditorium Hall B"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-slate-100 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Max Capacity (0 = Unlimited)</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.capacity}
                    onChange={(e) => setFormData({ ...formData, capacity: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-slate-100 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="isOnline"
                  checked={formData.isOnline}
                  onChange={(e) => setFormData({ ...formData, isOnline: e.target.checked })}
                  className="rounded bg-slate-950 border-slate-800 text-blue-600 focus:ring-blue-500"
                />
                <label htmlFor="isOnline" className="text-slate-300 text-xs font-medium cursor-pointer">
                  This is a virtual / online event
                </label>
              </div>

              {formData.isOnline && (
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Meeting Link / URL</label>
                  <input
                    type="url"
                    placeholder="https://meet.google.com/xyz-abc"
                    value={formData.meetingUrl}
                    onChange={(e) => setFormData({ ...formData, meetingUrl: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-slate-100 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              )}

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow-md transition"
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
