import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import API from '../services/api';
import {
  Search as SearchIcon,
  Users,
  Building2,
  FileText,
  Video,
  Image as ImageIcon,
  Calendar,
  Vote,
  FileCheck,
  RotateCcw,
  ArrowUpDown,
  UserPlus,
  UserCheck,
  Check,
  X,
  Clock,
  Trash2,
  ExternalLink,
  MessageSquare,
  Heart,
  Sparkles,
  Filter,
  GraduationCap,
  Briefcase,
  Layers,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  MapPin
} from 'lucide-react';

const CATEGORIES = [
  { id: 'all', label: 'All', icon: Layers },
  { id: 'posts', label: 'Posts', icon: FileText },
  { id: 'people', label: 'People', icon: Users },
  { id: 'communities', label: 'Communities', icon: Building2 }
];

const POST_FILTERS = [
  { id: 'all', label: 'All Formats' },
  { id: 'text', label: 'Text', icon: FileText },
  { id: 'image', label: 'Image', icon: ImageIcon },
  { id: 'video', label: 'Video', icon: Video },
  { id: 'document', label: 'Document', icon: FileCheck },
  { id: 'poll', label: 'Poll', icon: Vote },
  { id: 'event', label: 'Event', icon: Calendar }
];

const PEOPLE_FILTERS = [
  { id: 'all', label: 'All Roles' },
  { id: 'student', label: 'Student', icon: GraduationCap },
  { id: 'alumni', label: 'Alumni', icon: Briefcase },
  { id: 'staff_faculty', label: 'Staff / Faculty', icon: ShieldCheck }
];

const COMMUNITY_FILTERS = [
  { id: 'all', label: 'All Types' },
  { id: 'department', label: 'Department', icon: Building2 },
  { id: 'club', label: 'Club', icon: Users },
  { id: 'management', label: 'Management', icon: ShieldCheck }
];

const SORT_OPTIONS = {
  all: [
    { id: 'relevance', label: 'Relevance' },
    { id: 'newest', label: 'Newest' },
    { id: 'oldest', label: 'Oldest' }
  ],
  posts: [
    { id: 'relevance', label: 'Relevance' },
    { id: 'newest', label: 'Newest' },
    { id: 'oldest', label: 'Oldest' },
    { id: 'most_liked', label: 'Most Liked' },
    { id: 'most_commented', label: 'Most Commented' }
  ],
  people: [
    { id: 'relevance', label: 'Relevance' },
    { id: 'name_asc', label: 'Name A → Z' },
    { id: 'name_desc', label: 'Name Z → A' }
  ],
  communities: [
    { id: 'relevance', label: 'Relevance' },
    { id: 'name_asc', label: 'Name A → Z' },
    { id: 'name_desc', label: 'Name Z → A' },
    { id: 'newest', label: 'Newest' }
  ]
};

const SearchPage = () => {
  const { user } = useAuth();
  const { socket } = useNotifications();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Read URL params for initial state
  const urlQ = searchParams.get('q') || '';
  const urlCategory = (searchParams.get('category') || 'all').toLowerCase();
  const urlType = (searchParams.get('type') || searchParams.get('postType') || 'all').toLowerCase();
  const urlRole = (searchParams.get('role') || 'all').toLowerCase();
  const urlCommunityType = (searchParams.get('communityType') || (urlCategory === 'communities' ? urlType : 'all') || 'all').toLowerCase();
  const urlSort = (searchParams.get('sort') || 'relevance').toLowerCase();
  const urlPage = Math.max(1, parseInt(searchParams.get('page'), 10) || 1);

  // Search State
  const [query, setQuery] = useState(urlQ);
  const [category, setCategory] = useState(CATEGORIES.some(c => c.id === urlCategory) ? urlCategory : 'all');
  const [postTypeFilter, setPostTypeFilter] = useState(POST_FILTERS.some(p => p.id === urlType) ? urlType : 'all');
  const [roleFilter, setRoleFilter] = useState(PEOPLE_FILTERS.some(r => r.id === urlRole) ? urlRole : 'all');
  const [communityTypeFilter, setCommunityTypeFilter] = useState(COMMUNITY_FILTERS.some(c => c.id === urlCommunityType) ? urlCommunityType : 'all');
  const [sort, setSort] = useState(urlSort);
  const [page, setPage] = useState(urlPage);

  // Search Results
  const [results, setResults] = useState({ people: [], communities: [], posts: [], all: [] });
  const [counts, setCounts] = useState({ all: 0, posts: 0, people: 0, communities: 0, total: 0 });
  const [loading, setLoading] = useState(false);

  // Recommendations & Recent Searches for Empty/Idle State
  const [suggestedUsers, setSuggestedUsers] = useState([]);
  const [suggestedCommunities, setSuggestedCommunities] = useState([]);
  const [recentSearches, setRecentSearches] = useState([]);

  const abortControllerRef = useRef(null);
  const searchRequestIdRef = useRef(0);

  // Determine if non-default filters or sorts are active
  const hasActiveFilters = useMemo(() => {
    if (category === 'posts') return postTypeFilter !== 'all' || sort !== 'relevance';
    if (category === 'people') return roleFilter !== 'all' || sort !== 'relevance';
    if (category === 'communities') return communityTypeFilter !== 'all' || sort !== 'relevance';
    return (
      category !== 'all' ||
      postTypeFilter !== 'all' ||
      roleFilter !== 'all' ||
      communityTypeFilter !== 'all' ||
      sort !== 'relevance'
    );
  }, [category, postTypeFilter, roleFilter, communityTypeFilter, sort]);

  // Determine if user is in initial idle state (no search keywords AND default category 'all' AND default sub-filters AND default sort)
  const isDefaultIdle = useMemo(() => {
    return (
      !query.trim() &&
      category === 'all' &&
      postTypeFilter === 'all' &&
      roleFilter === 'all' &&
      communityTypeFilter === 'all' &&
      sort === 'relevance'
    );
  }, [query, category, postTypeFilter, roleFilter, communityTypeFilter, sort]);

  // Available sort choices for current category
  const currentSortOptions = useMemo(() => {
    return SORT_OPTIONS[category] || SORT_OPTIONS.all;
  }, [category]);

  // Keep sort valid when category changes
  useEffect(() => {
    const validSortIds = (SORT_OPTIONS[category] || SORT_OPTIONS.all).map(s => s.id);
    if (!validSortIds.includes(sort)) {
      setSort('relevance');
    }
  }, [category, sort]);

  // Fetch Suggestions
  const fetchSuggestions = async () => {
    try {
      const res = await API.get('/search/suggestions');
      if (res.data?.success) {
        setSuggestedUsers(res.data.suggestedUsers || []);
        setSuggestedCommunities(res.data.suggestedOrganizations || []);
        setRecentSearches(res.data.recentSearches || []);
      }
    } catch (err) {
      console.error('Error fetching search suggestions:', err);
    }
  };

  useEffect(() => {
    fetchSuggestions();
  }, []);

  // Synchronize state with URL parameters
  const syncToUrl = useCallback((newQ, newCat, newPostType, newRole, newCommType, newSort, newPage) => {
    const params = new URLSearchParams();
    if (newQ.trim()) params.set('q', newQ.trim());
    if (newCat && newCat !== 'all') params.set('category', newCat);

    if (newCat === 'posts' && newPostType && newPostType !== 'all') {
      params.set('type', newPostType);
    }
    if (newCat === 'people' && newRole && newRole !== 'all') {
      params.set('role', newRole);
    }
    if (newCat === 'communities' && newCommType && newCommType !== 'all') {
      params.set('type', newCommType);
    }

    if (newSort && newSort !== 'relevance') params.set('sort', newSort);
    if (newPage && newPage > 1) params.set('page', newPage.toString());

    setSearchParams(params, { replace: true });
  }, [setSearchParams]);

  // Perform backend search
  const executeSearch = useCallback(async (qTerm, catVal, postVal, roleVal, commVal, sortVal, pageVal) => {
    const idle = !qTerm.trim() && catVal === 'all' && postVal === 'all' && roleVal === 'all' && commVal === 'all' && sortVal === 'relevance';
    if (idle) {
      if (abortControllerRef.current) abortControllerRef.current.abort();
      setResults({ people: [], communities: [], posts: [], all: [] });
      setCounts({ all: 0, posts: 0, people: 0, communities: 0, total: 0 });
      setLoading(false);
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();
    const requestId = ++searchRequestIdRef.current;

    try {
      setLoading(true);
      const params = {
        q: qTerm.trim(),
        category: catVal,
        sort: sortVal,
        page: pageVal,
        limit: 20
      };

      if (catVal === 'posts' && postVal !== 'all') {
        params.postType = postVal;
        params.type = postVal;
      }
      if (catVal === 'people' && roleVal !== 'all') {
        params.role = roleVal;
        params.type = roleVal;
      }
      if (catVal === 'communities' && commVal !== 'all') {
        params.communityType = commVal;
        params.type = commVal;
      }

      const res = await API.get('/search', {
        params,
        signal: abortControllerRef.current.signal
      });

      if (requestId !== searchRequestIdRef.current) {
        return; // Stale request, discard
      }

      if (res.data?.success) {
        const resData = res.data.results || {};
        setResults({
          people: resData.people || [],
          communities: resData.communities || resData.organizations || [],
          posts: resData.posts || [],
          all: resData.all || []
        });
        setCounts(res.data.counts || { all: 0, posts: 0, people: 0, communities: 0, total: 0 });
      }
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED' || err.message === 'canceled') {
        return;
      }
      if (requestId === searchRequestIdRef.current) {
        console.error('Error performing search:', err);
      }
    } finally {
      if (requestId === searchRequestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  // Debounced search on query string
  const [debouncedQuery, setDebouncedQuery] = useState(query);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  // Trigger search on debounced query, category, filter, sort or page change
  useEffect(() => {
    syncToUrl(debouncedQuery, category, postTypeFilter, roleFilter, communityTypeFilter, sort, page);
    executeSearch(debouncedQuery, category, postTypeFilter, roleFilter, communityTypeFilter, sort, page);
  }, [debouncedQuery, category, postTypeFilter, roleFilter, communityTypeFilter, sort, page, syncToUrl, executeSearch]);

  // Handle Clear Filters: Resets sub-filters to default, PRESERVES the query!
  const handleClearFilters = () => {
    if (category === 'posts') {
      setPostTypeFilter('all');
    } else if (category === 'people') {
      setRoleFilter('all');
    } else if (category === 'communities') {
      setCommunityTypeFilter('all');
    } else {
      setCategory('all');
      setPostTypeFilter('all');
      setRoleFilter('all');
      setCommunityTypeFilter('all');
    }
    setSort('relevance');
    setPage(1);
  };

  // Helper to update relationship status in state
  const updateUserRelationshipState = useCallback((targetUserId, newStatus, newConnectionId = null, isConn = false) => {
    const updateFn = (u) => {
      if (!u) return u;
      const uId = (u._id || u.id)?.toString();
      if (uId === targetUserId.toString()) {
        return {
          ...u,
          connectionStatus: newStatus,
          connectionId: newConnectionId !== null ? newConnectionId : u.connectionId,
          isConnected: isConn
        };
      }
      return u;
    };

    setSuggestedUsers((prev) => prev.map(updateFn));
    setResults((prev) => ({
      ...prev,
      people: (prev.people || []).map(updateFn),
      all: (prev.all || []).map((item) =>
        item.resultCategory === 'people' ? updateFn(item) : item
      )
    }));
  }, []);

  // Socket.IO real-time sync for connection & disconnect events
  useEffect(() => {
    if (!socket) return;

    const handleConnectionUpdate = (data) => {
      if (!data) return;
      const targetId = data.targetUserId || data.peerUserId || data.user?._id;
      if (!targetId) return;

      const status = data.connectionStatus || 'not_connected';
      const connId = data.connectionId || null;
      const isConn = status === 'connected';

      updateUserRelationshipState(targetId, status, connId, isConn);
    };

    socket.on('connection:update', handleConnectionUpdate);
    socket.on('connection:removed', handleConnectionUpdate);
    socket.on('connection:accepted', handleConnectionUpdate);

    return () => {
      socket.off('connection:update', handleConnectionUpdate);
      socket.off('connection:removed', handleConnectionUpdate);
      socket.off('connection:accepted', handleConnectionUpdate);
    };
  }, [socket, updateUserRelationshipState]);

  // Connect user -> sends real connection request (Transitions to pending_sent, NEVER optimistic connected)
  const handleConnectUser = async (targetUserId) => {
    try {
      const res = await API.post(`/connections/request/${targetUserId}`);
      if (res.data?.success) {
        updateUserRelationshipState(targetUserId, 'pending_sent', res.data.connection?._id, false);
      }
    } catch (err) {
      console.error('Error sending connection request:', err);
      alert(err.response?.data?.message || 'Failed to send connection request.');
    }
  };

  // Accept incoming connection request
  const handleAcceptUser = async (connectionId, targetUserId) => {
    try {
      const reqId = connectionId || targetUserId;
      const res = await API.post(`/connections/accept/${reqId}`);
      if (res.data?.success) {
        updateUserRelationshipState(targetUserId, 'connected', res.data.connection?._id || connectionId, true);
      }
    } catch (err) {
      console.error('Error accepting connection request:', err);
      alert(err.response?.data?.message || 'Failed to accept connection request.');
    }
  };

  // Decline incoming connection request
  const handleRejectUser = async (connectionId, targetUserId) => {
    try {
      const reqId = connectionId || targetUserId;
      const res = await API.post(`/connections/reject/${reqId}`);
      if (res.data?.success) {
        updateUserRelationshipState(targetUserId, 'not_connected', null, false);
      }
    } catch (err) {
      console.error('Error rejecting connection request:', err);
      alert(err.response?.data?.message || 'Failed to reject connection request.');
    }
  };

  // Cancel sent connection request
  const handleCancelUser = async (connectionId, targetUserId) => {
    try {
      const reqId = connectionId || targetUserId;
      const res = await API.post(`/connections/cancel/${reqId}`);
      if (res.data?.success) {
        updateUserRelationshipState(targetUserId, 'not_connected', null, false);
      }
    } catch (err) {
      console.error('Error cancelling connection request:', err);
      alert(err.response?.data?.message || 'Failed to cancel request.');
    }
  };

  // Disconnect active connection
  const handleDisconnectUser = async (targetUserId) => {
    if (!window.confirm('Are you sure you want to disconnect from this person?')) return;
    try {
      const res = await API.delete(`/connections/${targetUserId}`);
      if (res.data?.success) {
        updateUserRelationshipState(targetUserId, 'not_connected', null, false);
      }
    } catch (err) {
      console.error('Error disconnecting user:', err);
      alert(err.response?.data?.message || 'Failed to disconnect.');
    }
  };

  // Universal Render Helper for User Relationship Action Buttons
  const renderConnectionButton = (p) => {
    if (!p) return null;
    const pId = p._id || p.id;
    if (user && pId?.toString() === user._id?.toString()) return null;

    const status = p.connectionStatus || (p.isConnected ? 'connected' : 'not_connected');

    if (status === 'connected') {
      return (
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleDisconnectUser(pId);
          }}
          className="btn-secondary"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 12px',
            fontSize: '0.78rem',
            fontWeight: '700',
            borderRadius: '10px'
          }}
          title="Connected. Click to disconnect."
        >
          <UserCheck size={14} />
          <span>Connected</span>
        </button>
      );
    }

    if (status === 'pending_sent' || status === 'pending_outgoing') {
      return (
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleCancelUser(p.connectionId, pId);
          }}
          className="btn-secondary"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 12px',
            fontSize: '0.78rem',
            fontWeight: '700',
            borderRadius: '10px',
            opacity: 0.9
          }}
          title="Connection request pending. Click to cancel."
        >
          <Clock size={14} />
          <span>Request Sent</span>
        </button>
      );
    }

    if (status === 'pending_received' || status === 'pending_incoming') {
      return (
        <div style={{ display: 'inline-flex', gap: '6px' }} onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => handleAcceptUser(p.connectionId, pId)}
            className="btn-primary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '6px 10px',
              fontSize: '0.76rem',
              fontWeight: '700',
              borderRadius: '8px'
            }}
            title="Accept connection request"
          >
            <Check size={13} />
            <span>Accept</span>
          </button>
          <button
            onClick={() => handleRejectUser(p.connectionId, pId)}
            className="btn-secondary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '6px 10px',
              fontSize: '0.76rem',
              fontWeight: '700',
              borderRadius: '8px',
              color: '#ef4444'
            }}
            title="Decline connection request"
          >
            <X size={13} />
            <span>Decline</span>
          </button>
        </div>
      );
    }

    return (
      <button
        onClick={(e) => {
          e.stopPropagation();
          handleConnectUser(pId);
        }}
        className="btn-primary"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '6px 14px',
          fontSize: '0.78rem',
          fontWeight: '700',
          borderRadius: '10px'
        }}
        title="Send connection request"
      >
        <UserPlus size={14} />
        <span>Connect</span>
      </button>
    );
  };

  const handleClearRecent = async () => {
    try {
      await API.delete('/search/recent');
      setRecentSearches([]);
    } catch (err) {
      console.error('Error clearing recent searches:', err);
    }
  };

  // Helper for contextual empty state message
  const getEmptyStateMessage = () => {
    const qStr = query.trim() ? ` matching "${query.trim()}"` : '';
    if (category === 'posts') {
      if (postTypeFilter !== 'all') {
        const typeLabel = POST_FILTERS.find(f => f.id === postTypeFilter)?.label || postTypeFilter;
        return `No ${typeLabel} posts found${qStr}.`;
      }
      return `No posts found${qStr}.`;
    }
    if (category === 'people') {
      if (roleFilter !== 'all') {
        const roleLabel = PEOPLE_FILTERS.find(r => r.id === roleFilter)?.label || roleFilter;
        return `No ${roleLabel} profiles found${qStr}.`;
      }
      return `No people found${qStr}.`;
    }
    if (category === 'communities') {
      if (communityTypeFilter !== 'all') {
        const typeLabel = COMMUNITY_FILTERS.find(c => c.id === communityTypeFilter)?.label || communityTypeFilter;
        return `No ${typeLabel} communities found${qStr}.`;
      }
      return `No communities found${qStr}.`;
    }
    return query.trim()
      ? `No results found for "${query.trim()}". Try adjusting your keywords or filters.`
      : 'No results found matching your active filters.';
  };

  // Render post type badge
  const renderPostTypeBadge = (postType) => {
    switch (postType) {
      case 'video':
        return <span className="hive-badge" style={{ background: '#fee2e2', color: '#dc2626' }}><Video size={12} /> Video</span>;
      case 'image':
        return <span className="hive-badge" style={{ background: '#e0e7ff', color: '#4338ca' }}><ImageIcon size={12} /> Image</span>;
      case 'document':
        return <span className="hive-badge" style={{ background: '#fef3c7', color: '#b45309' }}><FileCheck size={12} /> Document</span>;
      case 'poll':
        return <span className="hive-badge" style={{ background: '#ecfdf5', color: '#047857' }}><Vote size={12} /> Poll</span>;
      case 'event':
        return <span className="hive-badge" style={{ background: '#f3e8ff', color: '#7e22ce' }}><Calendar size={12} /> Event</span>;
      default:
        return <span className="hive-badge" style={{ background: 'var(--bg-surface-secondary)', color: 'var(--text-muted)' }}><FileText size={12} /> Post</span>;
    }
  };

  return (
    <div style={{ width: '100%', maxWidth: '1040px', margin: '0 auto', paddingBottom: '60px' }}>
      {/* ========================================================================= */}
      {/* 1. SEARCH HEADER & INPUT BAR                                              */}
      {/* ========================================================================= */}
      <div className="hive-card" style={{ padding: '24px', borderRadius: '20px', background: 'var(--bg-surface)', marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'var(--accent-light-blue)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <SearchIcon size={20} color="var(--accent-primary)" />
            </div>
            <div>
              <h1 className="heading-font" style={{ fontSize: '1.35rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
                Campus Search
              </h1>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: 0 }}>
                Discover people, communities, and posts across campus
              </p>
            </div>
          </div>

          {/* Quick Clear Filters indicator */}
          {hasActiveFilters && (
            <button
              onClick={handleClearFilters}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 14px',
                fontSize: '0.8rem',
                fontWeight: '600',
                borderRadius: '10px',
                border: '1px solid var(--border-subtle-gray)',
                background: 'var(--bg-surface-secondary)',
                color: 'var(--text-secondary)',
                cursor: 'pointer'
              }}
              title="Reset all filters while preserving query"
            >
              <RotateCcw size={13} />
              <span>Clear Filters</span>
            </button>
          )}
        </div>

        {/* Global Input */}
        <div style={{ position: 'relative', width: '100%', marginTop: '16px' }}>
          <SearchIcon
            size={18}
            color="var(--text-muted)"
            style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search by keywords, author, handle, department, or content..."
            className="hive-input"
            style={{
              width: '100%',
              paddingLeft: '44px',
              paddingRight: query ? '40px' : '16px',
              fontSize: '0.94rem',
              height: '48px',
              borderRadius: '14px',
              border: '1px solid var(--border-subtle-gray)',
              background: 'var(--bg-surface-secondary)'
            }}
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setPage(1);
              }}
              style={{
                position: 'absolute',
                right: '14px',
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer'
              }}
              aria-label="Clear search query"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. CATEGORY TABS & FILTER BAR (ALWAYS VISIBLE BEFORE & AFTER SEARCH)      */}
      {/* ========================================================================= */}
      <div
        className="hive-card"
        style={{
          padding: '16px 20px',
          borderRadius: '16px',
          background: 'var(--bg-surface)',
          marginBottom: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px'
        }}
      >
        {/* Top Row: Primary Categories & Sort Dropdown */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          {/* Primary Categories: All, Posts, People, Communities */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-muted)', marginRight: '4px' }}>
              Category:
            </span>
            {CATEGORIES.map((tab) => {
              const Icon = tab.icon;
              const isActive = category === tab.id;
              const countVal =
                tab.id === 'all'
                  ? counts.all ?? counts.total ?? 0
                  : tab.id === 'posts'
                  ? counts.posts ?? 0
                  : tab.id === 'people'
                  ? counts.people ?? 0
                  : counts.communities ?? 0;

              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setCategory(tab.id);
                    setPage(1);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 16px',
                    borderRadius: '12px',
                    border: 'none',
                    background: isActive ? 'var(--accent-light-blue)' : 'var(--bg-surface-secondary)',
                    color: isActive ? 'var(--accent-light-blue-text)' : 'var(--text-secondary)',
                    fontWeight: isActive ? '700' : '500',
                    fontSize: '0.86rem',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <Icon size={15} />
                  <span>{tab.label}</span>
                  {countVal > 0 && (
                    <span
                      style={{
                        fontSize: '0.74rem',
                        padding: '2px 6px',
                        borderRadius: '10px',
                        background: isActive ? 'var(--accent-primary)' : 'var(--border-subtle-gray)',
                        color: isActive ? '#fff' : 'var(--text-muted)',
                        marginLeft: '2px'
                      }}
                    >
                      {countVal}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Dynamic Sort Dropdown & Clear Filters */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ArrowUpDown size={14} color="var(--text-muted)" />
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: '600' }}>Sort:</span>
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                }}
                style={{
                  padding: '6px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-subtle-gray)',
                  background: 'var(--bg-surface-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                  fontWeight: '600',
                  cursor: 'pointer',
                  outline: 'none'
                }}
              >
                {currentSortOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {hasActiveFilters && (
              <button
                onClick={handleClearFilters}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '6px 10px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle-gray)',
                  background: 'transparent',
                  color: 'var(--text-muted)',
                  fontSize: '0.78rem',
                  cursor: 'pointer'
                }}
                title="Reset filters, keep search query"
              >
                <RotateCcw size={12} /> Clear Filters
              </button>
            )}
          </div>
        </div>

        {/* Bottom Row: Contextual Sub-filters Bar */}
        {category === 'posts' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', paddingTop: '10px', borderTop: '1px solid var(--border-subtle-gray)' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-muted)', marginRight: '4px' }}>
              Filters:
            </span>
            {POST_FILTERS.map((f) => {
              const isSelected = postTypeFilter === f.id;
              const Icon = f.icon;
              return (
                <button
                  key={f.id}
                  onClick={() => {
                    setPostTypeFilter(f.id);
                    setPage(1);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '4px 12px',
                    borderRadius: '20px',
                    border: isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle-gray)',
                    background: isSelected ? 'var(--accent-light-blue)' : 'var(--bg-surface-secondary)',
                    color: isSelected ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    fontSize: '0.8rem',
                    fontWeight: isSelected ? '700' : '500',
                    cursor: 'pointer'
                  }}
                >
                  {Icon && <Icon size={12} />}
                  <span>{f.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {category === 'people' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', paddingTop: '10px', borderTop: '1px solid var(--border-subtle-gray)' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-muted)', marginRight: '4px' }}>
              Filters:
            </span>
            {PEOPLE_FILTERS.map((f) => {
              const isSelected = roleFilter === f.id;
              const Icon = f.icon;
              return (
                <button
                  key={f.id}
                  onClick={() => {
                    setRoleFilter(f.id);
                    setPage(1);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '4px 12px',
                    borderRadius: '20px',
                    border: isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle-gray)',
                    background: isSelected ? 'var(--accent-light-blue)' : 'var(--bg-surface-secondary)',
                    color: isSelected ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    fontSize: '0.8rem',
                    fontWeight: isSelected ? '700' : '500',
                    cursor: 'pointer'
                  }}
                >
                  {Icon && <Icon size={12} />}
                  <span>{f.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {category === 'communities' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', paddingTop: '10px', borderTop: '1px solid var(--border-subtle-gray)' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-muted)', marginRight: '4px' }}>
              Filters:
            </span>
            {COMMUNITY_FILTERS.map((f) => {
              const isSelected = communityTypeFilter === f.id;
              const Icon = f.icon;
              return (
                <button
                  key={f.id}
                  onClick={() => {
                    setCommunityTypeFilter(f.id);
                    setPage(1);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '4px 12px',
                    borderRadius: '20px',
                    border: isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle-gray)',
                    background: isSelected ? 'var(--accent-light-blue)' : 'var(--bg-surface-secondary)',
                    color: isSelected ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    fontSize: '0.8rem',
                    fontWeight: isSelected ? '700' : '500',
                    cursor: 'pointer'
                  }}
                >
                  {Icon && <Icon size={12} />}
                  <span>{f.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 3. CONTENT AREA: IDLE DISCOVERY OR FILTERED SEARCH RESULTS                */}
      {/* ========================================================================= */}
      {isDefaultIdle ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* RECENT SEARCHES */}
          {recentSearches.length > 0 && (
            <div className="hive-card" style={{ padding: '18px 20px', borderRadius: '16px', background: 'var(--bg-surface)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Clock size={16} color="var(--text-muted)" />
                  <span style={{ fontSize: '0.9rem', fontWeight: '700', color: 'var(--text-primary)' }}>Recent Searches</span>
                </div>
                <button
                  onClick={handleClearRecent}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    fontSize: '0.78rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <Trash2 size={13} /> Clear
                </button>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {recentSearches.map((term, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setQuery(term);
                      setPage(1);
                    }}
                    style={{
                      padding: '6px 14px',
                      borderRadius: '20px',
                      border: '1px solid var(--border-subtle-gray)',
                      background: 'var(--bg-surface-secondary)',
                      color: 'var(--text-secondary)',
                      fontSize: '0.84rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <SearchIcon size={12} color="var(--text-muted)" />
                    {term}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* PEOPLE YOU MAY KNOW */}
          {suggestedUsers.length > 0 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                <Users size={18} color="var(--accent-primary)" />
                <h2 className="heading-font" style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
                  People You May Know
                </h2>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: '14px' }}>
                {suggestedUsers.map((p) => (
                  <div
                    key={p._id}
                    className="hive-card"
                    style={{
                      padding: '16px',
                      borderRadius: '16px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      background: 'var(--bg-surface)'
                    }}
                  >
                    <div
                      onClick={() => navigate(`/profile/${p._id}`)}
                      style={{ display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer', flex: 1, minWidth: 0 }}
                    >
                      <img
                        src={p.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${p._id}`}
                        alt={p.fullName}
                        style={{ width: '42px', height: '42px', borderRadius: '50%', objectFit: 'cover' }}
                      />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <span
                          style={{
                            fontSize: '0.88rem',
                            fontWeight: '700',
                            color: 'var(--text-primary)',
                            display: 'block',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                        >
                          {p.fullName}
                        </span>
                        <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block' }}>
                          {p.titleOrDesignation || p.role} • {p.department || 'PSGCAS'}
                        </span>
                      </div>
                    </div>

                    {renderConnectionButton(p)}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* COMMUNITIES TO EXPLORE */}
          {suggestedCommunities.length > 0 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                <Building2 size={18} color="var(--accent-primary)" />
                <h2 className="heading-font" style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
                  Communities & Departments to Explore
                </h2>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: '14px' }}>
                {suggestedCommunities.map((c) => (
                  <div
                    key={c._id}
                    className="hive-card"
                    style={{
                      padding: '16px',
                      borderRadius: '16px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      background: 'var(--bg-surface)',
                      cursor: 'pointer'
                    }}
                    onClick={() => navigate(`/communities/${c.code || c.slug || c._id}`)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0 }}>
                      <img
                        src={c.avatarUrl || 'https://api.dicebear.com/7.x/identicon/svg?seed=org_default'}
                        alt={c.name}
                        style={{ width: '42px', height: '42px', borderRadius: '10px', objectFit: 'cover' }}
                      />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <span
                          style={{
                            fontSize: '0.88rem',
                            fontWeight: '700',
                            color: 'var(--text-primary)',
                            display: 'block',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                        >
                          {c.name}
                        </span>
                        <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block' }}>
                          {(c.type || 'COMMUNITY').toUpperCase()} • {c.membersCount || 0} members
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

          {/* ========================================================================= */}
          {/* 4. RESULTS DISPLAY OR EMPTY STATES                                        */}
          {/* ========================================================================= */}
          {loading ? (
            <div className="hive-card" style={{ padding: '48px 24px', textAlign: 'center', borderRadius: '16px', background: 'var(--bg-surface)' }}>
              <div style={{ display: 'inline-block', width: '28px', height: '28px', border: '3px solid var(--border-subtle-gray)', borderTopColor: 'var(--accent-primary)', borderRadius: '50%', animation: 'spin 1s linear infinite', marginBottom: '12px' }} />
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: 0 }}>Searching across campus database...</p>
            </div>
          ) : (counts.all === 0 && counts.posts === 0 && counts.people === 0 && counts.communities === 0) ||
            (category === 'posts' && results.posts.length === 0) ||
            (category === 'people' && results.people.length === 0) ||
            (category === 'communities' && results.communities.length === 0) ? (
            /* CONTEXTUAL EMPTY STATE */
            <div className="hive-card" style={{ padding: '54px 24px', textAlign: 'center', borderRadius: '16px', background: 'var(--bg-surface)' }}>
              <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: 'var(--bg-surface-secondary)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px' }}>
                <SearchIcon size={24} color="var(--text-muted)" />
              </div>
              <h3 className="heading-font" style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '8px' }}>
                {getEmptyStateMessage()}
              </h3>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', maxWidth: '440px', margin: '0 auto 20px' }}>
                {hasActiveFilters
                  ? 'Your active filters may be too specific. Try clearing filters to see broader results while keeping your search keywords.'
                  : 'Double-check your spelling or try using more general keywords.'}
              </p>

              {hasActiveFilters && (
                <button
                  onClick={handleClearFilters}
                  className="btn-primary"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 18px',
                    borderRadius: '12px',
                    fontSize: '0.84rem',
                    fontWeight: '700'
                  }}
                >
                  <RotateCcw size={14} /> Clear Active Filters
                </button>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
              {/* ========================================================================= */}
              {/* TAB: ALL (OVERVIEW WITH SECTIONS)                                         */}
              {/* ========================================================================= */}
              {category === 'all' && (
                <>
                  {/* PEOPLE PREVIEW */}
                  {results.people?.length > 0 && (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Users size={18} color="var(--accent-primary)" />
                          <h3 className="heading-font" style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
                            People ({counts.people})
                          </h3>
                        </div>
                        {counts.people > 4 && (
                          <button
                            onClick={() => {
                              setCategory('people');
                              setPage(1);
                            }}
                            style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', fontSize: '0.82rem', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                          >
                            View all ({counts.people}) <ChevronRight size={14} />
                          </button>
                        )}
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: '12px' }}>
                        {results.people.slice(0, 4).map((p) => (
                          <div key={p._id} className="hive-card" style={{ padding: '14px', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', background: 'var(--bg-surface)' }}>
                            <div onClick={() => navigate(`/profile/${p._id}`)} style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', flex: 1, minWidth: 0 }}>
                              <img
                                src={p.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${p._id}`}
                                alt={p.fullName}
                                style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover' }}
                              />
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <span style={{ fontSize: '0.88rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {p.fullName}
                                </span>
                                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block' }}>
                                  {p.titleOrDesignation || p.role} • {p.department || 'PSGCAS'}
                                </span>
                              </div>
                            </div>

                            {renderConnectionButton(p)}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* COMMUNITIES PREVIEW */}
                  {results.communities?.length > 0 && (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Building2 size={18} color="var(--accent-primary)" />
                          <h3 className="heading-font" style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
                            Communities ({counts.communities})
                          </h3>
                        </div>
                        {counts.communities > 4 && (
                          <button
                            onClick={() => {
                              setCategory('communities');
                              setPage(1);
                            }}
                            style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', fontSize: '0.82rem', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                          >
                            View all ({counts.communities}) <ChevronRight size={14} />
                          </button>
                        )}
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: '12px' }}>
                        {results.communities.slice(0, 4).map((c) => (
                          <div
                            key={c._id}
                            className="hive-card"
                            style={{ padding: '14px', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', background: 'var(--bg-surface)', cursor: 'pointer' }}
                            onClick={() => navigate(`/communities/${c.code || c.slug || c._id}`)}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
                              <img
                                src={c.avatarUrl || 'https://api.dicebear.com/7.x/identicon/svg?seed=org'}
                                alt={c.name}
                                style={{ width: '40px', height: '40px', borderRadius: '10px', objectFit: 'cover' }}
                              />
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <span style={{ fontSize: '0.88rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {c.name}
                                </span>
                                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block' }}>
                                  {(c.type || 'COMMUNITY').toUpperCase()} • {c.membersCount || 0} members
                                </span>
                              </div>
                            </div>
                            <ExternalLink size={16} color="var(--text-muted)" />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* POSTS PREVIEW */}
                  {results.posts?.length > 0 && (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <FileText size={18} color="var(--accent-primary)" />
                          <h3 className="heading-font" style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
                            Posts ({counts.posts})
                          </h3>
                        </div>
                        {counts.posts > 6 && (
                          <button
                            onClick={() => {
                              setCategory('posts');
                              setPage(1);
                            }}
                            style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', fontSize: '0.82rem', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                          >
                            View all ({counts.posts}) <ChevronRight size={14} />
                          </button>
                        )}
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {results.posts.slice(0, 6).map((post) => (
                          <div
                            key={post._id}
                            onClick={() => navigate(`/posts/${post._id}`)}
                            className="hive-card"
                            style={{ padding: '18px', borderRadius: '16px', background: 'var(--bg-surface)', cursor: 'pointer', transition: 'transform 0.15s ease' }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <img
                                  src={post.authorAvatar || `https://api.dicebear.com/7.x/identicon/svg?seed=${post.author?._id || post._id}`}
                                  alt={post.authorName}
                                  style={{ width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover' }}
                                />
                                <div>
                                  <span style={{ fontSize: '0.86rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>
                                    {post.authorName || 'Campus Member'}
                                  </span>
                                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                    {post.department || 'Campus'} • {new Date(post.createdAt).toLocaleDateString()}
                                  </span>
                                </div>
                              </div>
                              {renderPostTypeBadge(post.postType)}
                            </div>

                            {post.event?.title && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px', color: 'var(--accent-primary)', fontWeight: '700', fontSize: '0.92rem' }}>
                                <Calendar size={15} />
                                <span>{post.event.title}</span>
                              </div>
                            )}

                            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: '1.5', margin: '0 0 10px' }}>
                              {post.content}
                            </p>

                            <div style={{ display: 'flex', gap: '16px', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Heart size={13} /> {post.likesCount || (post.likes || []).length || 0}
                              </span>
                              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <MessageSquare size={13} /> {post.commentsCount || (post.comments || []).length || 0}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* ========================================================================= */}
              {/* TAB: POSTS ONLY                                                           */}
              {/* ========================================================================= */}
              {category === 'posts' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: '600' }}>
                      Showing {results.posts.length} of {counts.posts} posts
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {results.posts.map((post) => (
                      <div
                        key={post._id}
                        onClick={() => navigate(`/posts/${post._id}`)}
                        className="hive-card"
                        style={{ padding: '20px', borderRadius: '16px', background: 'var(--bg-surface)', cursor: 'pointer', transition: 'all 0.15s ease' }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <img
                              src={post.authorAvatar || `https://api.dicebear.com/7.x/identicon/svg?seed=${post.author?._id || post._id}`}
                              alt={post.authorName}
                              style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover' }}
                            />
                            <div>
                              <span style={{ fontSize: '0.9rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>
                                {post.authorName || 'Campus Member'}
                              </span>
                              <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                                {post.department || 'Campus'} • {new Date(post.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                          </div>
                          {renderPostTypeBadge(post.postType)}
                        </div>

                        {/* Event Post Details */}
                        {post.event?.title && (
                          <div style={{ padding: '12px', borderRadius: '12px', background: 'var(--bg-surface-secondary)', marginBottom: '10px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--accent-primary)', fontWeight: '700', fontSize: '0.94rem', marginBottom: '4px' }}>
                              <Calendar size={16} />
                              <span>{post.event.title}</span>
                            </div>
                            {post.event.location && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                <MapPin size={13} /> {post.event.location}
                              </div>
                            )}
                          </div>
                        )}

                        <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: '1.5', margin: '0 0 12px' }}>
                          {post.content}
                        </p>

                        {/* Media indicator / preview */}
                        {post.mediaUrl && post.postType === 'image' && (
                          <div style={{ marginBottom: '12px', borderRadius: '12px', overflow: 'hidden', maxHeight: '240px', background: '#000' }}>
                            <img src={post.mediaUrl} alt="Post media" style={{ width: '100%', height: '240px', objectFit: 'cover' }} />
                          </div>
                        )}

                        <div style={{ display: 'flex', gap: '18px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <Heart size={14} /> {post.likesCount || (post.likes || []).length || 0} likes
                          </span>
                          <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <MessageSquare size={14} /> {post.commentsCount || (post.comments || []).length || 0} comments
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ========================================================================= */}
              {/* TAB: PEOPLE ONLY                                                          */}
              {/* ========================================================================= */}
              {category === 'people' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: '600' }}>
                      Showing {results.people.length} of {counts.people} people
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: '14px' }}>
                    {results.people.map((p) => (
                      <div
                        key={p._id}
                        className="hive-card"
                        style={{ padding: '18px', borderRadius: '16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px', background: 'var(--bg-surface)' }}
                      >
                        <div onClick={() => navigate(`/profile/${p._id}`)} style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', cursor: 'pointer' }}>
                          <img
                            src={p.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${p._id}`}
                            alt={p.fullName}
                            style={{ width: '48px', height: '48px', borderRadius: '50%', objectFit: 'cover' }}
                          />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <span style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--text-primary)', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {p.fullName}
                            </span>
                            <span style={{ fontSize: '0.78rem', color: 'var(--accent-primary)', fontWeight: '600', display: 'block' }}>
                              {p.titleOrDesignation || p.role}
                            </span>
                            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block' }}>
                              {p.department || 'PSGCAS'}
                            </span>
                          </div>
                        </div>

                        {p.bio && (
                          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', lineHeight: '1.4' }}>
                            {p.bio}
                          </p>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '8px', borderTop: '1px solid var(--border-subtle-gray)' }}>
                          {renderConnectionButton(p)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ========================================================================= */}
              {/* TAB: COMMUNITIES ONLY                                                     */}
              {/* ========================================================================= */}
              {category === 'communities' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: '600' }}>
                      Showing {results.communities.length} of {counts.communities} communities
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: '14px' }}>
                    {results.communities.map((c) => (
                      <div
                        key={c._id}
                        className="hive-card"
                        style={{ padding: '18px', borderRadius: '16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px', background: 'var(--bg-surface)', cursor: 'pointer' }}
                        onClick={() => navigate(`/communities/${c.code || c.slug || c._id}`)}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                          <img
                            src={c.avatarUrl || 'https://api.dicebear.com/7.x/identicon/svg?seed=comm'}
                            alt={c.name}
                            style={{ width: '48px', height: '48px', borderRadius: '12px', objectFit: 'cover' }}
                          />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <span style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--text-primary)', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {c.name}
                            </span>
                            <span style={{ fontSize: '0.74rem', color: 'var(--accent-primary)', fontWeight: '700', textTransform: 'uppercase' }}>
                              {c.type || 'COMMUNITY'}
                            </span>
                            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block' }}>
                              {c.membersCount || 0} members {c.department ? `• ${c.department}` : ''}
                            </span>
                          </div>
                        </div>

                        {c.description && (
                          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', lineHeight: '1.4' }}>
                            {c.description}
                          </p>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '8px', borderTop: '1px solid var(--border-subtle-gray)' }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem', color: 'var(--accent-primary)', fontWeight: '700' }}>
                            View Community <ChevronRight size={14} />
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ========================================================================= */}
              {/* 5. PAGINATION CONTROLS                                                    */}
              {/* ========================================================================= */}
              {counts.total > 20 && (
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', marginTop: '16px' }}>
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="btn-secondary"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 16px',
                      borderRadius: '10px',
                      fontSize: '0.84rem',
                      fontWeight: '600',
                      opacity: page <= 1 ? 0.5 : 1,
                      cursor: page <= 1 ? 'not-allowed' : 'pointer'
                    }}
                  >
                    <ChevronLeft size={16} /> Previous
                  </button>

                  <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: '600' }}>
                    Page {page} of {Math.ceil(counts.total / 20)}
                  </span>

                  <button
                    disabled={page >= Math.ceil(counts.total / 20)}
                    onClick={() => setPage((p) => p + 1)}
                    className="btn-secondary"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 16px',
                      borderRadius: '10px',
                      fontSize: '0.84rem',
                      fontWeight: '600',
                      opacity: page >= Math.ceil(counts.total / 20) ? 0.5 : 1,
                      cursor: page >= Math.ceil(counts.total / 20) ? 'not-allowed' : 'pointer'
                    }}
                  >
                    Next <ChevronRight size={16} />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default SearchPage;
