import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import CallModal from '../components/chat/CallModal';
import IncomingCallModal from '../components/chat/IncomingCallModal';
import MusicPlayerRoom from '../components/chat/MusicPlayerRoom';
import {
  MessageSquare,
  Users,
  ChevronDown,
  ChevronRight,
  Hash,
  Send,
  Info,
  X,
  UserPlus,
  UserCheck,
  Plus,
  Check,
  Search,
  Phone,
  Video,
  Volume2,
  Music,
  Smile,
  Paperclip,
  ShieldCheck,
  Pin,
  Trash2,
  Mic,
  Building,
  AtSign,
  FileText
  FileText,
  Menu
} from 'lucide-react';

const MessagesPage = () => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const userRole = (user?.role || '').toLowerCase();
  const isHODOrManagement = user?.role === 'admin' || user?.isManagement || ['staff', 'faculty'].includes(userRole);

  // Active Space: 'dm' | 'department' | 'club'
  const [activeSpace, setActiveSpace] = useState('dm');

  // Direct Messaging State
  const [conversations, setConversations] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [selectedUserCanMessage, setSelectedUserCanMessage] = useState(true);
  const [selectedUserPrivacyReason, setSelectedUserPrivacyReason] = useState(null);
  const [userSearchTerm, setUserSearchTerm] = useState('');

  // Groups & Channels State
  const [userGroups, setUserGroups] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [activeChannelId, setActiveChannelId] = useState('general');
  const [activeTabMode, setActiveTabMode] = useState('chat'); // 'chat' | 'music'

  // Collapsible categories state
  const [collapsedCategories, setCollapsedCategories] = useState({});

  // Voice channel participants state { [channelId]: [{ userId, fullName, avatarUrl, role }] }
  const [voiceParticipantsMap, setVoiceParticipantsMap] = useState({});
  const [activeVoiceChannel, setActiveVoiceChannel] = useState(null);

  // Real-Time Socket instance
  const [socket, setSocket] = useState(null);
  const [onlineUsersMap, setOnlineUsersMap] = useState({});
  const [typingUsersMap, setTypingUsersMap] = useState({});

  // Active WebRTC Call Modal State
  const [activeCallRoom, setActiveCallRoom] = useState(null);
  const [incomingCall, setIncomingCall] = useState(null);

  // Modals
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [showPinnedDrawer, setShowPinnedDrawer] = useState(false);
  const [mobileShowSidebar, setMobileShowSidebar] = useState(false);

  // Create Group Form
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupType, setNewGroupType] = useState('batch');

  // Add Member Form
  const [availableUsers, setAvailableUsers] = useState([]);
  const [selectedMemberIds, setSelectedMemberIds] = useState([]);
  const [memberSearchTerm, setMemberSearchTerm] = useState('');

  // Chat Stream State
  const [chatMessages, setChatMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [replyingTo, setReplyingTo] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragOver, setIsDragOver] = useState(false);

  // Member Panel State
  const [isMemberPanelOpen, setIsMemberPanelOpen] = useState(true);

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // Socket Connection Setup
  useEffect(() => {
    if (window.io) {
      const token = localStorage.getItem('hive_token');
      const socketUrl = import.meta.env.VITE_SOCKET_URL || (window.location.hostname === 'localhost' ? 'http://localhost:5000' : window.location.origin);
      const sk = window.io(socketUrl, {
        auth: { token },
        transports: ['websocket', 'polling']
      });

      sk.on('presence:update', ({ userId, status }) => {
        setOnlineUsersMap((prev) => ({ ...prev, [userId]: status === 'online' }));
      });

      sk.on('chat:user-typing', ({ userId, userName, isTyping }) => {
        setTypingUsersMap((prev) => ({ ...prev, [userId]: isTyping ? userName : null }));
      });

      sk.on('chat:new-message', (newMsg) => {
        setChatMessages((prev) => {
          if (prev.some(m => m._id === newMsg._id)) return prev;
          return [...prev, newMsg];
        });
        setTimeout(scrollToBottom, 100);
      });

      sk.on('message:new', (newMsg) => {
        setChatMessages((prev) => {
          if (prev.some(m => m._id === newMsg._id)) return prev;
          return [...prev, newMsg];
        });
        setTimeout(scrollToBottom, 100);
      });

      sk.on('voice:participants-updated', ({ channelId, participants }) => {
        setVoiceParticipantsMap((prev) => ({
          ...prev,
          [channelId]: participants || []
        }));
      });

      sk.on('group:member-added', () => {
        fetchCommunitiesAndGroups();
      });

      sk.on('group:member-removed', ({ groupId }) => {
        fetchCommunitiesAndGroups();
        setUserGroups((prev) => prev.filter(g => g._id.toString() !== groupId.toString()));
        if (selectedGroup?._id === groupId) {
          setSelectedGroup(null);
        }
      });

      sk.on('call:incoming', (data) => {
        setIncomingCall(data);
      });

      sk.on('call:cancelled', () => {
        setIncomingCall(null);
      });

      sk.on('call:rejected', () => {
        setIncomingCall(null);
        setActiveCallRoom(null);
      });

      sk.on('call:accepted', (data) => {
        setIncomingCall(null);
        if (data.callRoom) {
          setActiveCallRoom(data.callRoom);
        }
      });

      setSocket(sk);

      return () => {
        sk.disconnect();
      };
    }
  }, []);

  // Socket Room Joining Effect
  useEffect(() => {
    if (!socket) return;

    let activeRoomId = null;
    if (activeSpace === 'dm' && selectedUser?._id && user?._id) {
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
  }, [socket, activeSpace, selectedUser?._id, selectedGroup?._id, user?._id]);

  // Fetch 1-on-1 Conversations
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
          }
        } else if (!selectedUser && convList.length > 0 && activeSpace === 'dm') {
          setSelectedUser(convList[0].user);
        }
      }
    } catch (err) {
      console.error('Error fetching conversations:', err);
    }
  };

  // Fetch Groups
  const fetchCommunitiesAndGroups = async () => {
    try {
      const groupsRes = await API.get('/groups');
      if (groupsRes.data?.success) {
        const fetched = groupsRes.data.groups || [];
        setUserGroups(fetched);
        if (!selectedGroup && fetched.length > 0 && activeSpace !== 'dm') {
          setSelectedGroup(fetched[0]);
        }
      }
    } catch (err) {
      console.error('Error fetching groups:', err);
    }
  };

  useEffect(() => {
    fetchConversations();
    fetchCommunitiesAndGroups();
  }, []);

  // Handle URL DM Parameter
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const dmUserId = params.get('dm');
    if (dmUserId) {
      setActiveSpace('dm');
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

  // Fetch Active Chat Stream
  useEffect(() => {
    const fetchChatMessages = async () => {
      try {
        setLoadingMessages(true);
        if (activeSpace === 'dm' && selectedUser?._id) {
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
        setTimeout(scrollToBottom, 150);
      }
    };

    fetchChatMessages();
  }, [activeSpace, selectedUser?._id, selectedGroup?._id]);

  // Send Message with optional File Upload & Reply
  const handleSendMessage = async (e) => {
    e?.preventDefault();
    if ((!inputMessage.trim() && !selectedFile) || isSending || (activeSpace === 'dm' && selectedUserCanMessage === false)) return;

    try {
      setIsSending(true);
      let mediaUrl = '';

      // Handle File Upload if selected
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
          console.warn('File upload skipped or fallback to text message:', uploadErr);
        }
      }

      if (activeSpace === 'dm' && selectedUser?._id) {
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

  // Initiate Call Modal (1-to-1 or Group)
  const handleStartCall = async (roomType) => {
    try {
      let payload = { roomType };
      if (activeSpace === 'dm' && selectedUser?._id) {
        const conversationId = [user._id, selectedUser._id].sort().join('_');
        payload.conversationId = conversationId;
        payload.title = `Direct Call with ${selectedUser.fullName}`;
      } else if (selectedGroup?._id) {
        payload.groupId = selectedGroup._id;
        payload.title = `${selectedGroup.name} Call Room`;
      }

      const res = await API.post('/calls/initiate', payload);
      if (res.data?.success && res.data.callRoom) {
        setActiveCallRoom(res.data.callRoom);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to initiate call.');
    }
  };

  // Voice Channel Join / Leave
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

  // Create Batch Group (HOD / Management / Faculty)
  const handleCreateGroup = async (e) => {
    e.preventDefault();
    try {
      const res = await API.post('/groups', {
        name: newGroupName,
        description: newGroupDesc,
        type: newGroupType,
        department: user?.department,
        privacy: 'private'
      });

      if (res.data?.success) {
        setNewGroupName('');
        setNewGroupDesc('');
        setShowCreateGroupModal(false);
        fetchCommunitiesAndGroups();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Error creating group.');
    }
  };

  // Open Add Member Modal for HOD/Admin
  const handleOpenAddMemberModal = async () => {
    try {
      setShowAddMemberModal(true);
      const res = await API.get(`/search?type=people&department=${encodeURIComponent(user?.department || '')}`);
      if (res.data?.results?.people) {
        // Filter out users already in selectedGroup
        const currentMemberIds = new Set((selectedGroup?.members || []).map(m => (typeof m === 'object' ? m._id : m).toString()));
        const filtered = res.data.results.people.filter(p => !currentMemberIds.has(p._id.toString()));
        setAvailableUsers(filtered);
      }
    } catch (err) {
      console.error('Error fetching available users:', err);
    }
  };

  // Submit Add Members
  const handleAddMembersSubmit = async (e) => {
    e.preventDefault();
    if (!selectedGroup?._id || selectedMemberIds.length === 0) return;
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
      alert(err.response?.data?.message || 'Failed to add members.');
    }
  };

  // Remove Member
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

  // Drag and Drop File Handlers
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

  // Group members categorized by Role
  const members = selectedGroup?.members || [];
  const staffMembers = members.filter(m => ['staff', 'admin'].includes((m.role || '').toLowerCase()));
  const facultyMembers = members.filter(m => (m.role || '').toLowerCase() === 'faculty');
  const studentMembers = members.filter(m => !['staff', 'faculty', 'admin'].includes((m.role || '').toLowerCase()));

  return (
    <div style={{ width: '100%', height: 'calc(100vh - 60px)', margin: 0, padding: 0, overflow: 'hidden' }}>
    <div
      style={{
        width: '100%',
        height: '100%',
        maxHeight: '100%',
        minHeight: 0,
        margin: 0,
        padding: 0,
        overflow: 'hidden',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        flex: 1
      }}
    >
      <style>{`
        .discord-app-layout {
          display: grid;
          grid-template-columns: 68px 240px 1fr 260px;
          grid-template-rows: 100%;
          height: 100%;
          max-height: 100%;
          width: 100%;
          min-height: 0;
          background: #313338;
          color: #dbdee1;
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
          overflow: hidden;
          box-sizing: border-box;
          position: relative;
        }

        .discord-app-layout.member-panel-closed {
          grid-template-columns: 68px 240px 1fr 0px !important;
        }

        @media (max-width: 1024px) {
          .discord-app-layout {
            grid-template-columns: 68px 240px 1fr 0px !important;
          }
        }

        @media (max-width: 768px) {
          .discord-app-layout {
            grid-template-columns: 1fr !important;
          }
          .discord-space-bar, .discord-channel-bar, .discord-member-panel {
          .discord-space-bar, .discord-member-panel {
            display: none !important;
          }
          .discord-channel-bar {
            display: none !important;
          }
          .discord-channel-bar.mobile-visible {
            display: flex !important;
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            bottom: 0 !important;
            width: 280px !important;
            max-width: 85vw !important;
            height: 100% !important;
            z-index: 150 !important;
            box-shadow: 4px 0 24px rgba(0, 0, 0, 0.6) !important;
          }
          .mobile-channel-toggle-btn {
            display: inline-flex !important;
          }
          .mobile-sidebar-backdrop {
            display: block !important;
            position: fixed !important;
            inset: 0 !important;
            background: rgba(0, 0, 0, 0.6) !important;
            z-index: 140 !important;
          }
        }

        /* Custom Scrollbar for Discord Vibe */
        ::-webkit-scrollbar {
          width: 8px;
          height: 8px;
        .mobile-sidebar-backdrop {
          display: none;
        }
        ::-webkit-scrollbar-track {
          background: #2b2d31;

        /* Universal Cross-Browser Hidden Scrollbar Rules (Scrollable, NO visible scrollbar) */
        .hide-scrollbar,
        .discord-space-bar,
        .discord-channel-list,
        .discord-messages-stream,
        .discord-member-panel {
          scrollbar-width: none !important; /* Firefox */
          -ms-overflow-style: none !important; /* IE 10+ and Edge */
        }
        ::-webkit-scrollbar-thumb {
          background: #1a1b1e;
          border-radius: 4px;

        .hide-scrollbar::-webkit-scrollbar,
        .discord-space-bar::-webkit-scrollbar,
        .discord-channel-list::-webkit-scrollbar,
        .discord-messages-stream::-webkit-scrollbar,
        .discord-member-panel::-webkit-scrollbar {
          display: none !important; /* WebKit (Chrome, Safari, Edge) */
          width: 0 !important;
          height: 0 !important;
        }
        ::-webkit-scrollbar-thumb:hover {
          background: #111214;
        }
      `}</style>

      <div className={`discord-app-layout ${!isMemberPanelOpen ? 'member-panel-closed' : ''}`}>
        
        {/* ==================== 1. DISCORD SPACE / SERVER BAR (LEFTMOST) ==================== */}
        <div
          className="discord-space-bar"
          className="discord-space-bar hide-scrollbar"
          style={{
            background: '#1e1f22',
            padding: '12px 0',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '10px',
            borderRight: '1px solid #111214'
            borderRight: '1px solid #111214',
            height: '100%',
            maxHeight: '100%',
            minHeight: 0,
            overflowY: 'auto',
            boxSizing: 'border-box'
          }}
        >
          {/* Direct Messages Icon */}
          <div
            onClick={() => { setActiveSpace('dm'); setSelectedGroup(null); }}
            title="Direct Messages"
            style={{
              width: '48px',
              height: '48px',
              borderRadius: activeSpace === 'dm' ? '16px' : '24px',
              background: activeSpace === 'dm' ? 'var(--accent-primary)' : '#313338',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              position: 'relative'
            }}
          >
            <AtSign size={22} />
            {activeSpace === 'dm' && (
              <span style={{ position: 'absolute', left: '-12px', top: '14px', width: '4px', height: '20px', background: '#ffffff', borderRadius: '0 4px 4px 0' }} />
            )}
          </div>

          <div style={{ width: '32px', height: '2px', background: '#35363c', borderRadius: '1px' }} />

          {/* Department Space Icon */}
          <div
            onClick={() => { setActiveSpace('department'); if (userGroups.length > 0) setSelectedGroup(userGroups[0]); }}
            title={`${user?.department || 'Department'} Space`}
            style={{
              width: '48px',
              height: '48px',
              borderRadius: activeSpace === 'department' ? '16px' : '24px',
              background: activeSpace === 'department' ? 'var(--accent-primary)' : '#313338',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: '800',
              fontSize: '0.9rem',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              position: 'relative'
            }}
          >
            <Building size={22} />
            {activeSpace === 'department' && (
              <span style={{ position: 'absolute', left: '-12px', top: '14px', width: '4px', height: '20px', background: '#ffffff', borderRadius: '0 4px 4px 0' }} />
            )}
          </div>

          {/* Add Group / Space Button (Staff / Admin) */}
          {isHODOrManagement && (
            <div
              onClick={() => setShowCreateGroupModal(true)}
              title="Create New Batch Group"
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '24px',
                background: '#313338',
                color: '#23a55a',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                transition: 'all 0.2s ease'
              }}
            >
              <Plus size={22} />
            </div>
          )}
        </div>

        {/* ==================== 2. DISCORD CHANNEL / GROUP SIDEBAR ==================== */}
        <div
          className="discord-channel-bar"
          className={`discord-channel-bar ${mobileShowSidebar ? 'mobile-visible' : ''}`}
          style={{
            background: '#2b2d31',
            display: 'flex',
            flexDirection: 'column',
            borderRight: '1px solid #1f2023'
            borderRight: '1px solid #1f2023',
            height: '100%',
            maxHeight: '100%',
            minHeight: 0,
            overflow: 'hidden',
            boxSizing: 'border-box'
          }}
        >
          {/* Header */}
          <div
            style={{
              height: '52px',
              minHeight: '52px',
              maxHeight: '52px',
              flexShrink: 0,
              padding: '0 16px',
              borderBottom: '1px solid #1f2023',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontWeight: '700',
              fontSize: '0.92rem',
              color: '#f2f3f5'
              color: '#f2f3f5',
              boxSizing: 'border-box'
            }}
          >
            <span>{activeSpace === 'dm' ? 'Direct Messages' : `${user?.department || 'Department'} Hub`}</span>
            {isHODOrManagement && activeSpace !== 'dm' && (
              <button
                onClick={() => setShowCreateGroupModal(true)}
                style={{ background: 'none', border: 'none', color: '#949ba4', cursor: 'pointer' }}
                title="Create Group Channel"
              >
                <Plus size={18} />
              </button>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {isHODOrManagement && activeSpace !== 'dm' && (
                <button
                  onClick={() => setShowCreateGroupModal(true)}
                  style={{ background: 'none', border: 'none', color: '#949ba4', cursor: 'pointer' }}
                  title="Create Group Channel"
                >
                  <Plus size={18} />
                </button>
              )}
              {mobileShowSidebar && (
                <button
                  onClick={() => setMobileShowSidebar(false)}
                  style={{ background: 'none', border: 'none', color: '#949ba4', cursor: 'pointer', padding: '4px' }}
                  title="Close Channels Menu"
                >
                  <X size={18} />
                </button>
              )}
            </div>
          </div>

          {/* List Area */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '12px 8px' }}>
          <div
            className="discord-channel-list hide-scrollbar"
            style={{
              flex: 1,
              minHeight: 0,
              height: '100%',
              overflowY: 'auto',
              padding: '12px 8px',
              boxSizing: 'border-box'
            }}
          >
            
            {/* DMs LIST MODE */}
            {activeSpace === 'dm' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ padding: '0 8px 8px 8px' }}>
                  <div style={{ position: 'relative' }}>
                    <Search size={14} color="#949ba4" style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)' }} />
                    <input
                      type="text"
                      value={userSearchTerm}
                      onChange={(e) => setUserSearchTerm(e.target.value)}
                      placeholder="Find or start a conversation"
                      style={{
                        width: '100%',
                        padding: '6px 6px 6px 28px',
                        background: '#1e1f22',
                        border: 'none',
                        borderRadius: '4px',
                        color: '#dbdee1',
                        fontSize: '0.78rem'
                      }}
                    />
                  </div>
                </div>

                {conversations
                  .filter((c) =>
                    !userSearchTerm.trim() ||
                    (c.user?.fullName && c.user.fullName.toLowerCase().includes(userSearchTerm.toLowerCase())) ||
                    (c.user?.username && c.user.username.toLowerCase().includes(userSearchTerm.toLowerCase()))
                  )
                  .map((c) => {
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
                          setMobileShowSidebar(false);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '8px 10px',
                          borderRadius: '4px',
                          background: isSelected ? '#404249' : 'transparent',
                          color: isSelected ? '#ffffff' : '#949ba4',
                          cursor: 'pointer'
                        }}
                      >
                        <div style={{ position: 'relative' }}>
                          <img
                            src={c.user?.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${c.user?.email}`}
                            alt={c.user?.fullName}
                            style={{ width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover' }}
                          />
                          {isOnline && (
                            <span style={{ position: 'absolute', bottom: 0, right: 0, width: '10px', height: '10px', borderRadius: '50%', background: '#23a55a', border: '2px solid #2b2d31' }} />
                          )}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '0.84rem', fontWeight: '600', color: isSelected ? '#ffffff' : '#dbdee1', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {c.user?.fullName}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#949ba4', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {c.lastMessage?.text || c.user?.role}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                {conversations.length === 0 && (
                  <div style={{ padding: '16px 8px', textAlign: 'center', color: '#949ba4', fontSize: '0.78rem' }}>
                    No conversations yet. Visit a profile to start messaging!
                  </div>
                )}
              </div>
            )}

            {/* DEPARTMENT / GROUPS LIST MODE */}
            {activeSpace !== 'dm' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                
                {/* CATEGORY: ACADEMIC BATCH GROUPS */}
                <div>
                  <div
                    onClick={() => setCollapsedCategories(p => ({ ...p, batch: !p.batch }))}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '4px 8px',
                      fontSize: '0.7rem',
                      fontWeight: '700',
                      color: '#949ba4',
                      textTransform: 'uppercase',
                      cursor: 'pointer',
                      letterSpacing: '0.04em'
                    }}
                  >
                    {collapsedCategories.batch ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                    <span>Academic & Batch Groups</span>
                  </div>

                  {!collapsedCategories.batch && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '4px' }}>
                      {userGroups.map((grp) => {
                        const isSelected = selectedGroup?._id === grp._id;
                        return (
                          <div
                            key={grp._id}
                            onClick={() => { setSelectedGroup(grp); setSelectedUser(null); }}
                            onClick={() => { setSelectedGroup(grp); setSelectedUser(null); setMobileShowSidebar(false); }}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              padding: '6px 10px',
                              borderRadius: '4px',
                              background: isSelected ? '#404249' : 'transparent',
                              color: isSelected ? '#ffffff' : '#949ba4',
                              fontSize: '0.86rem',
                              fontWeight: isSelected ? '600' : '500',
                              cursor: 'pointer'
                            }}
                          >
                            <Hash size={16} color={isSelected ? '#ffffff' : '#80848e'} />
                            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {grp.name}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* CATEGORY: VOICE CHANNELS */}
                <div>
                  <div
                    onClick={() => setCollapsedCategories(p => ({ ...p, voice: !p.voice }))}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '4px 8px',
                      fontSize: '0.7rem',
                      fontWeight: '700',
                      color: '#949ba4',
                      textTransform: 'uppercase',
                      cursor: 'pointer',
                      letterSpacing: '0.04em'
                    }}
                  >
                    {collapsedCategories.voice ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                    <span>Voice & Media Channels</span>
                  </div>

                  {!collapsedCategories.voice && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
                      {/* Voice Lounge Channel */}
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <div
                          onClick={() => handleToggleVoiceChannel('main-voice-lounge')}
                          onClick={() => { handleToggleVoiceChannel('main-voice-lounge'); setMobileShowSidebar(false); }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '6px 10px',
                            borderRadius: '4px',
                            background: activeVoiceChannel === 'main-voice-lounge' ? '#23a55a22' : 'transparent',
                            color: activeVoiceChannel === 'main-voice-lounge' ? '#23a55a' : '#949ba4',
                            fontSize: '0.86rem',
                            cursor: 'pointer'
                          }}
                        >
                          <Volume2 size={16} />
                          <span>🔊 Main Department Voice</span>
                        </div>

                        {/* Connected Participants */}
                        {(voiceParticipantsMap['main-voice-lounge'] || []).map((vp) => (
                          <div key={vp.userId} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 12px 4px 32px', fontSize: '0.78rem', color: '#dbdee1' }}>
                            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#23a55a' }} />
                            <span>{vp.fullName}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

              </div>
            )}
          </div>
        </div>

        {/* ==================== 3. MAIN CHAT PANEL (MIDDLE) ==================== */}
        <div
          className="discord-main-chat"
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          style={{
            background: '#313338',
            display: 'flex',
            flexDirection: 'column',
            position: 'relative'
            position: 'relative',
            height: '100%',
            maxHeight: '100%',
            minHeight: 0,
            overflow: 'hidden',
            boxSizing: 'border-box'
          }}
        >
          {/* DRAG OVER OVERLAY */}
          {isDragOver && (
            <div style={{ position: 'absolute', inset: 0, zIndex: 99, background: 'rgba(88, 101, 242, 0.25)', border: '2px dashed var(--accent-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ffffff', fontSize: '1.2rem', fontWeight: '700', backdropFilter: 'blur(2px)' }}>
              Drop file to send attachment
            </div>
          )}

          {/* CHAT HEADER */}
          <div
            style={{
              height: '52px',
              minHeight: '52px',
              maxHeight: '52px',
              flexShrink: 0,
              padding: '0 16px',
              borderBottom: '1px solid #1f2023',
              background: '#313338',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
              justifyContent: 'space-between',
              boxSizing: 'border-box'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                className="mobile-channel-toggle-btn"
                onClick={() => setMobileShowSidebar(true)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#949ba4',
                  cursor: 'pointer',
                  padding: '4px',
                  display: 'none',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                title="Open Channels Menu"
              >
                <Menu size={20} />
              </button>
              <Hash size={20} color="#80848e" />
              <div>
                <span style={{ fontWeight: '700', fontSize: '0.96rem', color: '#f2f3f5' }}>
                  {activeSpace === 'dm' ? (selectedUser?.fullName || 'Select user') : (selectedGroup?.name || 'Select group')}
                </span>
                {selectedGroup && (
                  <span style={{ marginLeft: '10px', fontSize: '0.74rem', color: '#949ba4' }}>
                    {selectedGroup.department || 'Academic Group'} • {selectedGroup.members?.length || 1} Members
                  </span>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              {/* SECURITY BADGE */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: '#2b2d31', padding: '4px 10px', borderRadius: '12px', border: '1px solid #3f4147' }}>
                <ShieldCheck size={14} color="#23a55a" />
                <span style={{ fontSize: '0.72rem', color: '#b5bac1', fontWeight: '600' }}>
                  🔒 Encrypted Chat & Call
                </span>
              </div>

              {/* MUSIC LOUNGE TAB FOR GROUPS */}
              {selectedGroup && (
                <button
                  onClick={() => setActiveTabMode(activeTabMode === 'chat' ? 'music' : 'chat')}
                  style={{
                    background: activeTabMode === 'music' ? 'var(--accent-primary)' : '#2b2d31',
                    color: '#ffffff',
                    border: 'none',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    fontSize: '0.78rem',
                    fontWeight: '600',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Music size={14} />
                  <span>Music Lounge</span>
                </button>
              )}

              {/* CALL BUTTONS */}
              <button
                onClick={() => handleStartCall('group_audio')}
                style={{ background: '#2b2d31', color: '#dbdee1', border: 'none', padding: '6px 10px', borderRadius: '6px', cursor: 'pointer' }}
                title="Start Audio Call"
              >
                <Phone size={16} />
              </button>

              <button
                onClick={() => handleStartCall('group_video')}
                style={{ background: 'var(--accent-primary)', color: '#ffffff', border: 'none', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', fontWeight: '600' }}
                title="Start Video Call"
              >
                <Video size={16} />
                <span>Call</span>
              </button>

              {/* TOGGLE MEMBER PANEL */}
              <button
                onClick={() => setIsMemberPanelOpen(!isMemberPanelOpen)}
                style={{ background: isMemberPanelOpen ? '#404249' : '#2b2d31', color: '#dbdee1', border: 'none', padding: '6px', borderRadius: '6px', cursor: 'pointer' }}
                title="Toggle Member Panel"
              >
                <Users size={18} />
              </button>
            </div>
          </div>

          {/* MAIN CHAT AREA OR MUSIC LOUNGE */}
          {activeTabMode === 'music' && selectedGroup ? (
            <MusicPlayerRoom group={selectedGroup} currentUser={user} socket={socket} />
          ) : (
            <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div
              className="discord-messages-stream hide-scrollbar"
              style={{
                flex: 1,
                minHeight: 0,
                overflowY: 'auto',
                padding: '16px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
                boxSizing: 'border-box'
              }}
            >
              {loadingMessages ? (
                <div style={{ textAlign: 'center', color: '#949ba4', padding: '24px' }}>Loading messages...</div>
              ) : chatMessages.length === 0 ? (
                <div style={{ textAlign: 'center', color: '#949ba4', padding: '48px 0' }}>
                  <Hash size={48} color="#80848e" style={{ margin: '0 auto 12px auto', display: 'block' }} />
                  <h3 style={{ fontSize: '1.2rem', fontWeight: '700', color: '#f2f3f5', marginBottom: '4px' }}>Welcome to #{selectedGroup?.name || selectedUser?.fullName || 'Chat'}</h3>
                  <p style={{ fontSize: '0.86rem', color: '#949ba4' }}>This is the start of your encrypted conversation stream.</p>
                </div>
              ) : (
                chatMessages.map((msg, idx) => {
                  const isSelf = user && (msg.sender === user._id || msg.sender?._id === user._id);
                  return (
                    <div key={msg._id || idx} style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
                      <img
                        src={msg.authorAvatar || `https://api.dicebear.com/7.x/identicon/svg?seed=${msg.authorName || 'user'}`}
                        alt={msg.authorName}
                        style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', marginTop: '2px' }}
                      />
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
                          <span style={{ fontWeight: '700', fontSize: '0.9rem', color: isSelf ? 'var(--accent-primary)' : '#f2f3f5' }}>
                            {msg.authorName}
                          </span>
                          {msg.badge && (
                            <span style={{ background: '#2b2d31', color: '#5865f2', fontSize: '0.65rem', fontWeight: '700', padding: '2px 6px', borderRadius: '4px', textTransform: 'uppercase' }}>
                              {msg.badge}
                            </span>
                          )}
                          <span style={{ fontSize: '0.7rem', color: '#949ba4' }}>
                            {msg.createdAt ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                          </span>
                        </div>

                        {/* Reply Reference Preview */}
                        {msg.replyTo && (
                          <div style={{ background: '#2b2d31', borderLeft: '3px solid var(--accent-primary)', padding: '4px 8px', borderRadius: '0 4px 4px 0', fontSize: '0.78rem', color: '#b5bac1', marginBottom: '4px' }}>
                            <span style={{ fontWeight: '600', color: '#ffffff' }}>@{msg.replyTo.authorName}: </span>
                            <span>{msg.replyTo.text}</span>
                          </div>
                        )}

                        <div style={{ fontSize: '0.9rem', color: '#dbdee1', lineHeight: '1.45' }}>
                          {msg.text}
                        </div>

                        {/* Media Attachment if available */}
                        {msg.mediaUrl && (
                          <div style={{ marginTop: '8px' }}>
                            {msg.mediaUrl.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                              <img src={msg.mediaUrl} alt="Attachment" style={{ maxWidth: '320px', maxHeight: '240px', borderRadius: '8px', objectFit: 'cover' }} />
                            ) : (
                              <a href={msg.mediaUrl} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#2b2d31', padding: '8px 12px', borderRadius: '6px', color: 'var(--accent-primary)', textDecoration: 'none', fontSize: '0.82rem', fontWeight: '600' }}>
                                <FileText size={16} />
                                <span>View Attachment File</span>
                              </a>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Message Actions */}
                      <button
                        onClick={() => setReplyingTo(msg)}
                        style={{ background: 'none', border: 'none', color: '#949ba4', cursor: 'pointer', padding: '4px' }}
                        title="Reply"
                      >
                        <MessageSquare size={14} />
                      </button>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>
          )}

          {/* CHAT INPUT COMPOSER */}
          {activeTabMode === 'chat' && (
            <div style={{ padding: '0 16px 20px 16px' }}>
            <div style={{ padding: '0 16px 20px 16px', flexShrink: 0, boxSizing: 'border-box' }}>
              {activeSpace === 'dm' && selectedUserCanMessage === false ? (
                <div
                  style={{
                    background: '#2b2d31',
                    border: '1px solid rgba(239, 68, 68, 0.4)',
                    borderRadius: '8px',
                    padding: '14px 18px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px'
                  }}
                >
                  <ShieldCheck size={22} color="#ef4444" style={{ flexShrink: 0 }} />
                  <div>
                    <div style={{ fontWeight: '700', fontSize: '0.88rem', color: '#f87171', marginBottom: '2px' }}>
                      Direct Messaging Restricted
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#949ba4' }}>
                      {selectedUserPrivacyReason || 'This user only accepts direct messages from connected users.'}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* REPLYING PREVIEW BAR */}
                  {replyingTo && (
                    <div style={{ background: '#2b2d31', padding: '6px 12px', borderRadius: '8px 8px 0 0', borderBottom: '1px solid #1f2023', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem', color: '#b5bac1' }}>
                      <span>Replying to <strong style={{ color: '#ffffff' }}>@{replyingTo.authorName}</strong></span>
                      <button onClick={() => setReplyingTo(null)} style={{ background: 'none', border: 'none', color: '#949ba4', cursor: 'pointer' }}>
                        <X size={14} />
                      </button>
                    </div>
                  )}

                  {/* ATTACHMENT PREVIEW BAR */}
                  {selectedFile && (
                    <div style={{ background: '#2b2d31', padding: '6px 12px', borderRadius: '8px 8px 0 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem', color: '#23a55a' }}>
                      <span>📎 Attached: {selectedFile.name}</span>
                      <button onClick={() => setSelectedFile(null)} style={{ background: 'none', border: 'none', color: '#949ba4', cursor: 'pointer' }}>
                        <X size={14} />
                      </button>
                    </div>
                  )}

                  <form
                    onSubmit={handleSendMessage}
                    style={{
                      background: '#383a40',
                      borderRadius: replyingTo || selectedFile ? '0 0 8px 8px' : '8px',
                      padding: '8px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px'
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
                      style={{ background: '#4e5058', border: 'none', width: '28px', height: '28px', borderRadius: '50%', color: '#dbdee1', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                      title="Attach File"
                    >
                      <Paperclip size={16} />
                    </button>

                    <input
                      type="text"
                      value={inputMessage}
                      onChange={(e) => setInputMessage(e.target.value)}
                      placeholder={selectedGroup ? `Message #${selectedGroup.name}` : `Message @${selectedUser?.fullName || 'user'}`}
                      style={{ flex: 1, background: 'transparent', border: 'none', color: '#dbdee1', fontSize: '0.9rem', outline: 'none' }}
                    />

                    <button
                      type="submit"
                      disabled={isSending}
                      style={{ background: 'var(--accent-primary)', border: 'none', padding: '8px 16px', borderRadius: '6px', color: '#ffffff', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
                    >
                      <Send size={16} />
                    </button>
                  </form>
                </>
              )}
            </div>
          )}
        </div>

        {/* ==================== 4. RIGHT CATEGORIZED MEMBER PANEL ==================== */}
        {isMemberPanelOpen && (
          <div
            className="discord-member-panel"
            className="discord-member-panel hide-scrollbar"
            style={{
              background: '#2b2d31',
              display: 'flex',
              flexDirection: 'column',
              borderLeft: '1px solid #1f2023',
              height: '100%',
              maxHeight: '100%',
              minHeight: 0,
              overflowY: 'auto',
              padding: '16px 12px'
              padding: '16px 12px',
              boxSizing: 'border-box'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: '700', color: '#949ba4', textTransform: 'uppercase' }}>
                Group Members — {members.length}
              </span>

              {/* Add Member Button for Staff / HOD */}
              {isHODOrManagement && selectedGroup && (
                <button
                  onClick={handleOpenAddMemberModal}
                  style={{ background: 'var(--accent-primary)', color: '#ffffff', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '0.72rem', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  <UserPlus size={12} />
                  <span>Add Member</span>
                </button>
              )}
            </div>

            {/* STAFF & ORG ADMINS SECTION */}
            {staffMembers.length > 0 && (
              <div style={{ marginBottom: '16px' }}>
                <div style={{ fontSize: '0.68rem', fontWeight: '700', color: '#f0b232', textTransform: 'uppercase', marginBottom: '8px' }}>
                  👑 Staff & Org Admins — {staffMembers.length}
                </div>
                {staffMembers.map((m) => (
                  <div key={m._id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 8px', borderRadius: '4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <img src={m.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${m.email}`} alt={m.fullName} style={{ width: '28px', height: '28px', borderRadius: '50%' }} />
                      <span style={{ fontSize: '0.84rem', fontWeight: '600', color: '#f0b232' }}>{m.fullName}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* FACULTY SECTION */}
            {facultyMembers.length > 0 && (
              <div style={{ marginBottom: '16px' }}>
                <div style={{ fontSize: '0.68rem', fontWeight: '700', color: '#5865f2', textTransform: 'uppercase', marginBottom: '8px' }}>
                  🎓 Faculty Advisors — {facultyMembers.length}
                </div>
                {facultyMembers.map((m) => (
                  <div key={m._id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 8px', borderRadius: '4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <img src={m.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${m.email}`} alt={m.fullName} style={{ width: '28px', height: '28px', borderRadius: '50%' }} />
                      <span style={{ fontSize: '0.84rem', fontWeight: '600', color: '#949ba4' }}>{m.fullName}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* STUDENTS SECTION */}
            <div>
              <div style={{ fontSize: '0.68rem', fontWeight: '700', color: '#949ba4', textTransform: 'uppercase', marginBottom: '8px' }}>
                Students — {studentMembers.length}
              </div>
              {studentMembers.map((m) => (
                <div key={m._id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 8px', borderRadius: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <img src={m.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${m.email}`} alt={m.fullName} style={{ width: '28px', height: '28px', borderRadius: '50%' }} />
                    <span style={{ fontSize: '0.84rem', fontWeight: '500', color: '#dbdee1' }}>{m.fullName}</span>
                  </div>

                  {/* Remove Button for Staff/HOD */}
                  {isHODOrManagement && selectedGroup && (
                    <button
                      onClick={() => handleRemoveMember(m._id, m.fullName)}
                      style={{ background: 'none', border: 'none', color: '#da373c', cursor: 'pointer', padding: '2px' }}
                      title="Remove from group"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>

          </div>
        )}
      </div>

      {/* Mobile Drawer Backdrop */}
      {mobileShowSidebar && (
        <div
          onClick={() => setMobileShowSidebar(false)}
          className="mobile-sidebar-backdrop"
        />
      )}

      {/* INCOMING CALL MODAL */}
      {incomingCall && (
        <IncomingCallModal
          incomingCall={incomingCall}
          onAccept={(room) => {
            setIncomingCall(null);
            setActiveCallRoom(room);
          }}
          onReject={() => setIncomingCall(null)}
        />
      )}

      {/* ACTIVE WEBRTC CALL MODAL */}
      {activeCallRoom && (
        <CallModal
          callRoom={activeCallRoom}
          currentUser={user}
          socket={socket}
          onClose={() => setActiveCallRoom(null)}
        />
      )}

      {/* CREATE BATCH GROUP MODAL FOR HOD / MANAGEMENT */}
      {showCreateGroupModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <form onSubmit={handleCreateGroup} style={{ background: '#313338', width: '100%', maxWidth: '460px', padding: '24px', borderRadius: '8px', border: '1px solid #1f2023', color: '#dbdee1', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: '700', color: '#ffffff' }}>Create Department Group</h3>
              <button type="button" onClick={() => setShowCreateGroupModal(false)} style={{ background: 'none', border: 'none', color: '#949ba4', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div>
              <label style={{ fontSize: '0.75rem', color: '#949ba4', display: 'block', marginBottom: '6px' }}>Group Name</label>
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="e.g. MCA 2026 Batch"
                style={{ width: '100%', padding: '10px', background: '#1e1f22', border: 'none', borderRadius: '4px', color: '#ffffff' }}
                required
              />
            </div>

            <div>
              <label style={{ fontSize: '0.75rem', color: '#949ba4', display: 'block', marginBottom: '6px' }}>Group Type</label>
              <select
                value={newGroupType}
                onChange={(e) => setNewGroupType(e.target.value)}
                style={{ width: '100%', padding: '10px', background: '#1e1f22', border: 'none', borderRadius: '4px', color: '#ffffff' }}
              >
                <option value="batch">Academic Batch (e.g. MCA 2026)</option>
                <option value="department_group">Department Group (e.g. Placement Cell)</option>
                <option value="custom_group">Project Discussion Group</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.75rem', color: '#949ba4', display: 'block', marginBottom: '6px' }}>Description</label>
              <textarea
                value={newGroupDesc}
                onChange={(e) => setNewGroupDesc(e.target.value)}
                placeholder="Group purpose and academic guidelines..."
                style={{ width: '100%', padding: '10px', background: '#1e1f22', border: 'none', borderRadius: '4px', color: '#ffffff' }}
                rows={3}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
              <button type="button" onClick={() => setShowCreateGroupModal(false)} style={{ background: '#4e5058', color: '#ffffff', border: 'none', padding: '8px 16px', borderRadius: '4px', cursor: 'pointer' }}>
                Cancel
              </button>
              <button type="submit" style={{ background: 'var(--accent-primary)', color: '#ffffff', border: 'none', padding: '8px 16px', borderRadius: '4px', fontWeight: '600', cursor: 'pointer' }}>
                Create Group
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ADD MEMBER MODAL FOR HOD / ADMIN */}
      {showAddMemberModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <form onSubmit={handleAddMembersSubmit} style={{ background: '#313338', width: '100%', maxWidth: '460px', padding: '24px', borderRadius: '8px', border: '1px solid #1f2023', color: '#dbdee1', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: '700', color: '#ffffff' }}>Add Department Members</h3>
              <button type="button" onClick={() => setShowAddMemberModal(false)} style={{ background: 'none', border: 'none', color: '#949ba4', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ maxHeight: '260px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {availableUsers.length === 0 ? (
                <div style={{ padding: '16px', color: '#949ba4', fontSize: '0.84rem', textAlign: 'center' }}>No new department members available to add.</div>
              ) : (
                availableUsers.map((u) => {
                  const isChecked = selectedMemberIds.includes(u._id);
                  return (
                    <label key={u._id} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px', borderRadius: '4px', background: isChecked ? '#404249' : '#2b2d31', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {
                          if (isChecked) {
                            setSelectedMemberIds(selectedMemberIds.filter(id => id !== u._id));
                          } else {
                            setSelectedMemberIds([...selectedMemberIds, u._id]);
                          }
                        }}
                      />
                      <img src={u.avatarUrl} alt={u.fullName} style={{ width: '28px', height: '28px', borderRadius: '50%' }} />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: '0.84rem', fontWeight: '600', color: '#ffffff' }}>{u.fullName}</div>
                        <div style={{ fontSize: '0.7rem', color: '#949ba4' }}>{u.role} • {u.department}</div>
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
              <button type="button" onClick={() => setShowAddMemberModal(false)} style={{ background: '#4e5058', color: '#ffffff', border: 'none', padding: '8px 16px', borderRadius: '4px', cursor: 'pointer' }}>
                Cancel
              </button>
              <button type="submit" disabled={selectedMemberIds.length === 0} style={{ background: 'var(--accent-primary)', color: '#ffffff', border: 'none', padding: '8px 16px', borderRadius: '4px', fontWeight: '600', cursor: 'pointer' }}>
                Add Selected ({selectedMemberIds.length})
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
};

export default MessagesPage;
