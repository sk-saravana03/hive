import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

const FeedTabs = ({ activeTab, onTabChange }) => {
  const [filterDropdown, setFilterDropdown] = useState('All');
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const tabs = [
    { id: 'all', label: 'For You' },
    { id: 'following', label: 'Following' },
    { id: 'recent', label: 'Recent' },
    { id: 'official', label: 'Events' }
  ];

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottom: '1px solid var(--border-subtle-gray)',
        paddingBottom: '2px',
        marginTop: '6px'
      }}
    >
      {/* Feed Tabs List */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              style={{
                position: 'relative',
                padding: '8px 4px 12px 4px',
                background: 'transparent',
                border: 'none',
                color: isActive ? 'var(--accent-primary)' : 'var(--text-secondary)',
                fontWeight: isActive ? '700' : '500',
                fontSize: '0.9rem',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              <span>{tab.label}</span>
              {isActive && (
                <div
                  style={{
                    position: 'absolute',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    height: '2.5px',
                    background: 'var(--accent-primary)',
                    borderRadius: '2px'
                  }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Far Right Filter Dropdown: All ∨ */}
      <div style={{ position: 'relative' }}>
        <button
          onClick={() => setIsFilterOpen(!isFilterOpen)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle-gray)',
            borderRadius: '16px',
            padding: '4px 12px',
            fontSize: '0.8rem',
            fontWeight: '600',
            color: 'var(--text-secondary)',
            cursor: 'pointer'
          }}
        >
          <span>{filterDropdown}</span>
          <ChevronDown size={14} />
        </button>

        {isFilterOpen && (
          <div
            style={{
              position: 'absolute',
              top: '32px',
              right: 0,
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-medium)',
              borderRadius: '12px',
              padding: '4px',
              boxShadow: 'var(--shadow-md)',
              zIndex: 100,
              minWidth: '110px'
            }}
          >
            {['All', 'Posts', 'Notices', 'Polls'].map((opt) => (
              <button
                key={opt}
                onClick={() => {
                  setFilterDropdown(opt);
                  setIsFilterOpen(false);
                }}
                style={{
                  display: 'block',
                  width: '100%',
                  textAlign: 'left',
                  padding: '6px 10px',
                  background: 'none',
                  border: 'none',
                  fontSize: '0.78rem',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  borderRadius: '6px'
                }}
              >
                {opt}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default FeedTabs;
