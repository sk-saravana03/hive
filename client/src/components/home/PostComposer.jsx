import React, { useState, useRef, useEffect } from 'react';
import API from '../../services/api';
import {
  Image,
  Video,
  FileText,
  Calendar,
  BarChart2,
  Edit3,
  Send,
  X,
  Plus,
  Trash2,
  MapPin,
  Clock,
  User,
  Users,
  Loader2
} from 'lucide-react';
import { generatePdfPreviews } from '../../utils/pdfPreview';

const PostComposer = ({ user, onPostCreated, showToast }) => {
  const fileInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const docInputRef = useRef(null);
  const textareaRef = useRef(null);

  const [text, setText] = useState('');
  const [activeAction, setActiveAction] = useState('post'); // 'post' | 'photo' | 'video' | 'document' | 'event' | 'poll'
  const [postType, setPostType] = useState('general');
  const [visibility, setVisibility] = useState('institution');
  const [isProcessingDocs, setIsProcessingDocs] = useState(false);
  
  // Media (Photo)
  const [media, setMedia] = useState('');
  const [mediaUrls, setMediaUrls] = useState([]);
  const [mediaType, setMediaType] = useState('none');

  // Documents
  const [attachedDocs, setAttachedDocs] = useState([]); // [{ url, filename, mimeType, size }]

  // Poll
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);

  // Event
  const [eventData, setEventData] = useState({
    title: '',
    date: '',
    startTime: '09:00 AM',
    endTime: '05:00 PM',
    location: 'Main Auditorium',
    description: ''
  });

  // Mentions Auto-Complete State
  const [mentionQuery, setMentionQuery] = useState(null); // string or null
  const [mentionSuggestions, setMentionSuggestions] = useState({ users: [], communities: [] });
  const [structuredMentions, setStructuredMentions] = useState([]);
  const [isMentionOpen, setIsMentionOpen] = useState(false);

  const [isPublishing, setIsPublishing] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  // Organization Posting State
  const [userOrgs, setUserOrgs] = useState([]);
  const [selectedOrg, setSelectedOrg] = useState(null); // null = post as personal user

  useEffect(() => {
    const fetchUserOrgs = async () => {
      try {
        const res = await API.get('/organizations/my-admin-orgs');
        if (res.data?.success && Array.isArray(res.data.organizations)) {
          setUserOrgs(res.data.organizations);
        } else {
          const fallbackRes = await API.get('/organizations/my');
          if (fallbackRes.data?.success && Array.isArray(fallbackRes.data.organizations)) {
            const postableOrgs = fallbackRes.data.organizations
              .filter(o => o.organization && (o.permissions?.includes('post_as_organization') || o.permissions?.includes('create_department_post') || ['admin', 'lead', 'management', 'hod'].includes(o.role)))
              .map(o => o.organization);
            setUserOrgs(postableOrgs);
          }
        }
      } catch (err) {
        console.warn('Failed to fetch user organizations for post composer:', err.message);
      }
    };
    if (user) fetchUserOrgs();
  }, [user]);

  const firstName = user?.fullName?.split(' ')[0] || 'User';

  // Handle Multiple Photo Upload
  const handleMediaUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const oversized = files.filter((f) => f.size > 8 * 1024 * 1024);
    if (oversized.length > 0 && showToast) {
      showToast(`${oversized.length} image(s) exceed 8MB limit.`);
    }

    const validFiles = files.filter((f) => f.size <= 8 * 1024 * 1024);
    if (validFiles.length === 0) {
      e.target.value = '';
      return;
    }

    try {
      const readers = validFiles.map(
        (file) =>
          new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.readAsDataURL(file);
          })
      );

      const results = await Promise.all(readers);
      setMediaUrls((prev) => [...prev, ...results]);
      setMedia(results[0]);
      setMediaType('image');
      setActiveAction('photo');
      setIsExpanded(true);
    } catch (err) {
      console.error('Failed reading images:', err);
      if (showToast) showToast('Failed reading selected images.');
    } finally {
      e.target.value = '';
    }
  };

  // Handle Dedicated Video Upload
  const handleVideoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('video/')) {
      if (showToast) showToast('Please select a valid video file (MP4, WebM, etc.).');
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      if (showToast) showToast('Video file size exceeds 25MB limit.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setMedia(reader.result);
      setMediaType('video');
      setActiveAction('video');
      setIsExpanded(true);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Handle Document Upload (with Real Multi-page PDF Preview generation)
  const handleDocUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const validExtensions = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'txt', 'csv'];
    setIsProcessingDocs(true);

    try {
      for (const file of files) {
        const ext = file.name.split('.').pop()?.toLowerCase();
        if (!validExtensions.includes(ext)) {
          if (showToast) showToast(`File type .${ext} is not supported.`);
          continue;
        }
        if (file.size > 20 * 1024 * 1024) {
          if (showToast) showToast(`File ${file.name} exceeds 20MB size limit.`);
          continue;
        }

        // If PDF, extract real multi-page previews (up to 15 pages)
        let previewData = { pageCount: 1, pages: [] };
        if (ext === 'pdf' || file.type === 'application/pdf') {
          previewData = await generatePdfPreviews(file, 15);
          if (previewData.pages && previewData.pages.length > 0) {
            const pageImages = previewData.pages.map((p) => p.previewUrl);
            setMediaUrls((prev) => [...prev, ...pageImages]);
            setMedia(pageImages[0]);
            setMediaType('image');
          }
        }

        const dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result);
          reader.readAsDataURL(file);
        });

        setAttachedDocs((prev) => [
          ...prev,
          {
            url: dataUrl,
            filename: file.name,
            mimeType: file.type || 'application/pdf',
            size: file.size,
            pageCount: previewData.pageCount || 1,
            pages: previewData.pages || []
          }
        ]);
        setActiveAction('document');
        setIsExpanded(true);
      }
    } catch (err) {
      console.error('Error processing document upload:', err);
      if (showToast) showToast('Error processing document preview.');
    } finally {
      setIsProcessingDocs(false);
      e.target.value = '';
    }
  };

  const removeDoc = (index) => {
    setAttachedDocs((prev) => prev.filter((_, i) => i !== index));
  };

  // Poll option controls
  const handleAddPollOption = () => {
    if (pollOptions.length >= 5) {
      if (showToast) showToast('Maximum 5 poll options allowed.');
      return;
    }
    setPollOptions((prev) => [...prev, '']);
  };

  const handleUpdatePollOption = (idx, val) => {
    setPollOptions((prev) => {
      const updated = [...prev];
      updated[idx] = val;
      return updated;
    });
  };

  const handleRemovePollOption = (idx) => {
    if (pollOptions.length <= 2) {
      if (showToast) showToast('Polls must have at least 2 options.');
      return;
    }
    setPollOptions((prev) => prev.filter((_, i) => i !== idx));
  };

  // Handle @Mentions auto-complete detection
  const handleTextChange = (e) => {
    const val = e.target.value;
    setText(val);

    const cursorPos = e.target.selectionStart;
    const textBeforeCursor = val.substring(0, cursorPos);
    const match = textBeforeCursor.match(/@([a-zA-Z0-9_]*)$/);

    if (match) {
      const q = match[1];
      setMentionQuery(q);
      setIsMentionOpen(true);
      fetchMentionSuggestions(q);
    } else {
      setIsMentionOpen(false);
      setMentionQuery(null);
    }
  };

  const fetchMentionSuggestions = async (q) => {
    try {
      const res = await API.get(`/search/mentions?q=${encodeURIComponent(q || '')}`);
      if (res.data?.success) {
        setMentionSuggestions({
          users: res.data.users || [],
          communities: res.data.communities || []
        });
      }
    } catch (err) {
      console.warn('Mention suggestions fetch error:', err.message);
    }
  };

  const insertMention = (item) => {
    const mentionText = item.type === 'user' ? `@${item.fullName}` : `@${item.name}`;
    const cursorPos = textareaRef.current ? textareaRef.current.selectionStart : text.length;
    const textBefore = text.substring(0, cursorPos).replace(/@([a-zA-Z0-9_]*)$/, '');
    const textAfter = text.substring(cursorPos);

    const newText = `${textBefore}${mentionText} ${textAfter}`;
    setText(newText);

    setStructuredMentions((prev) => [
      ...prev,
      {
        targetType: item.type,
        targetId: item._id,
        userId: item.type === 'user' ? item._id : undefined,
        displayName: item.type === 'user' ? item.fullName : item.name,
        handle: item.handle || ''
      }
    ]);

    setIsMentionOpen(false);
    if (textareaRef.current) textareaRef.current.focus();
  };

  // Publish Post Handler
  const handlePublish = async (e) => {
    if (e) e.preventDefault();

    let finalPostType = postType;
    let payloadContent = text.trim();

    // Event Validation & Format
    if (activeAction === 'event') {
      if (!eventData.title.trim()) {
        if (showToast) showToast('Please enter an event title.');
        return;
      }
      if (!eventData.date) {
        if (showToast) showToast('Please select an event date.');
        return;
      }

      // Validate event start and end time range
      const parseComposerDateTime = (dStr, tStr) => {
        if (!dStr) return null;
        let [y, m, d] = dStr.split('-').map(Number);
        let h = 9, min = 0;
        if (tStr) {
          const match = tStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
          if (match) {
            let hr = parseInt(match[1], 10);
            min = parseInt(match[2], 10);
            const meridiem = (match[3] || '').toUpperCase();
            if (meridiem === 'PM' && hr < 12) hr += 12;
            if (meridiem === 'AM' && hr === 12) hr = 0;
            h = hr;
          }
        }
        return new Date(y, m - 1, d, h, min, 0);
      };

      const startObj = parseComposerDateTime(eventData.date, eventData.startTime);
      const endObj = parseComposerDateTime(eventData.date, eventData.endTime);
      if (startObj && endObj && endObj <= startObj) {
        if (showToast) showToast('Event end time must be after start time.');
        return;
      }

      finalPostType = 'event';

      // CRITICAL REQUIREMENT: Automatically prepend "Event: "
      if (!payloadContent.startsWith('Event:')) {
        payloadContent = `Event: ${eventData.title.trim()}\n\n${payloadContent}`.trim();
      }
    }

    // Poll Validation
    if (activeAction === 'poll') {
      if (!pollQuestion.trim()) {
        if (showToast) showToast('Please enter a poll question.');
        return;
      }
      const validOpts = pollOptions.filter((o) => o.trim());
      if (validOpts.length < 2) {
        if (showToast) showToast('Please enter at least 2 poll options.');
        return;
      }
      finalPostType = 'poll';
      if (!payloadContent) payloadContent = pollQuestion.trim();
    }

    // Video Validation
    if (activeAction === 'video' || mediaType === 'video') {
      finalPostType = 'video';
    }

    // Document Validation
    if (activeAction === 'document' && attachedDocs.length > 0) {
      finalPostType = 'document';
    }

    // General Content check
    if (!payloadContent && attachedDocs.length === 0 && !media && activeAction !== 'poll' && activeAction !== 'event') {
      if (showToast) showToast('Please enter post content or attach media.');
      return;
    }

    try {
      setIsPublishing(true);

      const tagMap = {
        placement: 'Placement Drive',
        achievement: 'Student Achievement',
        announcement: 'Campus Announcement',
        event: 'Campus Event',
        poll: 'Campus Poll',
        document: 'Study Resource',
        video: 'Campus Video',
        general: 'Campus Update'
      };

      const allMediaUrls = [...mediaUrls];
      if (allMediaUrls.length === 0 && media && mediaType === 'image') {
        allMediaUrls.push(media);
      }

      const payload = {
        content: payloadContent || 'Campus Update',
        postType: finalPostType,
        visibility,
        mediaUrl: allMediaUrls[0] || (mediaType === 'image' ? media : ''),
        mediaUrls: allMediaUrls,
        videoUrl: mediaType === 'video' ? media : '',
        documents: attachedDocs,
        tag: tagMap[finalPostType] || 'Campus Update',
        structuredMentions,
        postedAsType: selectedOrg ? 'organization' : 'user',
        organizationId: selectedOrg ? selectedOrg._id : undefined,
        postedAsName: selectedOrg ? selectedOrg.name : undefined,
        department: selectedOrg?.department || user?.department || ''
      };

      if (activeAction === 'poll') {
        payload.poll = {
          question: pollQuestion.trim(),
          options: pollOptions.filter((o) => o.trim()).map((opt) => ({ optionText: opt.trim() }))
        };
      }

      if (activeAction === 'event') {
        payload.event = {
          title: eventData.title.trim(),
          description: eventData.description.trim(),
          date: eventData.date,
          startTime: eventData.startTime,
          endTime: eventData.endTime,
          location: eventData.location,
          organizer: user?.fullName || 'Campus Organizer'
        };
      }

      const res = await API.post('/posts', payload);

      if (res.data?.success && res.data.post) {
        // Reset composer state
        setText('');
        setMedia('');
        setMediaUrls([]);
        setMediaType('none');
        setAttachedDocs([]);
        setPollQuestion('');
        setPollOptions(['', '']);
        setEventData({
          title: '',
          date: '',
          startTime: '09:00 AM',
          endTime: '05:00 PM',
          location: 'Main Auditorium',
          description: ''
        });
        setActiveAction('post');
        setPostType('general');
        setIsExpanded(false);
        setStructuredMentions([]);

        if (showToast) showToast('Post published successfully!');
        if (onPostCreated) onPostCreated(res.data.post);
      } else {
        if (showToast) showToast(res.data?.message || 'Failed to publish post.');
      }
    } catch (err) {
      console.error('Post composer error:', err);
      if (showToast) showToast(err.response?.data?.message || 'Error publishing post.');
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div className="hive-card" style={{ padding: '20px', borderRadius: '16px', position: 'relative' }}>
      <div style={{ display: 'flex', gap: '14px', marginBottom: isExpanded ? '14px' : '10px' }}>
        <img
          src={user?.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(user?.email || 'user')}`}
          alt={user?.fullName || 'User'}
          style={{ width: '42px', height: '42px', borderRadius: '50%', objectFit: 'cover', border: '1px solid var(--border-medium)' }}
        />

        <div style={{ flex: 1, position: 'relative' }}>
          {userOrgs.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Posting as:</span>
              <select
                value={selectedOrg ? selectedOrg._id : 'myself'}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'myself') {
                    setSelectedOrg(null);
                  } else {
                    const found = userOrgs.find(o => o._id === val);
                    if (found) setSelectedOrg(found);
                  }
                }}
                className="hive-input"
                style={{
                  padding: '3px 10px',
                  fontSize: '0.8rem',
                  borderRadius: '20px',
                  border: '1px solid var(--border-medium)',
                  background: selectedOrg ? 'rgba(59, 130, 246, 0.1)' : 'var(--bg-secondary)',
                  color: selectedOrg ? 'var(--accent-color, #2563eb)' : 'var(--text-primary)',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <option value="myself">● Myself ({user?.fullName || 'Individual'})</option>
                {userOrgs.map(org => (
                  <option key={org._id} value={org._id}>
                    🏛️ {org.name} ({org.type === 'department' ? 'Department' : 'Club'})
                  </option>
                ))}
              </select>
            </div>
          )}

          <textarea
            ref={textareaRef}
            value={text}
            onFocus={() => setIsExpanded(true)}
            onChange={handleTextChange}
            placeholder={
              activeAction === 'poll'
                ? 'Ask a question or add context for this poll...'
                : activeAction === 'event'
                ? 'Describe the event details...'
                : `What's happening on campus, ${firstName}? (Type @ to mention)`
            }
            className="hive-input"
            style={{
              minHeight: isExpanded ? '80px' : '48px',
              resize: 'vertical',
              border: 'none',
              background: 'transparent',
              padding: '8px 0',
              fontSize: '0.95rem',
              transition: 'min-height 0.2s ease'
            }}
          />

          {/* DYNAMIC @MENTION AUTO-COMPLETE POPUP */}
          {isMentionOpen && (mentionSuggestions.users.length > 0 || mentionSuggestions.communities.length > 0) && (
            <div
              style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                right: 0,
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-medium)',
                borderRadius: '12px',
                padding: '8px',
                boxShadow: 'var(--shadow-md)',
                zIndex: 1000,
                maxHeight: '260px',
                overflowY: 'auto'
              }}
            >
              {mentionSuggestions.users.length > 0 && (
                <div style={{ marginBottom: '8px' }}>
                  <span style={{ fontSize: '0.68rem', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', padding: '0 8px' }}>
                    People
                  </span>
                  {mentionSuggestions.users.map((u) => (
                    <div
                      key={u._id}
                      onClick={() => insertMention(u)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '8px',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        background: 'transparent',
                        transition: 'background 0.15s ease'
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-surface-hover)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <img src={u.avatarUrl} alt={u.fullName} style={{ width: '28px', height: '28px', borderRadius: '50%' }} />
                      <div>
                        <span style={{ fontSize: '0.84rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>
                          {u.fullName}
                        </span>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>@{u.handle}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {mentionSuggestions.communities.length > 0 && (
                <div>
                  <span style={{ fontSize: '0.68rem', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', padding: '0 8px' }}>
                    Communities
                  </span>
                  {mentionSuggestions.communities.map((c) => (
                    <div
                      key={c._id}
                      onClick={() => insertMention(c)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '8px',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        background: 'transparent',
                        transition: 'background 0.15s ease'
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-surface-hover)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <img src={c.avatarUrl} alt={c.name} style={{ width: '28px', height: '28px', borderRadius: '6px' }} />
                      <div>
                        <span style={{ fontSize: '0.84rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>
                          {c.name}
                        </span>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{c.subtitle}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* MULTI-IMAGE PREVIEW STRIP */}
      {mediaUrls.length > 0 && (
        <div style={{ marginBottom: '14px', background: 'var(--bg-surface-secondary)', padding: '10px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              {mediaUrls.length} {mediaUrls.length === 1 ? 'Image' : 'Images'} selected
            </span>
            <button
              type="button"
              onClick={() => { setMediaUrls([]); setMedia(''); setMediaType('none'); }}
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '0.75rem', cursor: 'pointer' }}
            >
              Clear all
            </button>
          </div>
          <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
            {mediaUrls.map((url, idx) => (
              <div
                key={idx}
                style={{
                  position: 'relative',
                  width: '90px',
                  height: '90px',
                  flexShrink: 0,
                  borderRadius: '8px',
                  overflow: 'hidden',
                  border: '1px solid var(--border-medium)'
                }}
              >
                <img src={url} alt={`Preview ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                <button
                  type="button"
                  onClick={() => {
                    setMediaUrls((prev) => {
                      const updated = prev.filter((_, i) => i !== idx);
                      if (updated.length > 0) setMedia(updated[0]);
                      else { setMedia(''); setMediaType('none'); }
                      return updated;
                    });
                  }}
                  style={{
                    position: 'absolute',
                    top: '4px',
                    right: '4px',
                    background: 'rgba(0,0,0,0.65)',
                    border: 'none',
                    color: '#fff',
                    borderRadius: '50%',
                    width: '18px',
                    height: '18px',
                    padding: 0,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SINGLE MEDIA (VIDEO) PREVIEW */}
      {mediaUrls.length === 0 && media && (
        <div style={{ position: 'relative', marginBottom: '14px', maxHeight: '220px', overflow: 'hidden', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)' }}>
          {mediaType === 'image' ? (
            <img src={media} alt="Upload preview" style={{ width: '100%', maxHeight: '220px', objectFit: 'cover' }} />
          ) : (
            <video
              src={media}
              controls
              controlsList="nodownload"
              onContextMenu={(e) => e.preventDefault()}
              style={{ width: '100%', maxHeight: '220px' }}
            />
          )}
          <button
            type="button"
            onClick={() => { setMedia(''); setMediaType('none'); }}
            style={{ position: 'absolute', top: '8px', right: '8px', background: 'rgba(0,0,0,0.7)', border: 'none', color: '#fff', borderRadius: '50%', padding: '4px', cursor: 'pointer' }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* ATTACHED DOCUMENTS PREVIEW (HORIZONTAL PREVIEW IN COMPOSER) */}
      {isProcessingDocs && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', padding: '8px 12px', background: 'var(--bg-surface-secondary)', borderRadius: '8px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
          <Loader2 size={16} className="hive-spin" style={{ animation: 'spin 1s linear infinite' }} />
          <span>Processing document and generating multi-page previews...</span>
        </div>
      )}

      {attachedDocs.length > 0 && (
        <div style={{ marginBottom: '14px', display: 'flex', gap: '10px', overflowX: 'auto', paddingBottom: '6px' }}>
          {attachedDocs.map((doc, idx) => (
            <div
              key={idx}
              style={{
                position: 'relative',
                minWidth: '200px',
                background: 'var(--bg-surface-secondary)',
                border: '1px solid var(--border-subtle-gray)',
                borderRadius: '10px',
                padding: '10px 12px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              <FileText size={18} color="var(--accent-primary)" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <span style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {doc.filename}
                </span>
                <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                  {(doc.size / (1024 * 1024)).toFixed(1)} MB {doc.pageCount ? `• ${doc.pageCount} ${doc.pageCount === 1 ? 'page' : 'pages'}` : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={() => removeDoc(idx)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '2px' }}
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* POLL CREATION INTERFACE */}
      {activeAction === 'poll' && (
        <div style={{ background: 'var(--bg-surface-secondary)', border: '1px solid var(--border-subtle-gray)', borderRadius: '12px', padding: '14px', marginBottom: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.84rem', fontWeight: '700', color: 'var(--text-primary)' }}>Create a Poll</span>
            <button type="button" onClick={() => setActiveAction('post')} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
              <X size={14} />
            </button>
          </div>

          <input
            type="text"
            value={pollQuestion}
            onChange={(e) => setPollQuestion(e.target.value)}
            placeholder="Ask a question... (e.g. What technology should we use for next project?)"
            className="hive-input"
            style={{ fontSize: '0.85rem' }}
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {pollOptions.map((opt, idx) => (
              <div key={idx} style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <input
                  type="text"
                  value={opt}
                  onChange={(e) => handleUpdatePollOption(idx, e.target.value)}
                  placeholder={`Option ${idx + 1}`}
                  className="hive-input"
                  style={{ fontSize: '0.82rem' }}
                />
                {pollOptions.length > 2 && (
                  <button type="button" onClick={() => handleRemovePollOption(idx)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>

          {pollOptions.length < 5 && (
            <button
              type="button"
              onClick={handleAddPollOption}
              className="btn-secondary"
              style={{ padding: '6px 12px', fontSize: '0.78rem', alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Plus size={13} />
              <span>Add Option</span>
            </button>
          )}
        </div>
      )}

      {/* EVENT CREATION INTERFACE */}
      {activeAction === 'event' && (
        <div style={{ background: 'var(--bg-surface-secondary)', border: '1px solid var(--border-subtle-gray)', borderRadius: '12px', padding: '14px', marginBottom: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.84rem', fontWeight: '700', color: 'var(--text-primary)' }}>Create Campus Event</span>
            <button type="button" onClick={() => setActiveAction('post')} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
              <X size={14} />
            </button>
          </div>

          <input
            type="text"
            value={eventData.title}
            onChange={(e) => setEventData({ ...eventData, title: e.target.value })}
            placeholder="Event Name (e.g. Hackathon 2026)"
            className="hive-input"
            style={{ fontSize: '0.85rem' }}
          />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
            <div>
              <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Date</label>
              <input
                type="date"
                value={eventData.date}
                onChange={(e) => setEventData({ ...eventData, date: e.target.value })}
                className="hive-input"
                style={{ fontSize: '0.8rem' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Start Time</label>
              <input
                type="text"
                value={eventData.startTime}
                onChange={(e) => setEventData({ ...eventData, startTime: e.target.value })}
                placeholder="9:00 AM"
                className="hive-input"
                style={{ fontSize: '0.8rem' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>End Time</label>
              <input
                type="text"
                value={eventData.endTime}
                onChange={(e) => setEventData({ ...eventData, endTime: e.target.value })}
                placeholder="5:00 PM"
                className="hive-input"
                style={{ fontSize: '0.8rem' }}
              />
            </div>
          </div>

          <input
            type="text"
            value={eventData.location}
            onChange={(e) => setEventData({ ...eventData, location: e.target.value })}
            placeholder="Location (e.g. Main Auditorium)"
            className="hive-input"
            style={{ fontSize: '0.82rem' }}
          />
        </div>
      )}

      {/* ACTION PILLS & FAR RIGHT POST BUTTON */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          borderTop: '1px solid var(--border-subtle-gray)',
          paddingTop: '14px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleMediaUpload}
            accept="image/*"
            multiple
            style={{ display: 'none' }}
          />

          <input
            type="file"
            ref={videoInputRef}
            onChange={handleVideoUpload}
            accept="video/*"
            style={{ display: 'none' }}
          />

          <input
            type="file"
            ref={docInputRef}
            onChange={handleDocUpload}
            accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv"
            multiple
            style={{ display: 'none' }}
          />

          <button
            type="button"
            onClick={() => setActiveAction('post')}
            className={`action-pill ${activeAction === 'post' ? 'active' : ''}`}
          >
            <Edit3 size={15} />
            <span>Post</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveAction('photo'); fileInputRef.current?.click(); }}
            className={`action-pill ${activeAction === 'photo' ? 'active' : ''}`}
          >
            <Image size={15} />
            <span>Photo</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveAction('video'); videoInputRef.current?.click(); }}
            className={`action-pill ${activeAction === 'video' ? 'active' : ''}`}
          >
            <Video size={15} />
            <span>Video</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveAction('document'); docInputRef.current?.click(); }}
            className={`action-pill ${activeAction === 'document' ? 'active' : ''}`}
          >
            <FileText size={15} />
            <span>Document</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveAction('event'); setIsExpanded(true); }}
            className={`action-pill ${activeAction === 'event' ? 'active' : ''}`}
          >
            <Calendar size={15} />
            <span>Event</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveAction('poll'); setIsExpanded(true); }}
            className={`action-pill ${activeAction === 'poll' ? 'active' : ''}`}
          >
            <BarChart2 size={15} />
            <span>Poll</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handlePublish}
          disabled={isPublishing}
          className="btn-primary"
          style={{ padding: '8px 24px', fontSize: '0.88rem' }}
        >
          <span>{isPublishing ? 'Posting...' : 'Post'}</span>
        </button>
      </div>
    </div>
  );
};

export default PostComposer;
