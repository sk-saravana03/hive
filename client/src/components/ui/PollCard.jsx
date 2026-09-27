import React, { useState } from 'react';
import API from '../../services/api';
import { CheckCircle2 } from 'lucide-react';

const PollCard = ({ postId, poll, currentUser, showToast }) => {
  const [selectedOption, setSelectedOption] = useState(null);
  const [currentPoll, setCurrentPoll] = useState(poll);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!currentPoll || !currentPoll.question || !currentPoll.options) return null;

  const totalVotes = currentPoll.options.reduce((sum, opt) => sum + (opt.votes?.length || 0), 0);

  // Check if current user has voted on any option
  const userVotedOptionIndex = currentPoll.options.findIndex((opt) =>
    opt.votes?.some((vId) => vId.toString() === currentUser?._id?.toString())
  );
  const hasVoted = userVotedOptionIndex !== -1;

  const handleVote = async (index) => {
    const targetIdx = index !== undefined ? index : selectedOption;
    if (targetIdx === null || targetIdx === undefined) return;

    try {
      setIsSubmitting(true);
      const res = await API.post(`/posts/${postId}/poll/vote`, { optionIndex: targetIdx });
      if (res.data?.success && res.data.poll) {
        setCurrentPoll(res.data.poll);
        if (showToast) showToast('Vote submitted!');
      }
    } catch (err) {
      console.error('Poll vote error:', err);
      if (showToast) showToast('Error submitting vote.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      style={{
        background: 'var(--bg-surface-secondary)',
        border: '1px solid var(--border-subtle-gray)',
        borderRadius: '12px',
        padding: '16px',
        marginBottom: '14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px'
      }}
    >
      {/* Poll Question */}
      <h4 style={{ fontSize: '0.92rem', fontWeight: '700', color: 'var(--text-primary)', lineHeight: '1.4' }}>
        {currentPoll.question}
      </h4>

      {/* Options List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {currentPoll.options.map((opt, idx) => {
          const voteCount = opt.votes?.length || 0;
          const percentage = totalVotes > 0 ? Math.round((voteCount / totalVotes) * 100) : 0;
          const isUserChoice = userVotedOptionIndex === idx;

          if (hasVoted) {
            // RESULT STATE (PERCENTAGE BARS)
            return (
              <div
                key={idx}
                style={{
                  position: 'relative',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  border: isUserChoice ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle-gray)',
                  background: 'var(--bg-surface)',
                  overflow: 'hidden',
                  cursor: 'pointer'
                }}
                onClick={() => handleVote(idx)}
              >
                {/* Progress bar background fill */}
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    bottom: 0,
                    width: `${percentage}%`,
                    background: isUserChoice ? 'var(--accent-light-blue)' : 'var(--bg-surface-hover)',
                    transition: 'width 0.4s ease',
                    zIndex: 1
                  }}
                />

                <div
                  style={{
                    position: 'relative',
                    zIndex: 2,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '0.84rem'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {isUserChoice && <CheckCircle2 size={15} color="var(--accent-primary)" fill="var(--accent-primary)" stroke="#fff" />}
                    <span style={{ fontWeight: isUserChoice ? '700' : '500', color: 'var(--text-primary)' }}>
                      {opt.optionText}
                    </span>
                  </div>
                  <span style={{ fontWeight: '700', color: 'var(--text-secondary)' }}>
                    {percentage}% ({voteCount})
                  </span>
                </div>
              </div>
            );
          }

          // VOTING STATE (RADIO OPTIONS)
          const isSelected = selectedOption === idx;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => setSelectedOption(idx)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                width: '100%',
                padding: '10px 14px',
                borderRadius: '8px',
                border: isSelected ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle-gray)',
                background: isSelected ? 'var(--accent-light-blue)' : 'var(--bg-surface)',
                color: 'var(--text-primary)',
                fontSize: '0.86rem',
                fontWeight: isSelected ? '600' : '400',
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'all 0.15s ease'
              }}
            >
              <div
                style={{
                  width: '16px',
                  height: '16px',
                  borderRadius: '50%',
                  border: isSelected ? '5px solid var(--accent-primary)' : '1.5px solid var(--border-medium)',
                  background: 'var(--bg-surface)',
                  flexShrink: 0
                }}
              />
              <span>{opt.optionText}</span>
            </button>
          );
        })}
      </div>

      {/* Poll Footer */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '4px' }}>
        <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
          {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'} · {hasVoted ? 'Final results' : 'Select an option to vote'}
        </span>

        {!hasVoted && (
          <button
            type="button"
            onClick={() => handleVote()}
            disabled={selectedOption === null || isSubmitting}
            className="btn-primary"
            style={{ padding: '5px 16px', fontSize: '0.78rem' }}
          >
            {isSubmitting ? 'Voting...' : 'Vote'}
          </button>
        )}
      </div>
    </div>
  );
};

export default PollCard;

