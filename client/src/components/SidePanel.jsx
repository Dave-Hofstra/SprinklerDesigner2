import React from 'react';
import Gv from '../config/appConfig';

/**
 * SidePanel - A single collapsible panel with two tabs: "Zones" and "Sprinkler".
 */
export default function SidePanel({
  isOpen,
  onToggle,
  activeTab,
  onSetActiveTab,
  zoneContent,
  sprinklerContent,
  hasSelection,
  nextSchedule,
}) {
  return (
    <>
      {/* Panel */}
      <div
        className={`side-panel ${isOpen ? 'side-panel--open' : ''}`}
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          bottom: 0,
          width: 280,
          maxWidth: '85vw',
          zIndex: 9998,
          background: 'var(--bg-panel)',
          borderLeft: '1px solid var(--border-dim)',
          display: 'flex',
          flexDirection: 'column',
          transform: isOpen ? 'translateX(0)' : 'translateX(100%)',
          transition: 'transform 0.25s ease',
          boxShadow: isOpen ? '-4px 0 16px rgba(0,0,0,0.4)' : 'none',
        }}
      >
        {/* Header row: next schedule + close button */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '6px 8px',
            borderBottom: '1px solid var(--border-dim)',
            background: 'var(--bg-primary)',
          }}
        >
          {nextSchedule ? (
            <span
              style={{
                fontSize: 11,
                color: 'var(--text-dim)',
                fontWeight: 500,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
              title={nextSchedule.formatted}
            >
              {nextSchedule.formatted}
            </span>
          ) : (
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              No schedule
            </span>
          )}
          <button
            onClick={onToggle}
            title="Close panel"
            style={{
              width: 44,
              height: 44,
              fontSize: 22,
              border: 'none',
              borderRadius: 4,
              background: 'transparent',
              color: 'var(--text-dim)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => { e.target.style.background = 'var(--bg-panel-hover)'; e.target.style.color = 'var(--text)'; }}
            onMouseLeave={(e) => { e.target.style.background = 'transparent'; e.target.style.color = 'var(--text-dim)'; }}
          >
            ✕
          </button>
        </div>

        {/* Tab bar */}
        <div
          style={{
            display: 'flex',
            borderBottom: '1px solid var(--border-dim)',
            background: 'var(--bg-primary)',
            flexShrink: 0,
          }}
        >
          <button
            onClick={() => onSetActiveTab('zones')}
            style={{
              flex: 1,
              padding: '8px 4px',
              fontSize: 12,
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: 0.5,
              border: 'none',
              background: 'transparent',
              color: activeTab === 'zones' ? 'var(--accent)' : 'var(--text-dim)',
              cursor: 'pointer',
              borderBottom: activeTab === 'zones' ? '2px solid var(--accent)' : '2px solid transparent',
              transition: 'all 0.15s ease',
            }}
          >
            Zones
          </button>
          <button
            onClick={() => onSetActiveTab('sprinkler')}
            style={{
              flex: 1,
              padding: '8px 4px',
              fontSize: 12,
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: 0.5,
              border: 'none',
              background: 'transparent',
              color: activeTab === 'sprinkler' ? 'var(--accent)' : 'var(--text-dim)',
              cursor: 'pointer',
              borderBottom: activeTab === 'sprinkler' ? '2px solid var(--accent)' : '2px solid transparent',
              transition: 'all 0.15s ease',
            }}
          >
            Sprinkler
            {hasSelection && (
              <span
                style={{
                  display: 'inline-block',
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  background: 'var(--accent)',
                  marginLeft: 4,
                  verticalAlign: 'middle',
                }}
              />
            )}
          </button>
        </div>

        {/* Tab content */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            overflowX: 'hidden',
          }}
        >
          {activeTab === 'zones' ? zoneContent : sprinklerContent}
        </div>

        {/* Version stamp */}
        <div
          className="version-stamp"
          style={{
            padding: '6px 12px',
            fontSize: 10,
            color: 'var(--text-muted)',
            textAlign: 'center',
            borderTop: '1px solid var(--border-dim)',
            background: 'var(--bg-primary)',
            flexShrink: 0,
          }}
        >
          {Gv.build}
        </div>
      </div>
    </>
  );
}