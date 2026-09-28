import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { useCall } from '../context/CallContext';
import API from '../services/api';
import MusicPlayerRoom from '../components/chat/MusicPlayerRoom';
import {
  MessageSquare,
  Users,
  Hash,
  Send,
  X,
  UserPlus,
  Plus,
  Search,
  Phone,
  Video,
  Volume2,
  Music,
  Paperclip,
  Shield,
  ShieldCheck,
  Trash2,
  Building,
  AtSign,
  FileText,
  ArrowLeft,
  Info,
  Clock,
  CheckCheck,
  Smile
} from 'lucide-react';

const MessagesPage = () => {
  const { user } = useAuth();
  const { socket } = useNotifications();
  const { startCall } = useCall();
  const location = useLocation();
  const navigate = useNavigate();

  const userRole = (user?.role || '').toLowerCase();
  const isHODOrManagement = user?.role === 'admin' || user?.isManagement || ['staff', 'faculty'].includes(userRole);

  // Filter for conversation sidebar: 'all' | 'direct' | 'groups'
  const [activeFilter, setActiveFilter] = useState('all');

  // Direct Messaging State
  const [conversations, setConversations] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [selectedUserCanMessage, setSelectedUserCanMessage] = useState(true);
  const [selectedUserPrivacyReason, setSelectedUserPrivacyReason] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Groups & Channels State
  const [userGroups, setUserGroups] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [activeTabMode, setActiveTabMode] = useState('chat'); // 'chat' | 'music'

  const canManageGroupMembers = isHODOrManagement || (selectedGroup && (
    (selectedGroup.createdBy?._id && selectedGroup.createdBy._id.toString() === user?._id?.toString()) ||
    (selectedGroup.createdBy && selectedGroup.createdBy.toString() === user?._id?.toString())
  ));

  // Voice channel participants state
  const [voiceParticipantsMap, setVoiceParticipantsMap] = useState({});
  const [activeVoiceChannel, setActiveVoiceChannel] = useState(null);

  // Presence and typing maps
  const [onlineUsersMap, setOnlineUsersMap] = useState({});
  const [typingUsersMap, setTypingUsersMap] = useState({});

  // Modals & Drawers
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [isMemberPanelOpen, setIsMemberPanelOpen] = useState(false);

  // Create Group Form
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupType, setNewGroupType] = useState('batch');
  const [newGroupMemberAccess, setNewGroupMemberAccess] = useState('department_only');

  // Add Member Form
  const [availableUsers, setAvailableUsers] = useState([]);
  const [selectedMemberIds, setSelectedMemberIds] = useState([]);
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [loadingEligible, setLoadingEligible] = useState(false);
  const [addMemberError, setAddMemberError] = useState('');

  // Chat Stream State
  const [chatMessages, setChatMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [replyingTo, setReplyingTo] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // 1. Socket Event Listeners for Chat (using single global authenticated socket)
  useEffect(() => {
    if (!socket) return;

    const handlePresence = ({ userId, status }) => {
      setOnlineUsersMap((prev) => ({ ...prev, [userId]: status === 'online' }));
    };

    const handleTyping = ({ userId, userName, isTyping }) => {
      setTypingUsersMap((prev) => ({ ...prev, [userId]: isTyping ? userName : null }));
    };

    const handleNewMessage = (newMsg) => {
      setChatMessages((prev) => {
        if (prev.some((m) => m._id === newMsg._id)) return prev;
        return [...prev, newMsg];
      });
      setTimeout(scrollToBottom, 100);
    };

    const handleVoiceUpdate = ({ channelId, participants }) => {
      setVoiceParticipantsMap((prev) => ({
        ...prev,
        [channelId]: participants || []
      }));
    };

    const handleMemberAdded = () => {
      fetchCommunitiesAndGroups();
    };

    const handleMemberRemoved = ({ groupId }) => {
      fetchCommunitiesAndGroups();
      setUserGroups((prev) => prev.filter((g) => g._id.toString() !== groupId.toString()));
      if (selectedGroup?._id === groupId) {
        setSelectedGroup(null);
      }
    };

    socket.on('presence:update', handlePresence);
    socket.on('chat:user-typing', handleTyping);
    socket.on('chat:new-message', handleNewMessage);
    socket.on('message:new', handleNewMessage);
    socket.on('voice:participants-updated', handleVoiceUpdate);
    socket.on('group:member-added', handleMemberAdded);
    socket.on('group:member-removed', handleMemberRemoved);

    return () => {
      socket.off('presence:update', handlePresence);
      socket.off('chat:user-typing', handleTyping);
      socket.off('chat:new-message', handleNewMessage);
      socket.off('message:new', handleNewMessage);
      socket.off('voice:participants-updated', handleVoiceUpdate);
      socket.off('group:member-added', handleMemberAdded);
      socket.off('group:member-removed', handleMemberRemoved);
    };
  }, [socket, selectedGroup?._id]);

  // 2. Socket Room Join & Leave for active conversation
  useEffect(() => {
    if (!socket) return;

    let activeRoomId = null;
    if (selectedUser?._id && user?._id) {
      const convId = [user._id.toString(), selectedUser._id.toString()].sort().join('_');
      activeRoomId = `dm:${convId}`;
    } else if (selectedGroup?._id) {
      activeRoomId = `group:${selectedGroup._id}`;
    }

    if (activeRoomId) {
      socket.emit('chat:join-room', activeRoomId);
    }

    return () => {
      if (activeRoomId) {
        socket.emit('chat:leave-room', activeRoomId);
      }
    };
  }, [socket, selectedUser?._id, selectedGroup?._id, user?._id]);

  // 3. Fetch Conversations & Groups
  const fetchConversations = async (explicitDmId) => {
    try {
      const params = new URLSearchParams(location.search);
      const dmId = explicitDmId || params.get('dm');
      const res = await API.get('/messages/conversations' + (dmId ? `?dm=${dmId}` : ''));
      if (res.data?.success) {
        const convList = res.data.conversations || [];
        setConversations(convList);
        if (dmId) {
          const matched = convList.find((c) => (c.user?._id || c.user) === dmId);
          if (matched && matched.user) {
            setSelectedUser(matched.user);
            setSelectedGroup(null);
          }
        }
      }
    } catch (err) {
      console.error('Error fetching conversations:', err);
    }
  };

  const fetchCommunitiesAndGroups = async () => {
    try {
      const groupsRes = await API.get('/groups');
      if (groupsRes.data?.success) {
        const fetched = groupsRes.data.groups || [];
        setUserGroups(fetched);
      }
    } catch (err) {
      console.error('Error fetching groups:', err);
    }
  };

  useEffect(() => {
    fetchConversations();
    fetchCommunitiesAndGroups();
  }, []);

  // 4. Handle URL DM Parameter
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const dmUserId = params.get('dm');
    if (dmUserId) {
      setSelectedGroup(null);
      API.get(`/users/${dmUserId}`)
        .then((res) => {
          if (res.data?.success && res.data.user) {
            setSelectedUser(res.data.user);
          } else {
            setSelectedUser((prev) => (prev?._id === dmUserId ? prev : { _id: dmUserId, fullName: 'Campus Peer' }));
          }
        })
        .catch(() => {
          setSelectedUser((prev) => (prev?._id === dmUserId ? prev : { _id: dmUserId, fullName: 'Campus Peer' }));
        });
      fetchConversations(dmUserId);
    }
  }, [location.search]);

  // 5. Fetch Messages for Active Stream
  useEffect(() => {
    const fetchChatMessages = async () => {
      try {
        setLoadingMessages(true);
        if (selectedUser?._id) {
          const res = await API.get(`/messages/direct/${selectedUser._id}`);
          if (res.data?.success) {
            setChatMessages(res.data.messages || []);
            if (res.data.recipient) {
              setSelectedUser((prev) => ({ ...prev, ...res.data.recipient }));
            }
            setSelectedUserCanMessage(res.data.canMessage !== false);
            setSelectedUserPrivacyReason(res.data.messagePrivacyReason || null);
          }
        } else if (selectedGroup?._id) {
          setSelectedUserCanMessage(true);
          setSelectedUserPrivacyReason(null);
          const res = await API.get(`/messages/group/${selectedGroup._id}`);
          if (res.data?.success) {
            setChatMessages(res.data.messages || []);
          }
        }
      } catch (err) {
        console.error('Error fetching chat messages:', err);
        if (err.response?.status === 403) {
          setSelectedUserCanMessage(false);
          setSelectedUserPrivacyReason(
            err.response?.data?.message || 'This user does not accept direct messages from users they are not connected with.'
          );
        }
      } finally {
        setLoadingMessages(false);
        setTimeout(scrollToBottom, 120);
      }
    };

    if (selectedUser?._id || selectedGroup?._id) {
      fetchChatMessages();
    } else {
      setChatMessages([]);
    }
  }, [selectedUser?._id, selectedGroup?._id]);

  // 6. Handle Send Message
  const handleSendMessage = async (e) => {
    e?.preventDefault();
    if ((!inputMessage.trim() && !selectedFile) || isSending || (selectedUser && selectedUserCanMessage === false)) return;

    try {
      setIsSending(true);
      let mediaUrl = '';

      if (selectedFile) {
        const formData = new FormData();
        formData.append('file', selectedFile);
        try {
          const uploadRes = await API.post('/upload', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
          });
          if (uploadRes.data?.url) {
            mediaUrl = uploadRes.data.url;
          }
        } catch (uploadErr) {
          console.warn('File upload fallback:', uploadErr);
        }
      }

      if (selectedUser?._id) {
        const res = await API.post(`/messages/direct/${selectedUser._id}`, {
          text: inputMessage.trim(),
          mediaUrl,
          replyTo: replyingTo ? { messageId: replyingTo._id, authorName: replyingTo.authorName, text: replyingTo.text } : undefined
        });
        if (res.data?.success) {
          setChatMessages((prev) => [...prev, res.data.message]);
          setInputMessage('');
          setSelectedFile(null);
          setReplyingTo(null);
          setSelectedUserCanMessage(true);
          setSelectedUserPrivacyReason(null);
          fetchConversations();
          setTimeout(scrollToBottom, 100);
        }
      } else if (selectedGroup?._id) {
        const res = await API.post(`/messages/group/${selectedGroup._id}`, {
          text: inputMessage.trim(),
          mediaUrl,
          replyTo: replyingTo ? { messageId: replyingTo._id, authorName: replyingTo.authorName, text: replyingTo.text } : undefined
        });
        if (res.data?.success) {
          setChatMessages((prev) => [...prev, res.data.message]);
          if (socket) {
            socket.emit('chat:message-sent', { roomId: `group:${selectedGroup._id}`, message: res.data.message });
          }
          setInputMessage('');
          setSelectedFile(null);
          setReplyingTo(null);
          setTimeout(scrollToBottom, 100);
        }
      }
    } catch (err) {
      console.error('Error sending message:', err);
      if (err.response?.status === 403) {
        setSelectedUserCanMessage(false);
        setSelectedUserPrivacyReason(
          err.response?.data?.message || 'This user does not accept direct messages from users they are not connected with.'
        );
      }
    } finally {
      setIsSending(false);
    }
  };

  // Typing indicator handling
  const handleInputChange = (e) => {
    setInputMessage(e.target.value);
    if (!socket) return;

    let roomId = null;
    if (selectedUser?._id && user?._id) {
      const convId = [user._id.toString(), selectedUser._id.toString()].sort().join('_');
      roomId = `dm:${convId}`;
    } else if (selectedGroup?._id) {
      roomId = `group:${selectedGroup._id}`;
    }

    if (roomId) {
      socket.emit('chat:typing', { roomId, isTyping: true, userName: user?.fullName || 'User' });
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        socket.emit('chat:typing', { roomId, isTyping: false, userName: user?.fullName || 'User' });
      }, 1800);
    }
  };

  // 7. Call Initiation using Global Call System
  const handleInitiateCall = (roomType) => {
    if (selectedUser?._id) {
      const conversationId = [user._id, selectedUser._id].sort().join('_');
      startCall({
        recipientId: selectedUser._id,
        conversationId,
        roomType: roomType === 'video' ? 'direct_video' : 'direct_audio',
        title: `Call with ${selectedUser.fullName}`
      });
    } else if (selectedGroup?._id) {
      startCall({
        groupId: selectedGroup._id,
        roomType: roomType === 'video' ? 'group_video' : 'group_audio',
        title: `${selectedGroup.name} Call Room`
      });
    }
  };

  // 8. Voice Channel Toggle
  const handleToggleVoiceChannel = (chId) => {
    if (!socket || !selectedGroup?._id) return;
    if (activeVoiceChannel === chId) {
      socket.emit('voice:leave-channel', { channelId: chId, groupId: selectedGroup._id });
      setActiveVoiceChannel(null);
    } else {
      if (activeVoiceChannel) {
        socket.emit('voice:leave-channel', { channelId: activeVoiceChannel, groupId: selectedGroup._id });
      }
      socket.emit('voice:join-channel', { channelId: chId, groupId: selectedGroup._id, user });
      setActiveVoiceChannel(chId);
    }
  };

  // 9. Group Management Actions
  const handleCreateGroup = async (e) => {
    e.preventDefault();
    try {
      const res = await API.post('/groups', {
        name: newGroupName,
        description: newGroupDesc,
        type: newGroupType,
        memberAccess: newGroupMemberAccess,
        department: user?.department,
        privacy: 'private'
      });
      if (res.data?.success) {
        setNewGroupName('');
        setNewGroupDesc('');
        setNewGroupMemberAccess('department_only');
        setShowCreateGroupModal(false);
        fetchCommunitiesAndGroups();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Error creating group.');
    }
  };

  const fetchEligibleMembers = async (search = '') => {
    if (!selectedGroup?._id) return;
    setLoadingEligible(true);
    setAddMemberError('');
    try {
      const res = await API.get(`/groups/${selectedGroup._id}/eligible-members`, {
        params: { q: search }
      });
      if (res.data?.success) {
        setAvailableUsers(res.data.users || []);
      }
    } catch (err) {
      console.error('Error fetching eligible users:', err);
      setAddMemberError(err.response?.data?.message || 'Error fetching eligible users.');
    } finally {
      setLoadingEligible(false);
    }
  };

  const handleOpenAddMemberModal = () => {
    setShowAddMemberModal(true);
    setSelectedMemberIds([]);
    setMemberSearchQuery('');
    setAddMemberError('');
    fetchEligibleMembers('');
  };

  const handleAddMembersSubmit = async (e) => {
    e.preventDefault();
    if (!selectedGroup?._id || selectedMemberIds.length === 0) return;
    setAddMemberError('');
    try {
      const res = await API.post(`/groups/${selectedGroup._id}/members`, {
        memberIds: selectedMemberIds
      });
      if (res.data?.success) {
        setSelectedGroup(res.data.group);
        setShowAddMemberModal(false);
        setSelectedMemberIds([]);
        fetchCommunitiesAndGroups();
      }
    } catch (err) {
      setAddMemberError(err.response?.data?.message || 'Failed to add members.');
    }
  };

  const handleRemoveMember = async (targetUserId, targetName) => {
    if (!selectedGroup?._id) return;
    if (!window.confirm(`Are you sure you want to remove ${targetName} from "${selectedGroup.name}"?`)) return;
    try {
      const res = await API.delete(`/groups/${selectedGroup._id}/members/${targetUserId}`);
      if (res.data?.success) {
        setSelectedGroup(res.data.group);
        fetchCommunitiesAndGroups();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to remove member.');
    }
  };

  // Drag and drop handlers
  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragOver(true);
  };
  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragOver(false);
  };
  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setSelectedFile(e.dataTransfer.files[0]);
    }
  };

  // Group members categorization
  const members = selectedGroup?.members || [];
  const staffMembers = members.filter((m) => ['staff', 'admin'].includes((m.role || '').toLowerCase()));
  const facultyMembers = members.filter((m) => (m.role || '').toLowerCase() === 'faculty');
  const studentMembers = members.filter((m) => !['staff', 'faculty', 'admin'].includes((m.role || '').toLowerCase()));

  // Filtered lists
  const filteredConversations = conversations.filter((c) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      c.user?.fullName?.toLowerCase().includes(term) ||
      c.user?.username?.toLowerCase().includes(term) ||
      c.lastMessage?.text?.toLowerCase().includes(term)
    );
  });

  const filteredGroups = userGroups.filter((g) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return g.name?.toLowerCase().includes(term) || g.department?.toLowerCase().includes(term);
  });

  const hasActiveConversation = Boolean(selectedUser || selectedGroup);

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        maxHeight: '100%',
        minHeight: 0,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg-canvas)',
        padding: '16px',
        overflow: 'hidden'
      }}
    >
      <style>{`
        /* Universal Hidden Scrollbar */
        .hive-chat-scrollable {
          scrollbar-width: none !important;
          -ms-overflow-style: none !important;
        }
        .hive-chat-scrollable::-webkit-scrollbar {
          display: none !important;
          width: 0 !important;
          height: 0 !important;
        }

        .hive-chat-item {
          transition: background-color 0.15s ease, border-color 0.15s ease;
        }
        .hive-chat-item:hover {
          background-color: var(--bg-surface-hover);
        }
        .hive-chat-item.active {
          background-color: var(--accent-light-blue);
          border-color: var(--border-medium);
        }

        @media (max-width: 768px) {
          .hive-messages-sidebar {
            display: ${hasActiveConversation ? 'none !important' : 'flex !important'};
            width: 100% !important;
            max-width: 100% !important;
          }
          .hive-messages-main {
            display: ${hasActiveConversation ? 'flex !important' : 'none !important'};
            width: 100% !important;
          }
          .hive-messages-wrapper {
            padding: 8px !important;
          }
        }
      `}</style>

      {/* MAIN CHAT SHELL CARD */}
      <div
        className="hive-card"
        style={{
          width: '100%',
          height: '100%',
          maxHeight: '100%',
          minHeight: 0,
          display: 'flex',
          overflow: 'hidden',
          borderRadius: '16px',
          border: '1px solid var(--border-subtle-gray)',
          background: 'var(--bg-surface)',
          boxShadow: 'var(--shadow-sm)'
        }}
      >
        {/* ========================================================
            1. CONVERSATIONS SIDEBAR (LEFT PANE)
           ======================================================== */}
        <div
          className="hive-messages-sidebar"
          style={{
            width: '340px',
            minWidth: '300px',
            maxWidth: '380px',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            borderRight: '1px solid var(--border-subtle-gray)',
            background: 'var(--bg-surface)'
          }}
        >
          {/* SIDEBAR HEADER */}
          <div
            style={{
              padding: '16px 18px 12px 18px',
              borderBottom: '1px solid var(--border-subtle-gray)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px'
            }}
          >
            <div>
              <h2
                style={{
                  margin: 0,
                  fontSize: '1.25rem',
                  fontWeight: '700',
                  fontFamily: 'var(--font-heading)',
                  color: 'var(--text-primary)',
                  letterSpacing: '-0.02em'
                }}
              >
                Messages
              </h2>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {conversations.length} direct • {userGroups.length} groups
              </span>
            </div>

            {isHODOrManagement && (
              <button
                onClick={() => setShowCreateGroupModal(true)}
                className="btn-secondary"
                style={{
                  padding: '6px 12px',
                  fontSize: '0.76rem',
                  borderRadius: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
                title="Create Group"
              >
                <Plus size={14} />
                <span>New Group</span>
              </button>
            )}
          </div>

          {/* SEARCH BAR */}
          <div style={{ padding: '12px 16px 8px 16px' }}>
            <div style={{ position: 'relative' }}>
              <Search
                size={16}
                color="var(--text-muted)"
                style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }}
              />
              <input
                type="text"
                className="hive-input"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search conversations..."
                style={{
                  paddingLeft: '36px',
                  paddingRight: '12px',
                  paddingTop: '8px',
                  paddingBottom: '8px',
                  fontSize: '0.84rem'
                }}
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer'
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* SEGMENTED FILTER PILLS */}
          <div style={{ display: 'flex', gap: '6px', padding: '0 16px 10px 16px' }}>
            <button
              onClick={() => setActiveFilter('all')}
              className={`action-pill ${activeFilter === 'all' ? 'active' : ''}`}
              style={{ fontSize: '0.75rem', padding: '4px 10px' }}
            >
              All
            </button>
            <button
              onClick={() => setActiveFilter('direct')}
              className={`action-pill ${activeFilter === 'direct' ? 'active' : ''}`}
              style={{ fontSize: '0.75rem', padding: '4px 10px' }}
            >
              Direct ({conversations.length})
            </button>
            <button
              onClick={() => setActiveFilter('groups')}
              className={`action-pill ${activeFilter === 'groups' ? 'active' : ''}`}
              style={{ fontSize: '0.75rem', padding: '4px 10px' }}
            >
              Groups ({userGroups.length})
            </button>
          </div>

          {/* CONVERSATION LIST ITEMS */}
          <div
            className="hive-chat-scrollable"
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '6px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px'
            }}
          >
            {/* DIRECT MESSAGES LIST */}
            {(activeFilter === 'all' || activeFilter === 'direct') && (
              <>
                {activeFilter === 'all' && (
                  <div
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: '700',
                      color: 'var(--text-muted)',
                      textTransform: 'uppercase',
                      padding: '8px 8px 4px 8px',
                      letterSpacing: '0.04em'
                    }}
                  >
                    Direct Messages
                  </div>
                )}

                {filteredConversations.map((c) => {
                  const isSelected = selectedUser?._id === c.user?._id;
                  const isOnline = onlineUsersMap[c.user?._id];
                  return (
                    <div
                      key={c.user?._id}
                      onClick={() => {
                        setSelectedUser(c.user);
                        setSelectedGroup(null);
                        setSelectedUserCanMessage(true);
                        setSelectedUserPrivacyReason(null);
                      }}
                      className={`hive-chat-item ${isSelected ? 'active' : ''}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                        padding: '10px 12px',
                        borderRadius: '12px',
                        border: isSelected ? '1px solid var(--accent-primary)' : '1px solid transparent',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ position: 'relative', flexShrink: 0 }}>
                        <img
                          src={c.user?.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${c.user?.email || 'User'}`}
                          alt={c.user?.fullName}
                          style={{
                            width: '42px',
                            height: '42px',
                            borderRadius: '50%',
                            objectFit: 'cover',
                            background: 'var(--bg-surface-secondary)'
                          }}
                        />
                        {isOnline && (
                          <span
                            style={{
                              position: 'absolute',
                              bottom: '1px',
                              right: '1px',
                              width: '10px',
                              height: '10px',
                              borderRadius: '50%',
                              background: '#22c55e',
                              border: '2px solid var(--bg-surface)'
                            }}
                            title="Online"
                          />
                        )}
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '2px' }}>
                          <span
                            style={{
                              fontSize: '0.88rem',
                              fontWeight: isSelected ? '700' : '600',
                              color: isSelected ? 'var(--accent-primary)' : 'var(--text-primary)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }}
                          >
                            {c.user?.fullName}
                          </span>
                          {c.lastMessage?.createdAt && (
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-faint)', marginLeft: '6px' }}>
                              {new Date(c.lastMessage.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          )}
                        </div>

                        <div
                          style={{
                            fontSize: '0.78rem',
                            color: 'var(--text-secondary)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px'
                          }}
                        >
                          {c.user?.role && (
                            <span
                              style={{
                                fontSize: '0.68rem',
                                color: 'var(--text-muted)',
                                background: 'var(--bg-surface-secondary)',
                                padding: '1px 6px',
                                borderRadius: '4px'
                              }}
                            >
                              {c.user.role}
                            </span>
                          )}
                          <span>{c.lastMessage?.text || 'Start conversation...'}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {filteredConversations.length === 0 && (
                  <div style={{ padding: '16px 8px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                    No direct conversations found.
                  </div>
                )}
              </>
            )}

            {/* GROUPS LIST */}
            {(activeFilter === 'all' || activeFilter === 'groups') && (
              <>
                {activeFilter === 'all' && (
                  <div
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: '700',
                      color: 'var(--text-muted)',
                      textTransform: 'uppercase',
                      padding: '12px 8px 4px 8px',
                      letterSpacing: '0.04em'
                    }}
                  >
                    Department & Project Groups
                  </div>
                )}

                {filteredGroups.map((grp) => {
                  const isSelected = selectedGroup?._id === grp._id;
                  const hasVoiceParticipants = (voiceParticipantsMap['main-voice-lounge'] || []).length > 0;

                  return (
                    <div
                      key={grp._id}
                      onClick={() => {
                        setSelectedGroup(grp);
                        setSelectedUser(null);
                      }}
                      className={`hive-chat-item ${isSelected ? 'active' : ''}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                        padding: '10px 12px',
                        borderRadius: '12px',
                        border: isSelected ? '1px solid var(--accent-primary)' : '1px solid transparent',
                        cursor: 'pointer'
                      }}
                    >
                      <div
                        style={{
                          width: '42px',
                          height: '42px',
                          borderRadius: '12px',
                          background: isSelected ? 'var(--accent-primary)' : 'var(--accent-light-blue)',
                          color: isSelected ? '#ffffff' : 'var(--accent-light-blue-text)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}
                      >
                        <Hash size={20} />
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '2px' }}>
                          <span
                            style={{
                              fontSize: '0.88rem',
                              fontWeight: isSelected ? '700' : '600',
                              color: isSelected ? 'var(--accent-primary)' : 'var(--text-primary)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }}
                          >
                            {grp.name}
                          </span>
                          {hasVoiceParticipants && (
                            <span style={{ fontSize: '0.68rem', color: '#16a34a', display: 'flex', alignItems: 'center', gap: '3px' }}>
                              <Volume2 size={12} />
                              Voice
                            </span>
                          )}
                        </div>

                        <div
                          style={{
                            fontSize: '0.76rem',
                            color: 'var(--text-secondary)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                        >
                          {grp.department || 'Academic'} • {grp.members?.length || 1} members
                        </div>
                      </div>
                    </div>
                  );
                })}

                {filteredGroups.length === 0 && (
                  <div style={{ padding: '16px 8px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                    No groups available.
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* ========================================================
            2. ACTIVE CONVERSATION WORKSPACE (MIDDLE PANE)
           ======================================================== */}
        <div
          className="hive-messages-main"
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          style={{
            flex: 1,
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            background: 'var(--bg-surface)',
            position: 'relative',
            minWidth: 0
          }}
        >
          {/* DRAG-AND-DROP UPLOAD OVERLAY */}
          {isDragOver && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: 50,
                background: 'rgba(37, 99, 235, 0.12)',
                border: '2px dashed var(--accent-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--accent-primary)',
                fontSize: '1.1rem',
                fontWeight: '700',
                backdropFilter: 'blur(3px)'
              }}
            >
              Drop file here to upload as attachment
            </div>
          )}

          {!hasActiveConversation ? (
            /* EMPTY STATE: NO CONVERSATION SELECTED */
            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '40px 24px',
                textAlign: 'center',
                color: 'var(--text-muted)'
              }}
            >
              <div
                style={{
                  width: '72px',
                  height: '72px',
                  borderRadius: '50%',
                  background: 'var(--accent-light-blue)',
                  color: 'var(--accent-light-blue-text)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '16px'
                }}
              >
                <MessageSquare size={36} />
              </div>
              <h3
                style={{
                  fontSize: '1.25rem',
                  fontWeight: '700',
                  fontFamily: 'var(--font-heading)',
                  color: 'var(--text-primary)',
                  marginBottom: '6px'
                }}
              >
                Hive Messages
              </h3>
              <p style={{ maxWidth: '340px', fontSize: '0.875rem', lineHeight: '1.5', margin: 0 }}>
                Select a direct conversation or department group to start communicating with your campus network.
              </p>
            </div>
          ) : (
            /* ACTIVE CONVERSATION SELECTED */
            <>
              {/* CHAT HEADER */}
              <div
                style={{
                  height: '62px',
                  minHeight: '62px',
                  padding: '0 20px',
                  borderBottom: '1px solid var(--border-subtle-gray)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: 'var(--bg-surface)'
                }}
              >
                {/* LEFT: BACK BUTTON (MOBILE) & TITLE INFO */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                  <button
                    onClick={() => {
                      setSelectedUser(null);
                      setSelectedGroup(null);
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                      padding: '6px',
                      display: 'flex',
                      alignItems: 'center'
                    }}
                    title="Back to conversations"
                  >
                    <ArrowLeft size={18} />
                  </button>

                  {selectedUser ? (
                    <div style={{ position: 'relative', flexShrink: 0 }}>
                      <img
                        src={selectedUser.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${selectedUser.email || 'User'}`}
                        alt={selectedUser.fullName}
                        style={{ width: '38px', height: '38px', borderRadius: '50%', objectFit: 'cover' }}
                      />
                      {onlineUsersMap[selectedUser._id] && (
                        <span
                          style={{
                            position: 'absolute',
                            bottom: 0,
                            right: 0,
                            width: '10px',
                            height: '10px',
                            borderRadius: '50%',
                            background: '#22c55e',
                            border: '2px solid var(--bg-surface)'
                          }}
                        />
                      )}
                    </div>
                  ) : (
                    <div
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: '10px',
                        background: 'var(--accent-light-blue)',
                        color: 'var(--accent-light-blue-text)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}
                    >
                      <Hash size={20} />
                    </div>
                  )}

                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '0.96rem',
                        fontWeight: '700',
                        fontFamily: 'var(--font-heading)',
                        color: 'var(--text-primary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      {selectedUser?.fullName || selectedGroup?.name}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {selectedUser ? (
                        <>
                          <span style={{ textTransform: 'capitalize' }}>{selectedUser.role || 'Member'}</span>
                          <span>•</span>
                          <span>{onlineUsersMap[selectedUser._id] ? 'Online' : 'Offline'}</span>
                        </>
                      ) : (
                        <>
                          <span>{selectedGroup?.department || 'Department'}</span>
                          <span>•</span>
                          <span>{selectedGroup?.members?.length || 1} members</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* RIGHT: ACTION CONTROLS */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {/* Encrypted Badge */}
                  <div
                    style={{
                      display: 'none',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '0.72rem',
                      color: '#16a34a',
                      background: 'rgba(34, 197, 94, 0.12)',
                      padding: '4px 8px',
                      borderRadius: '10px',
                      fontWeight: '600'
                    }}
                    className="encrypted-badge-desktop"
                  >
                    <ShieldCheck size={13} />
                    <span>Encrypted</span>
                  </div>

                  {/* Group Voice Lounge / Music Toggle */}
                  {selectedGroup && (
                    <>
                      <button
                        onClick={() => handleToggleVoiceChannel('main-voice-lounge')}
                        className={`action-pill ${activeVoiceChannel === 'main-voice-lounge' ? 'active' : ''}`}
                        style={{ fontSize: '0.78rem', padding: '6px 10px' }}
                        title="Toggle Department Voice Lounge"
                      >
                        <Volume2 size={15} />
                        <span>Voice</span>
                      </button>

                      <button
                        onClick={() => setActiveTabMode(activeTabMode === 'music' ? 'chat' : 'music')}
                        className={`action-pill ${activeTabMode === 'music' ? 'active' : ''}`}
                        style={{ fontSize: '0.78rem', padding: '6px 10px' }}
                        title="Toggle Music Room"
                      >
                        <Music size={15} />
                        <span>Music</span>
                      </button>
                    </>
                  )}

                  {/* Audio Call */}
                  <button
                    onClick={() => handleInitiateCall('audio')}
                    aria-label="Start Audio Call"
                    className="btn-ghost"
                    style={{ padding: '8px', borderRadius: '50%' }}
                    title="Start Audio Call"
                  >
                    <Phone size={18} />
                  </button>

                  {/* Video Call */}
                  <button
                    onClick={() => handleInitiateCall('video')}
                    aria-label="Start Video Call"
                    className="btn-secondary"
                    style={{ padding: '6px 12px', fontSize: '0.8rem', borderRadius: '18px' }}
                    title="Start Video Call"
                  >
                    <Video size={16} />
                    <span>Call</span>
                  </button>

                  {/* Add Members Button for Groups */}
                  {selectedGroup && canManageGroupMembers && (
                    <button
                      onClick={handleOpenAddMemberModal}
                      className="btn-secondary"
                      style={{ padding: '6px 12px', fontSize: '0.78rem', borderRadius: '18px', display: 'flex', alignItems: 'center', gap: '5px' }}
                      title="Add Members to Group"
                    >
                      <UserPlus size={14} />
                      <span>Add Members</span>
                    </button>
                  )}

                  {/* Member Panel Drawer Toggle for Groups */}
                  {selectedGroup && (
                    <button
                      onClick={() => setIsMemberPanelOpen(!isMemberPanelOpen)}
                      className="btn-ghost"
                      style={{ padding: '8px', borderRadius: '50%' }}
                      title="Group Details & Members"
                    >
                      <Info size={18} />
                    </button>
                  )}
                </div>
              </div>

              {/* MUSIC LOUNGE OR CHAT STREAM */}
              {activeTabMode === 'music' && selectedGroup ? (
                <div style={{ flex: 1, overflow: 'hidden' }}>
                  <MusicPlayerRoom group={selectedGroup} currentUser={user} socket={socket} />
                </div>
              ) : (
                <div
                  className="hive-chat-scrollable"
                  style={{
                    flex: 1,
                    overflowY: 'auto',
                    padding: '20px 24px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px',
                    background: 'var(--bg-canvas)'
                  }}
                >
                  {loadingMessages ? (
                    <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '32px' }}>
                      Loading conversation...
                    </div>
                  ) : chatMessages.length === 0 ? (
                    <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '40px 0' }}>
                      <div
                        style={{
                          width: '48px',
                          height: '48px',
                          borderRadius: '50%',
                          background: 'var(--bg-surface)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          margin: '0 auto 12px auto',
                          boxShadow: 'var(--shadow-sm)'
                        }}
                      >
                        <MessageSquare size={22} color="var(--accent-primary)" />
                      </div>
                      <h4 style={{ margin: '0 0 4px 0', fontSize: '1.05rem', color: 'var(--text-primary)' }}>
                        No messages yet
                      </h4>
                      <p style={{ margin: 0, fontSize: '0.82rem' }}>
                        Send a message to start communicating with {selectedUser?.fullName || selectedGroup?.name}.
                      </p>
                    </div>
                  ) : (
                    chatMessages.map((msg, idx) => {
                      const isSelf = user && (msg.sender === user._id || msg.sender?._id === user._id);
                      return (
                        <div
                          key={msg._id || idx}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: isSelf ? 'flex-end' : 'flex-start',
                            maxWidth: '100%'
                          }}
                        >
                          {/* SENDER INFO (FOR INCOMING MESSAGES IN GROUPS) */}
                          {!isSelf && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', paddingLeft: '4px' }}>
                              <img
                                src={msg.authorAvatar || `https://api.dicebear.com/7.x/identicon/svg?seed=${msg.authorName || 'user'}`}
                                alt={msg.authorName}
                                style={{ width: '22px', height: '22px', borderRadius: '50%', objectFit: 'cover' }}
                              />
                              <span style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-secondary)' }}>
                                {msg.authorName}
                              </span>
                              {msg.badge && (
                                <span
                                  style={{
                                    fontSize: '0.65rem',
                                    fontWeight: '700',
                                    color: 'var(--accent-primary)',
                                    background: 'var(--accent-light-blue)',
                                    padding: '1px 5px',
                                    borderRadius: '4px'
                                  }}
                                >
                                  {msg.badge}
                                </span>
                              )}
                            </div>
                          )}

                          {/* MESSAGE BUBBLE */}
                          <div
                            style={{
                              maxWidth: '78%',
                              padding: '10px 14px',
                              borderRadius: isSelf ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                              background: isSelf ? 'var(--btn-primary-bg)' : 'var(--bg-surface)',
                              color: isSelf ? 'var(--btn-primary-text)' : 'var(--text-primary)',
                              border: isSelf ? 'none' : '1px solid var(--border-subtle-gray)',
                              boxShadow: 'var(--shadow-sm)',
                              position: 'relative'
                            }}
                          >
                            {/* REPLY QUOTE PREVIEW */}
                            {msg.replyTo && (
                              <div
                                style={{
                                  background: isSelf ? 'rgba(0, 0, 0, 0.15)' : 'var(--bg-surface-secondary)',
                                  borderLeft: `3px solid ${isSelf ? '#ffffff' : 'var(--accent-primary)'}`,
                                  padding: '4px 8px',
                                  borderRadius: '0 6px 6px 0',
                                  fontSize: '0.74rem',
                                  marginBottom: '6px',
                                  opacity: 0.95
                                }}
                              >
                                <span style={{ fontWeight: '700' }}>@{msg.replyTo.authorName}: </span>
                                <span>{msg.replyTo.text}</span>
                              </div>
                            )}

                            {/* MESSAGE TEXT */}
                            <div style={{ fontSize: '0.88rem', lineHeight: '1.45', wordBreak: 'break-word' }}>
                              {msg.text}
                            </div>

                            {/* MEDIA ATTACHMENT */}
                            {msg.mediaUrl && (
                              <div style={{ marginTop: '8px' }}>
                                {msg.mediaUrl.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                                  <img
                                    src={msg.mediaUrl}
                                    alt="Attachment"
                                    style={{
                                      maxWidth: '280px',
                                      maxHeight: '220px',
                                      borderRadius: '10px',
                                      objectFit: 'cover',
                                      border: '1px solid rgba(0,0,0,0.1)'
                                    }}
                                  />
                                ) : (
                                  <a
                                    href={msg.mediaUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '6px',
                                      padding: '8px 12px',
                                      borderRadius: '8px',
                                      background: isSelf ? 'rgba(255,255,255,0.2)' : 'var(--bg-surface-secondary)',
                                      color: isSelf ? '#ffffff' : 'var(--accent-primary)',
                                      textDecoration: 'none',
                                      fontSize: '0.78rem',
                                      fontWeight: '600'
                                    }}
                                  >
                                    <FileText size={15} />
                                    <span>Download Attachment</span>
                                  </a>
                                )}
                              </div>
                            )}

                            {/* TIMESTAMP & STATUS */}
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'flex-end',
                                gap: '4px',
                                fontSize: '0.68rem',
                                color: isSelf ? 'rgba(255,255,255,0.75)' : 'var(--text-faint)',
                                marginTop: '4px'
                              }}
                            >
                              <span>
                                {msg.createdAt ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                              </span>
                              {isSelf && <CheckCheck size={12} />}
                            </div>
                          </div>

                          {/* QUICK REPLY TRIGGER */}
                          <button
                            onClick={() => setReplyingTo(msg)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: 'var(--text-faint)',
                              cursor: 'pointer',
                              fontSize: '0.7rem',
                              marginTop: '2px',
                              padding: '2px 6px'
                            }}
                          >
                            Reply
                          </button>
                        </div>
                      );
                    })
                  )}

                  {/* TYPING INDICATOR */}
                  {selectedUser && typingUsersMap[selectedUser._id] && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.78rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                      <span>{typingUsersMap[selectedUser._id]} is typing...</span>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>
              )}

              {/* MESSAGE COMPOSER */}
              {activeTabMode === 'chat' && (
                <div
                  style={{
                    padding: '12px 20px',
                    borderTop: '1px solid var(--border-subtle-gray)',
                    background: 'var(--bg-surface)'
                  }}
                >
                  {/* DIRECT MESSAGE RESTRICTION WARNING */}
                  {selectedUser && selectedUserCanMessage === false ? (
                    <div
                      style={{
                        background: 'var(--bg-surface-secondary)',
                        border: '1px solid rgba(239, 68, 68, 0.35)',
                        borderRadius: '12px',
                        padding: '12px 16px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px'
                      }}
                    >
                      <ShieldCheck size={20} color="#ef4444" style={{ flexShrink: 0 }} />
                      <div>
                        <div style={{ fontWeight: '700', fontSize: '0.86rem', color: '#ef4444' }}>
                          Direct Messaging Restricted
                        </div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                          {selectedUserPrivacyReason || 'This user only accepts direct messages from connected users.'}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* REPLYING BANNER */}
                      {replyingTo && (
                        <div
                          style={{
                            background: 'var(--bg-surface-secondary)',
                            border: '1px solid var(--border-subtle-gray)',
                            borderBottom: 'none',
                            borderRadius: '12px 12px 0 0',
                            padding: '6px 12px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            fontSize: '0.78rem',
                            color: 'var(--text-secondary)'
                          }}
                        >
                          <span>
                            Replying to <strong style={{ color: 'var(--text-primary)' }}>@{replyingTo.authorName}</strong>: {replyingTo.text}
                          </span>
                          <button
                            onClick={() => setReplyingTo(null)}
                            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      )}

                      {/* ATTACHED FILE BANNER */}
                      {selectedFile && (
                        <div
                          style={{
                            background: 'var(--accent-light-blue)',
                            color: 'var(--accent-light-blue-text)',
                            borderRadius: '12px 12px 0 0',
                            padding: '6px 12px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            fontSize: '0.78rem',
                            fontWeight: '600'
                          }}
                        >
                          <span>📎 Attached: {selectedFile.name}</span>
                          <button
                            onClick={() => setSelectedFile(null)}
                            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      )}

                      {/* INPUT ROW */}
                      <form
                        onSubmit={handleSendMessage}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border-subtle-gray)',
                          borderRadius: replyingTo || selectedFile ? '0 0 16px 16px' : '16px',
                          padding: '6px 12px',
                          boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.02)'
                        }}
                      >
                        <input
                          type="file"
                          ref={fileInputRef}
                          onChange={(e) => e.target.files && setSelectedFile(e.target.files[0])}
                          style={{ display: 'none' }}
                        />

                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--text-muted)',
                            cursor: 'pointer',
                            padding: '6px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: '50%'
                          }}
                          title="Attach Document or Image"
                        >
                          <Paperclip size={18} />
                        </button>

                        <input
                          type="text"
                          value={inputMessage}
                          onChange={handleInputChange}
                          placeholder={selectedGroup ? `Message #${selectedGroup.name}...` : `Message @${selectedUser?.fullName || 'peer'}...`}
                          style={{
                            flex: 1,
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--text-primary)',
                            fontSize: '0.88rem',
                            outline: 'none',
                            fontFamily: 'var(--font-main)'
                          }}
                        />

                        <button
                          type="submit"
                          disabled={isSending || (!inputMessage.trim() && !selectedFile)}
                          className="btn-primary"
                          style={{
                            padding: '8px 14px',
                            borderRadius: '14px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            fontSize: '0.84rem'
                          }}
                        >
                          <span>Send</span>
                          <Send size={15} />
                        </button>
                      </form>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* ========================================================
            3. GROUP MEMBERS & DETAILS PANEL (COLLAPSIBLE RIGHT DRAWER)
           ======================================================== */}
        {selectedGroup && isMemberPanelOpen && (
          <div
            className="hive-chat-scrollable"
            style={{
              width: '280px',
              height: '100%',
              borderLeft: '1px solid var(--border-subtle-gray)',
              background: 'var(--bg-surface)',
              overflowY: 'auto',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.88rem', fontWeight: '700', fontFamily: 'var(--font-heading)', color: 'var(--text-primary)' }}>
                Group Details
              </span>
              <button
                onClick={() => setIsMemberPanelOpen(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={16} />
              </button>
            </div>

            {/* DESCRIPTION */}
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
              {selectedGroup.description || 'Academic coordination and project discussion group.'}
            </div>

            {/* MEMBER ACCESS RULE BADGE */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 10px',
                borderRadius: '8px',
                background: selectedGroup.memberAccess === 'external_allowed' ? 'rgba(16, 185, 129, 0.08)' : 'rgba(37, 99, 235, 0.08)',
                border: `1px solid ${selectedGroup.memberAccess === 'external_allowed' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(37, 99, 235, 0.2)'}`,
                fontSize: '0.74rem',
                fontWeight: 600,
                color: selectedGroup.memberAccess === 'external_allowed' ? '#10b981' : 'var(--accent-primary)'
              }}
            >
              <Shield size={14} />
              <span>
                {selectedGroup.memberAccess === 'external_allowed'
                  ? 'External Members Allowed'
                  : `Department Only (${selectedGroup.department || user?.department || 'Department'})`}
              </span>
            </div>

            <div style={{ height: '1px', background: 'var(--border-subtle-gray)' }} />

            {/* MEMBERS HEADER WITH ADD BUTTON */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Members ({members.length})
              </span>
              {canManageGroupMembers && (
                <button
                  onClick={handleOpenAddMemberModal}
                  className="btn-secondary"
                  style={{ fontSize: '0.72rem', padding: '4px 8px' }}
                >
                  <UserPlus size={12} />
                  <span>Add</span>
                </button>
              )}
            </div>

            {/* STAFF LIST */}
            {staffMembers.length > 0 && (
              <div>
                <div style={{ fontSize: '0.68rem', fontWeight: '700', color: '#d97706', textTransform: 'uppercase', marginBottom: '6px' }}>
                  👑 Staff & Admins — {staffMembers.length}
                </div>
                {staffMembers.map((m) => (
                  <div key={m._id} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 0' }}>
                    <img src={m.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${m.email}`} alt={m.fullName} style={{ width: '26px', height: '26px', borderRadius: '50%' }} />
                    <span style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-primary)' }}>{m.fullName}</span>
                  </div>
                ))}
              </div>
            )}

            {/* FACULTY LIST */}
            {facultyMembers.length > 0 && (
              <div>
                <div style={{ fontSize: '0.68rem', fontWeight: '700', color: 'var(--accent-primary)', textTransform: 'uppercase', marginBottom: '6px' }}>
                  🎓 Faculty Advisors — {facultyMembers.length}
                </div>
                {facultyMembers.map((m) => (
                  <div key={m._id} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 0' }}>
                    <img src={m.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${m.email}`} alt={m.fullName} style={{ width: '26px', height: '26px', borderRadius: '50%' }} />
                    <span style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-primary)' }}>{m.fullName}</span>
                  </div>
                ))}
              </div>
            )}

            {/* STUDENTS LIST */}
            <div>
              <div style={{ fontSize: '0.68rem', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
                Students — {studentMembers.length}
              </div>
              {studentMembers.map((m) => (
                <div key={m._id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <img src={m.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${m.email}`} alt={m.fullName} style={{ width: '26px', height: '26px', borderRadius: '50%' }} />
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-primary)' }}>{m.fullName}</span>
                  </div>

                  {isHODOrManagement && (
                    <button
                      onClick={() => handleRemoveMember(m._id, m.fullName)}
                      style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '2px' }}
                      title="Remove member"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* CREATE BATCH GROUP MODAL */}
      {showCreateGroupModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 99999, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <form onSubmit={handleCreateGroup} className="hive-card" style={{ width: '100%', maxWidth: '440px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '700', fontFamily: 'var(--font-heading)' }}>
                Create Department Group
              </h3>
              <button type="button" onClick={() => setShowCreateGroupModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Group Name</label>
              <input
                type="text"
                className="hive-input"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="e.g. MCA 2026 Batch"
                required
              />
            </div>

            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Group Type</label>
              <select
                className="hive-input"
                value={newGroupType}
                onChange={(e) => setNewGroupType(e.target.value)}
              >
                <option value="batch">Academic Batch (e.g. MCA 2026)</option>
                <option value="department_group">Department Group (e.g. Placement Cell)</option>
                <option value="custom_group">Project Discussion Group</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Group Member Access Rule</label>
              <select
                className="hive-input"
                value={newGroupMemberAccess}
                onChange={(e) => setNewGroupMemberAccess(e.target.value)}
              >
                <option value="department_only">Department Only (Restricted to {user?.department || 'Department'} members)</option>
                <option value="external_allowed">External Allowed (Any verified college member can join)</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Description</label>
              <textarea
                className="hive-input"
                value={newGroupDesc}
                onChange={(e) => setNewGroupDesc(e.target.value)}
                placeholder="Group purpose and academic guidelines..."
                rows={3}
                style={{ borderRadius: '12px' }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
              <button type="button" onClick={() => setShowCreateGroupModal(false)} className="btn-ghost">
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                Create Group
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ADD MEMBER MODAL */}
      {showAddMemberModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 99999, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <form onSubmit={handleAddMembersSubmit} className="hive-card" style={{ width: '100%', maxWidth: '460px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '700', fontFamily: 'var(--font-heading)' }}>
                Add Members to #{selectedGroup?.name}
              </h3>
              <button type="button" onClick={() => setShowAddMemberModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            {/* Access Rule Banner */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 12px',
                borderRadius: '8px',
                background: selectedGroup?.memberAccess === 'external_allowed' ? 'rgba(16, 185, 129, 0.08)' : 'rgba(37, 99, 235, 0.08)',
                border: `1px solid ${selectedGroup?.memberAccess === 'external_allowed' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(37, 99, 235, 0.2)'}`,
                fontSize: '0.76rem',
                fontWeight: 600,
                color: selectedGroup?.memberAccess === 'external_allowed' ? '#10b981' : 'var(--accent-primary)'
              }}
            >
              <Shield size={14} />
              <span>
                {selectedGroup?.memberAccess === 'external_allowed'
                  ? 'External Allowed: You can add any registered Hive college user.'
                  : `Department Only: Only students and staff from "${selectedGroup?.department || user?.department}" can be added.`}
              </span>
            </div>

            {/* Search Input */}
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                className="hive-input"
                style={{ paddingLeft: '34px', fontSize: '0.84rem' }}
                placeholder="🔍 Search students or staff..."
                value={memberSearchQuery}
                onChange={(e) => {
                  setMemberSearchQuery(e.target.value);
                  fetchEligibleMembers(e.target.value);
                }}
              />
            </div>

            {/* Error Message Banner */}
            {addMemberError && (
              <div style={{ padding: '8px 12px', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)', color: '#ef4444', fontSize: '0.78rem' }}>
                {addMemberError}
              </div>
            )}

            {/* Members List */}
            <div className="hive-chat-scrollable" style={{ maxHeight: '240px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {loadingEligible ? (
                <div style={{ padding: '24px', color: 'var(--text-muted)', fontSize: '0.84rem', textAlign: 'center' }}>
                  Searching eligible members...
                </div>
              ) : availableUsers.length === 0 ? (
                <div style={{ padding: '24px', color: 'var(--text-muted)', fontSize: '0.84rem', textAlign: 'center' }}>
                  {memberSearchQuery ? 'No matching eligible members found.' : 'No available eligible members to add.'}
                </div>
              ) : (
                availableUsers.map((u) => {
                  const isChecked = selectedMemberIds.includes(u._id);
                  return (
                    <label
                      key={u._id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        background: isChecked ? 'var(--accent-light-blue)' : 'var(--bg-surface-secondary)',
                        border: isChecked ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle-gray)',
                        cursor: 'pointer',
                        transition: 'background 0.15s ease'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {
                          if (isChecked) {
                            setSelectedMemberIds(selectedMemberIds.filter((id) => id !== u._id));
                          } else {
                            setSelectedMemberIds([...selectedMemberIds, u._id]);
                          }
                        }}
                      />
                      <img src={u.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${u.email}`} alt={u.fullName} style={{ width: '28px', height: '28px', borderRadius: '50%' }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '0.84rem', fontWeight: '600', color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {u.fullName}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {u.role} • {u.department || 'General'}
                        </div>
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle-gray)' }}>
              <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                {selectedMemberIds.length} user(s) selected
              </span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" onClick={() => setShowAddMemberModal(false)} className="btn-ghost">
                  Cancel
                </button>
                <button type="submit" disabled={selectedMemberIds.length === 0} className="btn-primary">
                  Add Selected ({selectedMemberIds.length})
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default MessagesPage;
