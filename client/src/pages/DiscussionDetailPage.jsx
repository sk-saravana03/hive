import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  ArrowLeft,
  ThumbsUp,
  MessageSquare,
  Eye,
  Send,
  CheckCircle2
} from 'lucide-react';

const DiscussionDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [question, setQuestion] = useState(null);
  const [loading, setLoading] = useState(true);
  const [answerContent, setAnswerContent] = useState('');
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchQuestionDetails = async () => {
    try {
      setLoading(true);
      const res = await API.get(`/discussions/${id}`);
      if (res.data?.success) {
        setQuestion(res.data.question);
      }
    } catch (err) {
      console.error('Error fetching discussion question details:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuestionDetails();
  }, [id]);

  const handleUpvoteQuestion = async () => {
    try {
      const res = await API.put(`/discussions/${id}/upvote`);
      if (res.data?.success) {
        setQuestion((prev) => ({
          ...prev,
          isUpvoted: res.data.isUpvoted,
          upvotesCount: res.data.upvotesCount
        }));
      }
    } catch (err) {
      console.error('Upvote error:', err);
    }
  };

  const handlePostAnswer = async (e) => {
    e.preventDefault();
    if (!answerContent.trim()) {
      setErrorMsg('Answer content cannot be empty.');
      return;
    }

    try {
      setSubmittingAnswer(true);
      setErrorMsg('');
      const res = await API.post(`/discussions/${id}/answers`, {
        content: answerContent.trim()
      });

      if (res.data?.success) {
        setAnswerContent('');
        fetchQuestionDetails();
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to post answer.');
    } finally {
      setSubmittingAnswer(false);
    }
  };

  if (loading) {
    return (
      <div style={{ maxWidth: '900px', margin: '0 auto', padding: '24px 0' }}>
        <div className="hive-card" style={{ padding: '24px', borderRadius: '16px' }}>
          <div className="skeleton-box" style={{ width: '60%', height: '24px', marginBottom: '14px' }} />
          <div className="skeleton-box" style={{ width: '90%', height: '60px' }} />
        </div>
      </div>
    );
  }

  if (!question) {
    return (
      <div style={{ maxWidth: '900px', margin: '0 auto', textAlign: 'center', padding: '48px 0' }}>
        <h3 className="heading-font" style={{ fontSize: '1.1rem', fontWeight: '700', color: 'var(--text-primary)' }}>
          Question not found.
        </h3>
        <button
          onClick={() => navigate('/discussions')}
          className="btn-secondary"
          style={{ marginTop: '14px', padding: '8px 16px', borderRadius: '10px' }}
        >
          Back to Discussions
        </button>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', width: '100%' }}>
      {/* BACK BUTTON */}
      <button
        onClick={() => navigate('/discussions')}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          background: 'none',
          border: 'none',
          color: 'var(--text-muted)',
          fontSize: '0.84rem',
          fontWeight: '600',
          cursor: 'pointer',
          marginBottom: '16px'
        }}
      >
        <ArrowLeft size={16} />
        <span>Back to Discussions</span>
      </button>

      {/* QUESTION HEADER CARD */}
      <div className="hive-card" style={{ padding: '28px', borderRadius: '20px', background: 'var(--bg-surface)', marginBottom: '24px' }}>
        {/* AUTHOR & METRICS */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <img
              src={question.authorAvatar || `https://api.dicebear.com/7.x/identicon/svg?seed=${question.authorName}`}
              alt={question.authorName}
              style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover' }}
            />
            <div>
              <span style={{ fontSize: '0.9rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>
                {question.authorName}
              </span>
              <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                Asked {question.createdAt ? new Date(question.createdAt).toLocaleString() : 'Recently'}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Eye size={15} />
              <span>{question.viewsCount || 0} Views</span>
            </div>
          </div>
        </div>

        {/* QUESTION TITLE */}
        <h1
          className="heading-font"
          style={{
            fontSize: '1.3rem',
            fontWeight: '800',
            color: 'var(--text-primary)',
            lineHeight: '1.4',
            marginBottom: '14px'
          }}
        >
          {question.title}
        </h1>

        {/* DESCRIPTION */}
        <div
          style={{
            fontSize: '0.92rem',
            color: 'var(--text-secondary)',
            lineHeight: '1.6',
            whiteSpace: 'pre-wrap',
            marginBottom: '20px'
          }}
        >
          {question.description}
        </div>

        {/* TAGS & UPVOTE BAR */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderTop: '1px solid var(--border-subtle-gray)', paddingTop: '16px' }}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {(question.tags || []).map((t, idx) => (
              <span
                key={idx}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  fontSize: '0.76rem',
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

          <button
            onClick={handleUpvoteQuestion}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '10px',
              border: question.isUpvoted ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle-gray)',
              background: question.isUpvoted ? 'var(--accent-light-blue)' : 'var(--bg-surface-secondary)',
              color: question.isUpvoted ? 'var(--accent-light-blue-text)' : 'var(--text-primary)',
              fontWeight: '700',
              fontSize: '0.84rem',
              cursor: 'pointer'
            }}
          >
            <ThumbsUp size={16} color={question.isUpvoted ? 'var(--accent-primary)' : 'var(--text-primary)'} />
            <span>{question.upvotesCount || 0} Upvotes</span>
          </button>
        </div>
      </div>

      {/* ANSWERS SECTION */}
      <div style={{ marginBottom: '24px' }}>
        <h3 className="heading-font" style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '16px' }}>
          {question.answers ? question.answers.length : 0} Answers
        </h3>

        {(!question.answers || question.answers.length === 0) ? (
          <div className="hive-card" style={{ padding: '24px', borderRadius: '16px', textAlign: 'center', color: 'var(--text-muted)' }}>
            No answers posted yet. Be the first to answer this question!
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {question.answers.map((ans, index) => (
              <div
                key={ans._id || index}
                className="hive-card"
                style={{
                  padding: '20px',
                  borderRadius: '16px',
                  background: 'var(--bg-surface)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <img
                      src={ans.authorAvatar || `https://api.dicebear.com/7.x/identicon/svg?seed=${ans.authorName}`}
                      alt={ans.authorName}
                      style={{ width: '30px', height: '30px', borderRadius: '50%', objectFit: 'cover' }}
                    />
                    <div>
                      <span style={{ fontSize: '0.86rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>
                        {ans.authorName}
                      </span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        {ans.createdAt ? new Date(ans.createdAt).toLocaleString() : 'Recently'}
                      </span>
                    </div>
                  </div>

                  <div className="badge-royal" style={{ fontSize: '0.65rem' }}>
                    {ans.authorRole || 'Member'}
                  </div>
                </div>

                <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: '1.6', whiteSpace: 'pre-wrap' }}>
                  {ans.content}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ANSWER SUBMISSION FORM */}
      <div className="hive-card" style={{ padding: '24px', borderRadius: '20px', background: 'var(--bg-surface)' }}>
        <h3 className="heading-font" style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '12px' }}>
          Your Answer
        </h3>

        {errorMsg && (
          <div style={{ color: '#ef4444', fontSize: '0.8rem', marginBottom: '10px', fontWeight: '600' }}>
            {errorMsg}
          </div>
        )}

        <form onSubmit={handlePostAnswer} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <textarea
            value={answerContent}
            onChange={(e) => setAnswerContent(e.target.value)}
            placeholder="Write a clear, detailed solution to answer this question..."
            className="hive-input"
            style={{ width: '100%', minHeight: '110px', borderRadius: '12px', fontSize: '0.88rem', resize: 'vertical' }}
            required
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="submit"
              disabled={submittingAnswer}
              className="btn-primary"
              style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '9px 20px', borderRadius: '10px', fontSize: '0.86rem', fontWeight: '700' }}
            >
              <Send size={16} />
              <span>{submittingAnswer ? 'Posting...' : 'Post Answer'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default DiscussionDetailPage;

