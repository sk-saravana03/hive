import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  PlusSquare,
  Send,
  CheckCircle2,
  AlertCircle,
  Image,
  X
} from 'lucide-react';

const CreatePostPage = ({ onPostSuccess, propUser }) => {
  const { user: authUser } = useAuth();
  const user = propUser || authUser;
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [postType, setPostType] = useState('general');
  const [visibility, setVisibility] = useState('institution');
  const [content, setContent] = useState('');
  const [tag, setTag] = useState(user?.department || 'MCA Department');
  const [mediaUrl, setMediaUrl] = useState('');
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleMediaUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      alert('File size exceeds 8MB limit.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setMediaUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!content.trim()) {
      setError('Please enter post content.');
      return;
    }

    try {
      setLoading(true);
      const res = await API.post('/posts', {
        content: content.trim(),
        postType,
        tag,
        visibility,
        mediaUrl
      });

      if (res.data.success) {
        setSuccess(true);
        setTimeout(() => {
          if (onPostSuccess) {
            onPostSuccess();
          } else {
            navigate('/');
          }
        }, 1000);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Error creating post.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '720px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      <div className="hive-card" style={{ padding: '28px' }}>
        <div style={{ marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <PlusSquare size={20} color="var(--text-primary)" />
            <h1 className="heading-font" style={{ fontSize: '1.4rem', fontWeight: '800', color: 'var(--text-primary)' }}>
              Create Post
            </h1>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            Share an official notice, department update, placement drive info, or achievement.
          </p>
        </div>

        {success && (
          <div style={{
            background: 'var(--bg-surface-hover)',
            border: '1px solid var(--border-medium)',
            color: 'var(--text-primary)',
            padding: '10px 14px',
            borderRadius: '8px',
            marginBottom: '16px',
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
            <CheckCircle2 size={16} />
            <span>Post published successfully! Redirecting...</span>
          </div>
        )}

        {error && (
          <div style={{
            background: 'var(--bg-surface-hover)',
            border: '1px solid var(--border-medium)',
            color: 'var(--text-muted)',
            padding: '10px 14px',
            borderRadius: '8px',
            marginBottom: '16px',
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          {/* Post Category & Audience Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '0.75rem', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                Post Type
              </label>
              <select
                value={postType}
                onChange={(e) => setPostType(e.target.value)}
                className="hive-input"
              >
                <option value="general">General Update</option>
                <option value="announcement">Official Notice</option>
                <option value="achievement">Achievement</option>
                <option value="placement">Placement Drive</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.75rem', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                Audience Scope
              </label>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value)}
                className="hive-input"
              >
                <option value="institution">Campus Public</option>
                <option value="department">My Department Only</option>
                <option value="personal">Connections Only</option>
              </select>
            </div>
          </div>

          {/* Department / Topic Tag */}
          <div>
            <label style={{ fontSize: '0.75rem', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
              Department / Tag Label
            </label>
            <input
              type="text"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder="e.g. MCA Department"
              className="hive-input"
            />
          </div>

          {/* Content Body */}
          <div>
            <label style={{ fontSize: '0.75rem', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
              Content *
            </label>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your update..."
              className="hive-input"
              rows={5}
              required
            />
          </div>

          {/* Media Attachment */}
          <div>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleMediaUpload}
              accept="image/*"
              style={{ display: 'none' }}
            />
            
            {mediaUrl ? (
              <div style={{ position: 'relative', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--border-medium)' }}>
                <img src={mediaUrl} alt="Attached" style={{ width: '100%', maxHeight: '240px', objectFit: 'cover' }} />
                <button
                  type="button"
                  onClick={() => setMediaUrl('')}
                  style={{
                    position: 'absolute',
                    top: '8px',
                    right: '8px',
                    background: 'rgba(0,0,0,0.7)',
                    border: 'none',
                    color: 'var(--text-primary)',
                    borderRadius: '50%',
                    padding: '4px',
                    cursor: 'pointer'
                  }}
                >
                  <X size={16} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-secondary"
                style={{ width: '100%', padding: '10px', gap: '8px' }}
              >
                <Image size={16} />
                <span>Attach Image</span>
              </button>
            )}
          </div>

          {/* Submit */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '8px' }}>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="btn-secondary"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={loading || !content.trim()}
              className="btn-primary"
            >
              <span>{loading ? 'Publishing...' : 'Publish Post'}</span>
              <Send size={15} />
            </button>
          </div>

        </form>
      </div>

    </div>
  );
};

export default CreatePostPage;
