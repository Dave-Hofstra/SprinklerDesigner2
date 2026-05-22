import React from 'react';

/**
 * SprinklerList - Scrollable list of all sprinklers for quick selection.
 * Shows zone color dot, sprinkler ID, type, pattern, distance.
 */
export default function SprinklerList({ sprinklers, zones, onSelect, onRequestAdd }) {
  const sorted = [...sprinklers].sort((a, b) => {
    if (a.zone !== b.zone) return a.zone - b.zone;
    return a.id - b.id;
  });

  return (
    <div style={{ padding: '8px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 8,
          padding: '4px 8px',
        }}
      >
        <strong style={{ fontSize: 13, color: 'var(--text)' }}>
          {sprinklers.length} Sprinkler{sprinklers.length !== 1 ? 's' : ''}
        </strong>
        <button
          className="add-btn"
          onClick={onRequestAdd}
          title="Add sprinkler at map center"
          style={{
            padding: '4px 12px',
            border: '1px solid var(--accent)',
            borderRadius: 4,
            background: 'var(--accent)',
            color: '#fff',
            fontSize: 12,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          + Add
        </button>
      </div>

      {sorted.length === 0 && (
        <div
          style={{
            padding: 24,
            textAlign: 'center',
            color: 'var(--text-dim)',
            fontSize: 13,
          }}
        >
          No sprinklers yet. Tap the map or click "+" to add one.
        </div>
      )}

      {sorted.map((s) => {
        const zoneLabel = zones[s.zone]
          ? `Z${s.zone}`
          : `Z${s.zone}`;
        return (
          <div
            key={s.id}
            onClick={() => onSelect(s.id)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 10px',
              marginBottom: 4,
              borderRadius: 6,
              cursor: 'pointer',
              background: 'var(--bg-panel-hover)',
              border: '1px solid var(--border-dim)',
              transition: 'background 0.1s ease',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--accent-dim)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--bg-panel-hover)'; }}
          >
            {/* Zone color dot */}
            <div
              style={{
                width: 12,
                height: 12,
                borderRadius: '50%',
                background: s.color,
                flexShrink: 0,
              }}
            />
            {/* Info */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>
                #{s.id}
                <span style={{ fontWeight: 400, color: 'var(--accent)', marginLeft: 6 }}>
                  {zoneLabel}
                </span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 1 }}>
                {s.type} · {s.distance}ft · {s.pattern === 'Full' ? 'Full' : s.pattern === '1/2' ? 'Half' : 'Quarter'}
              </div>
            </div>
            {/* Arrow */}
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-dim)" strokeWidth="2">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </div>
        );
      })}
    </div>
  );
}