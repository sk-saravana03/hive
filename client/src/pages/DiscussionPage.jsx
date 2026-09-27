import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  MessageSquareCode,
  Search,
  Plus,
  Eye,
  ThumbsUp,
  MessageSquare,
  Tag,
  X,
  Sparkles
} from 'lucide-react';

const DiscussionPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState('');

  // Ask Question Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newTags, setNewTags] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchQuestions = async () => {
    try {
      setLoading(true);
      let url = '/discussions';
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.append('q', searchQuery.trim());
      if (selectedTag) params.append('tag', selectedTag);
      if (params.toString()) url += `?${params.toString()}`;

      const res = await API.get(url);
      if (res.data?.success) {
        setQuestions(res.data.questions || []);
      }
    } catch (err) {
      console.error('Error fetching discussions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuestions();
  }, [selectedTag]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchQuestions();
  };

  const handleAskQuestionSubmit = async (e) => {
    e.preventDefault();
    if (!newTitle.trim() || !newDescription.trim()) {
      setErrorMsg('Please provide both question title and description.');
      return;
    }

    try {
      setSubmitting(true);
      setErrorMsg('');
      const res = await API.post('/discussions', {
        title: newTitle.trim(),
        description: newDescription.trim(),
        tags: newTags
      });

      if (res.data?.success) {
        setIsModalOpen(false);
        setNewTitle('');
        setNewDescription('');
        setNewTags('');
        fetchQuestions();
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to post discussion question.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpvote = async (e, questionId) => {
    e.stopPropagation();
    try {
      const res = await API.put(`/discussions/${questionId}/upvote`);
      if (res.data?.success) {
        setQuestions((prev) =>
          prev.map((q) =>
            q._id === questionId
              ? {
                  ...q,
                  isUpvoted: res.data.isUpvoted,
                  upvotesCount: res.data.upvotesCount
                }
              : q
          )
        );
      }
    } catch (err) {
      console.error('Upvote error:', err);
    }
  };

  return (
    <div style={{ width: '100%', maxWidth: '1100px', margin: '0 auto' }}>
      {/* HEADER SECTION */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
          marginBottom: '24px'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  background: 'var(--accent-light-blue)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--accent-primary)'
                }}
              >
                <MessageSquareCode size={20} />
              </div>
              <h1 className="heading-font" style={{ fontSize: '1.4rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
                Campus Discussions & Q&A
              </h1>
            </div>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '4px', margin: 0 }}>
              Ask technical & academic questions, share solutions, and help fellow students.
            </p>
          </div>

          <button
            onClick={() => setIsModalOpen(true)}
            className="btn-primary"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 18px',
              borderRadius: '12px',
              fontWeight: '700',
              fontSize: '0.88rem'
            }}
          >
            <Plus size={18} />
            <span>Ask a Question</span>
          </button>
        </div>

        {/* SEARCH BAR & FILTER TAGS */}
        <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: '12px', width: '100%' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search
              size={16}
              color="var(--text-muted)"
              style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search existing questions by title, tags, or content..."
              className="hive-input"
              style={{
                width: '100%',
                paddingLeft: '38px',
                height: '42px',
                borderRadius: '12px',
                fontSize: '0.88rem'
              }}
            />
          </div>

          <button
            type="submit"
            className="btn-secondary"
            style={{ padding: '0 20px', borderRadius: '12px', fontSize: '0.86rem', fontWeight: '600' }}
          >
            Search
          </button>
        </form>

        {/* POPULAR TAG FILTERS */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-muted)' }}>Filter by tag:</span>
          {['all', 'react', 'mongodb', 'nodejs', 'python', 'javascript', 'interview-prep', 'database'].map((tag) => {
            const isSelected = (tag === 'all' && !selectedTag) || selectedTag === tag;
            return (
              <button
                key={tag}
                onClick={() => setSelectedTag(tag === 'all' ? '' : tag)}
                style={{
                  padding: '4px 12px',
                  borderRadius: '16px',
                  fontSize: '0.76rem',
                  fontWeight: '600',
                  border: isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle-gray)',
                  background: isSelected ? 'var(--accent-light-blue)' : 'var(--bg-surface-secondary)',
                  color: isSelected ? 'var(--accent-light-blue-text)' : 'var(--text-secondary)',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                #{tag}
              </button>
            );
          })}
        </div>
      </div>

      {/* QUESTION STREAM */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {[1, 2, 3].map((n) => (
            <div key={n} className="hive-card" style={{ padding: '20px', borderRadius: '16px' }}>
              <div className="skeleton-box" style={{ width: '70%', height: '18px', marginBottom: '10px' }} />
              <div className="skeleton-box" style={{ width: '90%', height: '14px', marginBottom: '14px' }} />
              <div style={{ display: 'flex', gap: '8px' }}>
                <div className="skeleton-box" style={{ width: '60px', height: '12px' }} />
                <div className="skeleton-box" style={{ width: '60px', height: '12px' }} />
              </div>
            </div>
          ))}
        </div>
      ) : questions.length === 0 ? (
        <div
          className="hive-card"
          style={{
            padding: '48px 24px',
            textAlign: 'center',
            borderRadius: '16px',
            background: 'var(--bg-surface)'
          }}
        >
          <MessageSquareCode size={40} color="var(--text-muted)" style={{ marginBottom: '12px' }} />
          <h3 className="heading-font" style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '6px' }}>
            No discussion questions found.
          </h3>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
            Be the first to post a question and start a technical conversation.
          </p>
          <button
            onClick={() => setIsModalOpen(true)}
            className="btn-primary"
            style={{ padding: '8px 18px', borderRadius: '10px', fontSize: '0.84rem' }}
          >
            Ask a Question
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {questions.map((q) => (
            <div
              key={q._id}
              onClick={() => navigate(`/discussions/${q._id}`)}
              className="hive-card"
              style={{
                padding: '20px',
                borderRadius: '16px',
                cursor: 'pointer',
                transition: 'border-color 0.15s ease',
                background: 'var(--bg-surface)'
              }}
            >
              {/* TOP HEADER: AUTHOR & TIMESTAMP */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <img
                    src={q.authorAvatar || `https://api.dicebear.com/7.x/identicon/svg?seed=${q.authorName}`}
                    alt={q.authorName}
                    style={{ width: '28px', height: '28px', borderRadius: '50%', objectFit: 'cover' }}
                  />
                  <div>
                    <span style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                      {q.authorName}
                    </span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginLeft: '8px' }}>
                      Asked {q.createdAt ? new Date(q.createdAt).toLocaleDateString() : 'Recently'}
                    </span>
                  </div>
                </div>

                <div className="badge-royal" style={{ fontSize: '0.68rem', textTransform: 'capitalize' }}>
                  {q.authorRole || 'Student'}
                </div>
              </div>

              {/* QUESTION TITLE */}
              <h2
                className="heading-font"
                style={{
                  fontSize: '1.05rem',
                  fontWeight: '700',
                  color: 'var(--text-primary)',
                  marginBottom: '8px',
                  lineHeight: '1.4'
                }}
              >
                {q.title}
              </h2>

              {/* DESCRIPTION PREVIEW */}
              <p
                style={{
                  fontSize: '0.86rem',
                  color: 'var(--text-secondary)',
                  lineHeight: '1.5',
                  marginBottom: '14px',
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden'
                }}
              >
                {q.description}
              </p>

              {/* TAGS & METRICS BAR */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {(q.tags || []).map((t, idx) => (
                    <span
                      key={idx}
                      style={{
                        padding: '3px 8px',
                        borderRadius: '6px',
                        fontSize: '0.72rem',
                        fontWeight: '600',
                        background: 'var(--bg-surface-secondary)',
                        color: 'var(--text-secondary)',
                        border: '1px solid var(--border-subtle-gray)'
                      }}
                    >
                      #{t}
                    </span>
                  ))}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  <button
                    onClick={(e) => handleUpvote(e, q._id)}
                    style={{
                      background: 'none',
                      border: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      color: q.isUpvoted ? 'var(--accent-primary)' : 'var(--text-muted)',
                      cursor: 'pointer',
                      fontWeight: q.isUpvoted ? '700' : '500'
                    }}
                  >
                    <ThumbsUp size={15} color={q.isUpvoted ? 'var(--accent-primary)' : 'var(--text-muted)'} />
                    <span>{q.upvotesCount || 0} Upvotes</span>
                  </button>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <MessageSquare size={15} />
                    <span>{q.answersCount || 0} Answers</span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Eye size={15} />
                    <span>{q.viewsCount || 0} Views</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ASK QUESTION MODAL */}
      {isModalOpen && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '16px'
          }}
        >
          <div
            className="hive-card"
            style={{
              width: '100%',
              maxWidth: '560px',
              padding: '24px',
              borderRadius: '20px',
              background: 'var(--bg-surface)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Sparkles size={18} color="var(--accent-primary)" />
                <h3 className="heading-font" style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                  Ask a Discussion Question
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            {errorMsg && (
              <div style={{ color: '#ef4444', fontSize: '0.8rem', marginBottom: '12px', fontWeight: '600' }}>
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleAskQuestionSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Question Title *
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. How can I optimize a MongoDB aggregation query?"
                  className="hive-input"
                  style={{ width: '100%', borderRadius: '10px', fontSize: '0.86rem' }}
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Question Description *
                </label>
                <textarea
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Provide background context, code snippets, or error details..."
                  className="hive-input"
                  style={{ width: '100%', minHeight: '110px', borderRadius: '10px', fontSize: '0.86rem', resize: 'vertical' }}
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Tags (comma separated)
                </label>
                <input
                  type="text"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  placeholder="e.g. mongodb, nodejs, database"
                  className="hive-input"
                  style={{ width: '100%', borderRadius: '10px', fontSize: '0.86rem' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="btn-secondary"
                  style={{ padding: '8px 16px', borderRadius: '10px', fontSize: '0.84rem' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary"
                  style={{ padding: '8px 18px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: '700' }}
                >
                  {submitting ? 'Posting...' : 'Post Question'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default DiscussionPage;

