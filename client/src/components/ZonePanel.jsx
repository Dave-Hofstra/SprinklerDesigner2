import React from 'react';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * ZonePanel - Zone schedule management.
 * Shows each zone with day toggles, time, and duration.
 */
export default function ZonePanel({
  activeZone,
  zones,
  onSetActiveZone,
  onUpdateZone,
  onShare,
  sync,
  onLoadDesign,
  onNewDesign,
  zoneControls,
  onAddZoneControl,
  onRemoveZoneControl,
  embedded,
}) {
  const headerRow = (
    <div
      style={{
        display: 'flex',
        borderBottom: '1px solid var(--border-dim)',
        background: 'var(--bg-primary)',
        flexShrink: 0,
      }}
    >
      {[['All', 0], ['Z1', 1], ['Z2', 2], ['Z3', 3], ['Z4', 4]].map(([label, z]) => (
        <button
          key={z}
          onClick={() => onSetActiveZone(z)}
          style={{
            flex: 1,
            padding: '8px 2px',
            fontSize: 11,
            fontWeight: 600,
            textTransform: 'uppercase',
            letterSpacing: 0.3,
            border: 'none',
            background: 'transparent',
            color: activeZone === z ? 'var(--accent)' : 'var(--text-dim)',
            cursor: 'pointer',
            borderBottom: activeZone === z ? '2px solid var(--accent)' : '2px solid transparent',
            transition: 'all 0.15s ease',
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );

  const zone = activeZone === 0
    ? null
    : (zones[activeZone] || { days: [], startTime: '06:00', duration: 30 });

  const toggleDay = (dayIndex) => {
    if (activeZone === 0) return; // "All" mode — no schedule to edit
    const days = zone.days ? [...zone.days] : [];
    const idx = days.indexOf(dayIndex);
    if (idx >= 0) {
      days.splice(idx, 1);
    } else {
      days.push(dayIndex);
      days.sort();
    }
    onUpdateZone(activeZone, { days });
  };

  const renderContent = () => (
    <div style={{ padding: '12px' }}>
      {zone ? (
        <>
      {/* Schedule */}
      <div className="info-row">
        <label>Days</label>
        <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
          {DAY_LABELS.map((label, i) => {
            const isOn = zone.days && zone.days.includes(i);
            return (
              <button
                key={i}
                onClick={() => toggleDay(i)}
                style={{
                  width: 34,
                  height: 30,
                  fontSize: 10,
                  fontWeight: isOn ? 700 : 400,
                  border: `1px solid ${isOn ? 'var(--accent)' : 'var(--border-dim)'}`,
                  borderRadius: 4,
                  background: isOn ? 'var(--accent)' : 'transparent',
                  color: isOn ? '#fff' : 'var(--text-dim)',
                  cursor: 'pointer',
                  transition: 'all 0.1s ease',
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="info-row">
        <label>Start Time</label>
        <input
          type="time"
          value={zone.startTime || '06:00'}
          onChange={(e) => onUpdateZone(activeZone, { startTime: e.target.value })}
        />
      </div>

      <div className="info-row">
        <label>Duration</label>
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <input
            type="number"
            value={zone.duration || 30}
            onChange={(e) => onUpdateZone(activeZone, { duration: parseInt(e.target.value, 10) || 0 })}
            min="1"
            max="120"
            style={{ width: '60px' }}
          />
          <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>min</span>
        </div>
      </div>
      </>
      ) : (
        <div style={{ padding: '12px 0', fontSize: 12, color: 'var(--text-dim)', textAlign: 'center' }}>
          Showing all zones. Select Z1–Z4 to edit schedules.
        </div>
      )}

      {/* Share button */}
      {onShare && (
        <button
          id="share-btn"
          className="share-btn"
          onClick={onShare}
          style={{
            marginTop: 16,
            width: '100%',
            padding: '8px 0',
            border: '1px solid var(--accent)',
            borderRadius: 4,
            background: 'transparent',
            color: 'var(--accent)',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
          onMouseEnter={(e) => { e.target.style.background = 'var(--accent)'; e.target.style.color = '#fff'; }}
          onMouseLeave={(e) => { e.target.style.background = 'transparent'; e.target.style.color = 'var(--accent)'; }}
        >
          Share Design URL
        </button>
      )}

      {/* Zone Control Buttons — between Share and Cloud Sync */}
      <div style={{ marginTop: 12, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {[1, 2, 3, 4].map((z) => {
          const hasControl = zoneControls && zoneControls[z];
          return (
            <button
              key={z}
              onClick={() => {
                if (hasControl) {
                  onRemoveZoneControl && onRemoveZoneControl(z);
                } else {
                  onAddZoneControl && onAddZoneControl(z);
                }
              }}
              style={{
                flex: 1,
                minWidth: 60,
                padding: '6px 4px',
                fontSize: 10,
                fontWeight: 600,
                border: `1px solid ${hasControl ? '#e63946' : 'var(--accent)'}`,
                borderRadius: 4,
                background: hasControl ? 'rgba(230,57,70,0.15)' : 'transparent',
                color: hasControl ? '#e63946' : 'var(--accent)',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.target.style.background = hasControl ? 'rgba(230,57,70,0.3)' : 'var(--accent)';
                e.target.style.color = '#fff';
              }}
              onMouseLeave={(e) => {
                e.target.style.background = hasControl ? 'rgba(230,57,70,0.15)' : 'transparent';
                e.target.style.color = hasControl ? '#e63946' : 'var(--accent)';
              }}
            >
              {hasControl ? `✕ Remove Z${z}` : `+ Add Z${z} Control`}
            </button>
          );
        })}
      </div>

      {/* Cloud Sync Section */}
      <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--border-dim)' }}>
        <label style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, color: 'var(--text-dim)', marginBottom: 8, display: 'block' }}>
          Cloud Sync ☁
        </label>

        {sync && sync.savedDesigns && sync.savedDesigns.length > 0 && (
          <div style={{ marginBottom: 8 }}>
            {sync.savedDesigns.map((d) => (
              <div
                key={d.id}
                onClick={() => onLoadDesign && onLoadDesign(d.id)}
                style={{
                  padding: '6px 8px',
                  marginBottom: 4,
                  borderRadius: 4,
                  background: 'var(--bg-panel-hover)',
                  cursor: 'pointer',
                  fontSize: 11,
                  color: 'var(--text)',
                  border: d.id === sync.designId ? '1px solid var(--accent)' : '1px solid var(--border-dim)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  transition: 'all 0.1s ease',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--accent-dim)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--bg-panel-hover)'; }}
              >
                <span>{d.id.replace('design_', '').slice(0, 12)}...</span>
                <span style={{ fontSize: 9, color: 'var(--text-muted)' }}>
                  {new Date(d.updated_at).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        )}

        {onNewDesign && (
          <button
            onClick={onNewDesign}
            style={{
              width: '100%',
              padding: '6px 0',
              border: '1px dashed var(--border-dim)',
              borderRadius: 4,
              background: 'transparent',
              color: 'var(--text-dim)',
              fontSize: 11,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => { e.target.style.borderColor = 'var(--accent)'; e.target.style.color = 'var(--accent)'; }}
            onMouseLeave={(e) => { e.target.style.borderColor = 'var(--border-dim)'; e.target.style.color = 'var(--text-dim)'; }}
          >
            + New Design
          </button>
        )}
      </div>
    </div>
  );

  if (embedded) {
    return (
      <div>
        {headerRow}
        {renderContent()}
      </div>
    );
  }

  return (
    <div className="panel">
      <div className="panel-header">Zone Scheduler</div>
      {headerRow}
      <div className="panel-content">{renderContent()}</div>
    </div>
  );
}