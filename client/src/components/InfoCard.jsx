import React from 'react';

const COLOR_PALETTE = [
  '#00b4d8', '#48cae4', '#90e0ef', '#00b4d880',
  '#f4a261', '#e76f51', '#e63946', '#d62828',
  '#2dc653', '#52b788', '#40916c', '#1b4332',
  '#ffd166', '#ffb703', '#fb8500', '#9b5de5',
];

const BRANDS = ['Toro', 'Rainbird'];
const TYPES = ['Spray Head', 'Gear-Driven Rotor'];
const DISTANCES = [5, 8, 10, 12, 15, 25];
const PATTERNS = ['1/4', '1/2', 'Full', 'Center Strip'];
const ZONES = [1, 2, 3, 4];

/**
 * InfoCard - Side panel content for editing a selected sprinkler.
 */
export default function InfoCard({ sprinkler, onUpdate, onDelete, onRequestAdd, onBack, embedded }) {
  const renderEmpty = () => (
    <div className="no-selection">
      <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 8v8M8 12h8" />
      </svg>
      <div>Tap on the map to add a sprinkler, or click "+"</div>
      <button
        className="add-btn"
        onClick={onRequestAdd}
        style={{
          marginTop: 16,
          padding: '8px 24px',
          border: '1px solid var(--accent)',
          borderRadius: 4,
          background: 'var(--accent)',
          color: '#fff',
          fontSize: 14,
          fontWeight: 600,
          cursor: 'pointer',
        }}
      >
        + Add Sprinkler
      </button>
    </div>
  );

  if (!sprinkler) {
    if (embedded) {
      return <div style={{ padding: '12px' }}>{renderEmpty()}</div>;
    }
    return (
      <div className="panel">
        <div className="panel-header">Sprinkler Info</div>
        <div className="panel-content">{renderEmpty()}</div>
      </div>
    );
  }

  const handleChange = (field, value) => {
    onUpdate(sprinkler.id, { [field]: value });
  };

  const renderCardContent = () => (
    <div className="info-card">
      {/* Back button and header */}
      {embedded && onBack && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <button
            onClick={onBack}
            title="Back to sprinkler list"
            style={{
              width: 32,
              height: 32,
              fontSize: 18,
              lineHeight: 1,
              border: 'none',
              borderRadius: 4,
              background: 'transparent',
              color: 'var(--accent)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => { e.target.style.background = 'var(--bg-panel-hover)'; }}
            onMouseLeave={(e) => { e.target.style.background = 'transparent'; }}
          >
            ←
          </button>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>
            Sprinkler #{sprinkler.id}
          </div>
        </div>
      )}

      {/* Position Info — lat/lng display (read-only) */}
      <div className="info-row">
        <label>Position</label>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            type="text"
            value={sprinkler.lat.toFixed(6)}
            readOnly
            style={{ width: '50%', background: 'var(--bg-primary)', color: 'var(--text-dim)' }}
          />
          <input
            type="text"
            value={sprinkler.lng.toFixed(6)}
            readOnly
            style={{ width: '50%', background: 'var(--bg-primary)', color: 'var(--text-dim)' }}
          />
        </div>
      </div>

      {/* Address */}
      <div className="info-row">
        <label>Address</label>
        <input
          type="text"
          value={sprinkler.address || ''}
          onChange={(e) => handleChange('address', e.target.value)}
          placeholder="e.g., 2071 Rio Nuevo Drive..."
          style={{ width: '100%' }}
        />
      </div>

      {/* Brand */}
      <div className="info-row">
        <label>Brand</label>
        <select value={sprinkler.brand} onChange={(e) => handleChange('brand', e.target.value)}>
          {BRANDS.map((b) => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>
      </div>

      {/* Type */}
      <div className="info-row">
        <label>Type</label>
        <select value={sprinkler.type} onChange={(e) => handleChange('type', e.target.value)}>
          {TYPES.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </div>

      {/* Distance */}
      <div className="info-row">
        <label>Distance (ft)</label>
        <select value={sprinkler.distance} onChange={(e) => handleChange('distance', parseInt(e.target.value, 10))}>
          {DISTANCES.map((d) => (
            <option key={d} value={d}>{d} ft</option>
          ))}
        </select>
      </div>

      {/* Pattern */}
      <div className="info-row">
        <label>Pattern</label>
        <select value={sprinkler.pattern} onChange={(e) => handleChange('pattern', e.target.value)}>
          {PATTERNS.map((p) => {
            let label;
            if (p === 'Full') label = 'Full Circle';
            else if (p === '1/2') label = 'Half Circle';
            else if (p === '1/4') label = 'Quarter Circle';
            else if (p === 'Center Strip') label = 'Center Strip';
            else label = p;
            return <option key={p} value={p}>{label}</option>;
          })}
        </select>
      </div>

      {/* Rotation Slider (only for partial patterns) */}
      {sprinkler.pattern !== 'Full' && (
        <div className="info-row">
          <label>Rotation</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="range"
              min="0"
              max="360"
              step="1"
              value={sprinkler.rotation}
              onChange={(e) => handleChange('rotation', parseInt(e.target.value, 10))}
              style={{ flex: 1 }}
            />
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 1,
            }}>
              <button
                onClick={() => handleChange('rotation', Math.min(360, (sprinkler.rotation || 0) + 1))}
                title="Increase rotation by 1°"
                style={{
                  width: 24,
                  height: 16,
                  fontSize: 10,
                  lineHeight: 1,
                  border: '1px solid var(--border-dim)',
                  borderRadius: '2px 2px 0 0',
                  background: 'var(--bg-panel)',
                  color: 'var(--accent)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 0,
                }}
              >▲</button>
              <button
                onClick={() => handleChange('rotation', Math.max(0, (sprinkler.rotation || 0) - 1))}
                title="Decrease rotation by 1°"
                style={{
                  width: 24,
                  height: 16,
                  fontSize: 10,
                  lineHeight: 1,
                  border: '1px solid var(--border-dim)',
                  borderRadius: '0 0 2px 2px',
                  borderTop: 'none',
                  background: 'var(--bg-panel)',
                  color: 'var(--accent)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 0,
                }}
              >▼</button>
            </div>
            <div className="rotation-value" style={{ minWidth: 32, textAlign: 'center' }}>
              {sprinkler.rotation}°
            </div>
          </div>
        </div>
      )}

      {/* Zone */}
      <div className="info-row">
        <label>Zone</label>
        <select value={sprinkler.zone} onChange={(e) => handleChange('zone', parseInt(e.target.value, 10))}>
          {ZONES.map((z) => (
            <option key={z} value={z}>Zone {z}</option>
          ))}
        </select>
      </div>

      {/* Color */}
      <div className="info-row">
        <label>Color</label>
        <div className="color-palette">
          {COLOR_PALETTE.map((c) => (
            <div
              key={c}
              className={`color-swatch${sprinkler.color === c ? ' selected' : ''}`}
              style={{ backgroundColor: c }}
              onClick={() => handleChange('color', c)}
              title={c}
            />
          ))}
        </div>
      </div>

      {/* Delete Button */}
      <button className="delete-btn" onClick={() => onDelete(sprinkler.id)}>
        Delete Sprinkler
      </button>
    </div>
  );

  if (embedded) {
    return <div style={{ padding: '12px' }}>{renderCardContent()}</div>;
  }

  return (
    <div className="panel">
      <div className="panel-header">Sprinkler #{sprinkler.id}</div>
      <div className="panel-content">{renderCardContent()}</div>
    </div>
  );
}