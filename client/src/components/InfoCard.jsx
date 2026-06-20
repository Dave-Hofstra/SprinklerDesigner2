import React from 'react';

const COLOR_PALETTE = [
  { hex: '#4fc3ff', name: 'Sky Blue' },
  { hex: '#48cae4', name: 'Light Blue' },
  { hex: '#90e0ef', name: 'Ice Blue' },
  { hex: '#4fc3ff80', name: 'Faded Blue' },
  { hex: '#f4a261', name: 'Orange' },
  { hex: '#e76f51', name: 'Coral' },
  { hex: '#e63946', name: 'Red' },
  { hex: '#d62828', name: 'Dark Red' },
  { hex: '#2dc653', name: 'Green' },
  { hex: '#52b788', name: 'Mint' },
  { hex: '#40916c', name: 'Forest' },
  { hex: '#1b4332', name: 'Dark Green' },
  { hex: '#ffd166', name: 'Yellow' },
  { hex: '#ffb703', name: 'Amber' },
  { hex: '#fb8500', name: 'Orange Dark' },
  { hex: '#9b5de5', name: 'Purple' },
];

const BRANDS = ['Toro', 'Rainbird'];
const TYPES = ['Spray Head', 'Gear-Driven Rotor'];
const DISTANCES = [5, 8, 10, 12, 15, 25];
const PATTERNS = ['1/4', '1/2', 'Full', 'Center Strip'];
const ZONES = [1, 2, 3, 4];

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
          padding: '10px 28px',
          border: '1px solid var(--accent)',
          borderRadius: 6,
          background: 'var(--accent)',
          color: '#fff',
          fontSize: 15,
          fontWeight: 600,
          cursor: 'pointer',
          minHeight: 44,
        }}
      >
        + Add Sprinkler
      </button>
    </div>
  );

  if (!sprinkler) {
    if (embedded) return <div style={{ padding: '12px' }}>{renderEmpty()}</div>;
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

  // Find the selected color's name for accessibility
  const selectedColor = COLOR_PALETTE.find(c => c.hex === sprinkler.color);

  const renderCardContent = () => (
    <div className="info-card">
      {embedded && onBack && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <button
            onClick={onBack}
            title="Back to sprinkler list"
            style={{
              width: 38,
              height: 38,
              fontSize: 20,
              lineHeight: 1,
              border: 'none',
              borderRadius: 6,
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

      <div className="info-row">
        <label>Brand</label>
        <select value={sprinkler.brand} onChange={(e) => handleChange('brand', e.target.value)}>
          {BRANDS.map((b) => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>
      </div>

      <div className="info-row">
        <label>Type</label>
        <select value={sprinkler.type} onChange={(e) => handleChange('type', e.target.value)}>
          {TYPES.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </div>

      <div className="info-row">
        <label>Distance (ft)</label>
        <select value={sprinkler.distance} onChange={(e) => handleChange('distance', parseInt(e.target.value, 10))}>
          {DISTANCES.map((d) => (
            <option key={d} value={d}>{d} ft</option>
          ))}
        </select>
      </div>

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
            <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <button
                onClick={() => handleChange('rotation', Math.min(360, (sprinkler.rotation || 0) + 1))}
                title="Increase rotation by 1°"
                style={{
                  width: 32,
                  height: 20,
                  fontSize: 12,
                  lineHeight: 1,
                  border: '1px solid var(--border-dim)',
                  borderRadius: '3px 3px 0 0',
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
                  width: 32,
                  height: 20,
                  fontSize: 12,
                  lineHeight: 1,
                  border: '1px solid var(--border-dim)',
                  borderRadius: '0 0 3px 3px',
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
            <div className="rotation-value" style={{ minWidth: 40, textAlign: 'center', fontSize: 13 }}>
              {sprinkler.rotation}°
            </div>
          </div>
        </div>
      )}

      <div className="info-row">
        <label>Zone</label>
        <select value={sprinkler.zone} onChange={(e) => handleChange('zone', parseInt(e.target.value, 10))}>
          {ZONES.map((z) => (
            <option key={z} value={z}>Zone {z}</option>
          ))}
        </select>
      </div>

      <div className="info-row">
        <label>Color</label>
        <div style={{ marginBottom: 4, fontSize: 11, color: 'var(--text-dim)' }}>
          {selectedColor ? selectedColor.name : sprinkler.color}
        </div>
        <div className="color-palette" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {COLOR_PALETTE.map(({ hex, name }) => (
            <div
              key={hex}
              className={`color-swatch${sprinkler.color === hex ? ' selected' : ''}`}
              style={{
                backgroundColor: hex,
                width: 32,
                height: 32,
                borderRadius: '50%',
                cursor: 'pointer',
                border: sprinkler.color === hex ? '3px solid #fff' : '2px solid transparent',
                boxShadow: sprinkler.color === hex ? '0 0 10px rgba(255,255,255,0.4)' : 'none',
                transition: 'all 0.12s ease',
              }}
              onClick={() => handleChange('color', hex)}
              title={name}
              role="button"
              aria-label={`Color: ${name}`}
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleChange('color', hex); }}
            />
          ))}
        </div>
      </div>

      <button
        className="delete-btn"
        onClick={() => {
          if (window.confirm('Are you sure you want to delete Sprinkler #' + sprinkler.id + '? This cannot be undone.')) {
            onDelete(sprinkler.id);
          }
        }}
        style={{
          width: '100%',
          padding: '10px 0',
          marginTop: 12,
          border: '1px solid var(--danger)',
          borderRadius: 6,
          background: 'transparent',
          color: 'var(--danger)',
          fontSize: 14,
          fontWeight: 600,
          cursor: 'pointer',
          transition: 'all 0.15s ease',
          minHeight: 44,
        }}
      >
        Delete Sprinkler
      </button>
    </div>
  );

  if (embedded) return <div style={{ padding: '12px' }}>{renderCardContent()}</div>;

  return (
    <div className="panel">
      <div className="panel-header">Sprinkler #{sprinkler.id}</div>
      <div className="panel-content">{renderCardContent()}</div>
    </div>
  );
}