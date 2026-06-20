import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import Gv from '../config/appConfig';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { useApiSync } from '../hooks/useApiSync';
import { getNextSchedule } from '../utils/scheduleUtils';
import MapView from './MapView_MapLibre';
import ZonePanel from './ZonePanel';
import InfoCard from './InfoCard';
import SidePanel from './SidePanel';
import SprinklerList from './SprinklerList';

/**
 * Default zone configurations.
 */
const DEFAULT_ZONES = {
  1: { days: [1, 3, 5], startTime: '06:00', duration: 30 },
  2: { days: [1, 3, 5], startTime: '06:30', duration: 30 },
  3: { days: [2, 4, 6], startTime: '06:00', duration: 30 },
  4: { days: [2, 4, 6], startTime: '06:30', duration: 30 },
};

function compress(obj) {
  try { return btoa(JSON.stringify(obj)); } catch { return ''; }
}
function decompress(str) {
  try { return JSON.parse(atob(str)); } catch { return null; }
}

function useUrlSync(sprinklers, zones, setSprinklers, setZones) {
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash || hash.length < 3) return;
    const raw = hash.slice(1);
    const data = decompress(raw);
    if (!data) return;
    if (data.s && data.s.length > 0) {
      const restored = {};
      data.s.forEach((sp) => { restored[sp.id] = sp; });
      setSprinklers(restored);
    }
    if (data.z) { setZones(data.z); }
    window.location.hash = '';
  }, []);
}

/** Image viewer modal with zoom/pan */
function ImageModal({ src, onClose }) {
  const overlayRef = useRef(null);
  const imgRef = useRef(null);
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const posStart = useRef({ x: 0, y: 0 });

  const handleWheel = useCallback((e) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.2 : 0.2;
    setScale((prev) => Math.max(0.25, Math.min(10, prev + delta)));
  }, []);

  const handleMouseDown = useCallback((e) => {
    if (e.target === imgRef.current) {
      setDragging(true);
      dragStart.current = { x: e.clientX, y: e.clientY };
      posStart.current = { ...position };
    }
  }, [position]);

  const handleMouseMove = useCallback((e) => {
    if (!dragging) return;
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;
    setPosition({ x: posStart.current.x + dx, y: posStart.current.y + dy });
  }, [dragging]);

  const handleMouseUp = useCallback(() => setDragging(false), []);

  useEffect(() => {
    if (dragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      return () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [dragging, handleMouseMove, handleMouseUp]);

  useEffect(() => {
    const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  // Touch support for mobile pinch-to-zoom and pan
  const [touchDist, setTouchDist] = useState(null);
  const [touchPos, setTouchPos] = useState(null);
  const touchRef = useRef(null);

  const handleTouchStart = useCallback((e) => {
    if (e.touches.length === 1) {
      touchRef.current = { x: e.touches[0].clientX - position.x, y: e.touches[0].clientY - position.y };
    } else if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      touchRef.current = { dist: Math.sqrt(dx * dx + dy * dy), scale };
    }
  }, [position, scale]);

  const handleTouchMove = useCallback((e) => {
    e.preventDefault();
    if (e.touches.length === 1 && touchRef.current && !touchRef.current.dist) {
      const newX = e.touches[0].clientX - touchRef.current.x;
      const newY = e.touches[0].clientY - touchRef.current.y;
      setPosition({ x: newX, y: newY });
    } else if (e.touches.length === 2 && touchRef.current && touchRef.current.dist) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const newDist = Math.sqrt(dx * dx + dy * dy);
      const ratio = newDist / touchRef.current.dist;
      setScale(Math.max(0.25, Math.min(10, touchRef.current.scale * ratio)));
    }
  }, []);

  const handleTouchEnd = useCallback(() => { touchRef.current = null; }, []);

  return (
    <div
      ref={overlayRef}
      onClick={(e) => { if (e.target === overlayRef.current) onClose(); }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        zIndex: 10000,
        background: 'rgba(0,0,0,0.85)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        cursor: dragging ? 'grabbing' : 'grab',
        touchAction: 'none',
      }}
    >
      <div style={{ position: 'relative', maxWidth: '95vw', maxHeight: '95vh', overflow: 'hidden' }}>
        <img
          ref={imgRef}
          src={src}
          alt="Sprinkler Schedule"
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          draggable={false}
          style={{
            transform: `translate(${position.x}px, ${position.y}px) scale(${scale})`,
            transformOrigin: 'center center',
            transition: dragging ? 'none' : 'transform 0.1s ease',
            maxWidth: '95vw', maxHeight: '95vh',
            objectFit: 'contain',
            cursor: dragging ? 'grabbing' : 'grab',
            userSelect: 'none',
          }}
        />
        <button
          onClick={() => { setScale(1); setPosition({ x: 0, y: 0 }); }}
          style={{
            position: 'absolute', bottom: 16, left: 16,
            padding: '8px 16px', fontSize: 13,
            background: 'var(--bg-panel)', color: 'var(--text)',
            border: '1px solid var(--border-dim)', borderRadius: 6,
            cursor: 'pointer', zIndex: 10001,
            minHeight: 44, minWidth: 60,
          }}
        >
          Reset
        </button>
        <button
          onClick={onClose}
          style={{
            position: 'absolute', top: 8, right: 8,
            width: 44, height: 44, fontSize: 22,
            background: 'var(--bg-panel)', color: 'var(--text)',
            border: '1px solid var(--border-dim)', borderRadius: 6,
            cursor: 'pointer', zIndex: 10001,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          ✕
        </button>
      </div>
    </div>
  );
}

/** Export sprinkler data as a downloadable JSON file */
function downloadJSON(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Trigger a file picker and read its contents as JSON */
function loadJSONFromFile() {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) { reject(new Error('No file selected')); return; }
      const reader = new FileReader();
      reader.onload = (ev) => {
        try { resolve(JSON.parse(ev.target.result)); }
        catch { reject(new Error('Invalid JSON file')); }
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsText(file);
    };
    input.click();
  });
}

export default function App() {
  const [sprinklers, setSprinklers] = useLocalStorage('sd2-sprinklers', {});
  const [zones, setZones] = useLocalStorage('sd2-zones', DEFAULT_ZONES);
  const [activeZone, setActiveZone] = useState(0);
  const [selectedId, setSelectedId] = useLocalStorage('sd2-selected', null);
  const [defaultAddress, setDefaultAddress] = useLocalStorage('sd2-address', Gv.defaultAddress);
  const [zoneControls, setZoneControls] = useLocalStorage('sd2-zone-controls', {});
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [mobileZoom, setMobileZoom] = useState(Gv.defaultZoom);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moveActiveId, setMoveActiveId] = useState(null);

  // Ref to track map instance for center-based add
  const mapRef = useRef(null);

  // Cloud sync hook
  const handleRemoteUpdate = useCallback((newSprinklers, newZones, newZoneControls) => {
    setSprinklers(newSprinklers);
    setZones(newZones);
    if (newZoneControls) { setZoneControls(newZoneControls); }
  }, [setSprinklers, setZones, setZoneControls]);

  const sync = useApiSync(sprinklers, zones, zoneControls, handleRemoteUpdate);

  // Panel state
  const [panelOpen, setPanelOpen] = useState(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) return false;
    return true;
  });
  const [activeTab, setActiveTab] = useState('zones');
  const [centerOnId, setCenterOnId] = useState(null);
  const prevWidthRef = useRef(typeof window !== 'undefined' ? window.innerWidth : 1200);

  useEffect(() => {
    const handleResize = () => {
      const w = window.innerWidth;
      const prev = prevWidthRef.current;
      prevWidthRef.current = w;
      if (w < 768 && prev >= 768) setPanelOpen(false);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useUrlSync(sprinklers, zones, setSprinklers, setZones);

  useEffect(() => {
    if (selectedId) setActiveTab('sprinkler');
  }, [selectedId]);

  // On mobile: close sidebar when tapping the map (selectedId becomes null)
  useEffect(() => {
    if (!selectedId && typeof window !== 'undefined' && window.innerWidth < 768) {
      setPanelOpen(false);
    }
  }, [selectedId]);

  const handleTogglePanel = useCallback(() => setPanelOpen((prev) => !prev), []);
  const handleSetActiveTab = useCallback((tab) => {
    setActiveTab(tab);
  }, []);

  // ---- Sprinkler Handlers ----

  const handleMapReady = useCallback((map) => {
    mapRef.current = map;
    // Close gear menu and sidebar when tapping the map
    map.on('click', () => {
      setMobileMenuOpen(false);
      // Close sidebar on mobile
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setPanelOpen(false);
      }
    });
  }, []);

  const handleZoomChange = useCallback((z) => {
    setMobileZoom(z);
  }, []);

  const handleResetViewMobile = useCallback(() => {
    if (mapRef.current) {
      mapRef.current.setView([Gv.defaultCenter.lat, Gv.defaultCenter.lng], Gv.defaultZoom, { animate: true });
    }
    setMobileMenuOpen(false);
  }, []);

  const handleAddSprinkler = useCallback((sprinkler) => {
    setSprinklers((prev) => ({ ...prev, [sprinkler.id]: sprinkler }));
    setSelectedId(sprinkler.id);
  }, [setSprinklers, setSelectedId]);

  const handleSelectSprinkler = useCallback((id) => {
    setSelectedId((prev) => (prev === id ? null : id));
  }, [setSelectedId]);

  const handleUpdateSprinkler = useCallback((id, updates) => {
    setSprinklers((prev) => {
      if (!prev[id]) return prev;
      return { ...prev, [id]: { ...prev[id], ...updates } };
    });
  }, [setSprinklers]);

  const handleMoveSprinkler = useCallback((id, lat, lng) => {
    setSprinklers((prev) => {
      if (!prev[id]) return prev;
      return { ...prev, [id]: { ...prev[id], lat, lng } };
    });
  }, [setSprinklers]);

  const handleAddRequested = useCallback(() => {
    const maxId = Object.keys(sprinklers).reduce((max, id) => Math.max(max, parseInt(id, 10) || 0), 0);
    // Place at map center if available, otherwise default center
    let lat = Gv.defaultCenter.lat;
    let lng = Gv.defaultCenter.lng;
    if (mapRef.current) {
      const center = mapRef.current.getCenter();
      lat = center.lat;
      lng = center.lng;
    }
    const newSprinkler = {
      id: maxId + 1,
      lat,
      lng,
      brand: 'Toro',
      type: 'Spray Head',
      distance: 12,
      pattern: 'Full',
      rotation: 0,
      zone: activeZone || 1,
      color: '#4fc3ff',
      address: defaultAddress,
    };
    setSprinklers((prev) => ({ ...prev, [newSprinkler.id]: newSprinkler }));
    setSelectedId(newSprinkler.id);
  }, [sprinklers, activeZone, defaultAddress, setSprinklers, setSelectedId]);

  const handleDeleteSprinkler = useCallback((id) => {
    if (!window.confirm('Are you sure you want to delete Sprinkler #' + id + '? This cannot be undone.')) return;
    setSprinklers((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setSelectedId((prev) => (prev === id ? null : prev));
  }, [setSprinklers, setSelectedId]);

  // ---- Export/Import ----
  const handleExport = useCallback(() => {
    const sprinklerArray = Object.values(sprinklers);
    if (sprinklerArray.length === 0) {
      alert('No sprinklers to export. Add some sprinklers first.');
      return;
    }
    const exportData = {
      version: '2.0',
      exportedAt: new Date().toISOString(),
      sprinklers: sprinklerArray,
      zones,
      zoneControls,
    };
    downloadJSON(exportData, `sprinklers-backup-${new Date().toISOString().slice(0, 10)}.json`);
  }, [sprinklers, zones, zoneControls]);

  const handleImport = useCallback(async () => {
    try {
      const data = await loadJSONFromFile();
      if (!data || (!data.sprinklers && !data.s)) {
        alert('Invalid backup file. Expected sprinkler data.');
        return;
      }
      const importedSprinklers = data.sprinklers || data.s || [];
      if (importedSprinklers.length === 0) {
        alert('No sprinklers found in the backup file.');
        return;
      }
      const restored = {};
      importedSprinklers.forEach((sp) => { restored[sp.id] = sp; });
      setSprinklers(restored);
      if (data.zones || data.z) setZones(data.zones || data.z || {});
      if (data.zoneControls || data.zc) setZoneControls(data.zoneControls || data.zc || {});
      alert(`Successfully imported ${importedSprinklers.length} sprinkler(s) from backup.`);
    } catch (e) {
      alert('Error importing file: ' + e.message);
    }
  }, [setSprinklers, setZones, setZoneControls]);

  // ---- Select from list ----
  const [centerKey, setCenterKey] = useState(0);
  const handleSelectFromList = useCallback((id) => {
    setSelectedId(id);
    setCenterOnId(id);
    setCenterKey((k) => k + 1);
  }, [setSelectedId]);

  // ---- Zone Handlers ----
  const handleSetActiveZone = useCallback((zone) => {
    setActiveZone(zone);
    setSelectedId(null);
  }, [setActiveZone, setSelectedId]);

  const handleUpdateZone = useCallback((zone, updates) => {
    setZones((prev) => ({ ...prev, [zone]: { ...(prev[zone] || {}), ...updates } }));
  }, [setZones]);

  // ---- Zone Controls ----
  const handleAddZoneControl = useCallback((zone) => {
    setZoneControls((prev) => {
      const updated = { ...prev };
      delete updated[zone];
      let lat = Gv.defaultCenter.lat;
      let lng = Gv.defaultCenter.lng;
      if (mapRef.current) {
        const center = mapRef.current.getCenter();
        lat = center.lat;
        lng = center.lng;
      }
      updated[zone] = { zone, lat, lng };
      return updated;
    });
  }, []);

  const handleMoveZoneControl = useCallback((zone, lat, lng) => {
    setZoneControls((prev) => {
      if (!prev[zone]) return prev;
      return { ...prev, [zone]: { ...prev[zone], lat, lng } };
    });
  }, []);

  const handleRemoveZoneControl = useCallback((zone) => {
    setZoneControls((prev) => {
      const updated = { ...prev };
      delete updated[zone];
      return updated;
    });
  }, []);

  // ---- Derived ----
  const selectedSprinkler = selectedId ? sprinklers[selectedId] || null : null;
  const sprinklerArray = Object.values(sprinklers);

  const zoneContent = (
    <ZonePanel
      activeZone={activeZone}
      zones={zones}
      onSetActiveZone={handleSetActiveZone}
      onUpdateZone={handleUpdateZone}
      zoneControls={zoneControls}
      onAddZoneControl={handleAddZoneControl}
      onRemoveZoneControl={handleRemoveZoneControl}
      embedded
    />
  );

  const handleBackFromInfoCard = useCallback(() => {
    setSelectedId(null);
    setActiveTab('sprinkler');
  }, [setSelectedId]);

  const sprinklerContent = selectedSprinkler ? (
    <InfoCard
      sprinkler={selectedSprinkler}
      onUpdate={handleUpdateSprinkler}
      onDelete={handleDeleteSprinkler}
      onRequestAdd={handleAddRequested}
      onBack={handleBackFromInfoCard}
      embedded
    />
  ) : (
    <SprinklerList
      sprinklers={sprinklerArray}
      zones={zones}
      onSelect={handleSelectFromList}
      onRequestAdd={handleAddRequested}
    />
  );

  return (
    <div className="app-layout">
      <MapView
        sprinklers={sprinklers}
        activeZone={activeZone}
        selectedId={selectedId}
        onAddSprinkler={handleAddSprinkler}
        onSelectSprinkler={handleSelectSprinkler}
        onMoveSprinkler={handleMoveSprinkler}
        onCenterOnSprinkler={centerOnId}
        centerKey={centerKey}
        zoneControls={zoneControls}
        onMoveZoneControl={handleMoveZoneControl}
        onScheduleClick={() => setScheduleOpen(true)}
        isMobile={typeof window !== 'undefined' ? window.innerWidth < 768 : false}
        onMapReady={handleMapReady}
        onZoomChange={handleZoomChange}
        moveActiveId={moveActiveId}
        onMoveComplete={() => setMoveActiveId(null)}
        onLongPress={(id) => setMoveActiveId(id)}
        onToggleMoveMode={() => setMoveActiveId(moveActiveId === null ? -1 : null)}
      />

      {/* Side panel toggle */}
      <button
        className="panel-toggle-btn"
        onClick={handleTogglePanel}
        title="Open sidebar"
        style={{
          position: 'absolute',
          top: 52,
          right: 12,
          zIndex: 9999,
          width: 44,
          height: 44,
          fontSize: 24,
          border: '2px solid var(--accent)',
          borderRadius: 8,
          background: 'var(--bg-panel)',
          color: 'var(--accent)',
          cursor: 'pointer',
          display: panelOpen ? 'none' : 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 2px 12px rgba(0,0,0,0.5)',
          pointerEvents: 'auto',
          transition: 'right 0.25s ease',
        }}
      >
        ☰
      </button>

      {/* Mobile zone toolbar — gear menu + zoom + zone filters, flush left */}
      <div
        className="mobile-zone-toolbar"
        style={{
          position: 'absolute',
          top: 52,
          left: 4,
          zIndex: 9998,
          display: 'flex',
          gap: 1,
          background: 'var(--bg-panel)',
          border: '1px solid var(--border-dim)',
          borderRadius: 6,
          padding: 2,
          boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
          pointerEvents: 'auto',
        }}
      >
        {/* Gear button */}
        <button
          onClick={() => setMobileMenuOpen((p) => !p)}
          title="Map tools"
          style={{
            padding: '6px 8px',
            fontSize: 18,
            lineHeight: 1,
            border: 'none',
            borderRadius: 4,
            background: mobileMenuOpen ? 'rgba(240,160,48,0.3)' : 'transparent',
            color: mobileMenuOpen ? '#f0a030' : 'var(--text)',
            cursor: 'pointer',
            transition: 'all 0.1s ease',
            minHeight: 36,
          }}
        >
          {mobileMenuOpen ? '✕' : '⚙'}
        </button>
        {/* Move mode toggle */}
        <button
          onClick={() => setMoveActiveId(moveActiveId === null ? -1 : null)}
          title={moveActiveId === null ? 'Enable move mode' : 'Disable move mode'}
          style={{
            padding: '4px 10px',
            fontSize: 26,
            fontWeight: 700,
            lineHeight: 1,
            border: 'none',
            borderRadius: 4,
            background: moveActiveId !== null ? 'rgba(240,160,48,0.3)' : 'transparent',
            color: moveActiveId !== null ? '#f0a030' : 'var(--text)',
            cursor: 'pointer',
            transition: 'all 0.1s ease',
            minHeight: 36,
          }}
        >
          {React.createElement("svg",{viewBox:"0 0 572.156 572.156",width:20,height:20,fill:"currentColor",style:{display:"block"}},React.createElement("path",{d:"M495.405,241.769 418.657,197.457 418.657,258.115 314.042,258.115 314.042,153.498 374.699,153.498 330.389,76.751 286.078,0 241.769,76.751 197.457,153.498 258.115,153.498 258.115,258.115 153.498,258.115 153.498,197.457 76.751,241.767 0,286.078 76.751,330.387 153.498,374.699 153.498,314.042 258.115,314.042 258.115,418.657 197.457,418.657 241.767,495.405 286.078,572.156 330.387,495.405 374.699,418.657 314.042,418.657 314.042,314.042 418.657,314.042 418.657,374.699 495.405,330.389 572.156,286.078Z"}))}
        </button>
        {/* Gear popup */}
        {mobileMenuOpen && (
          <div
            style={{
              position: 'absolute',
              top: 42,
              left: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 4,
              background: 'var(--bg-panel)',
              border: '1px solid var(--border-dim)',
              borderRadius: 6,
              padding: 6,
              boxShadow: '0 2px 12px rgba(0,0,0,0.4)',
              zIndex: 9999,
            }}
          >
            <button
              className="map-btn"
              onClick={() => { window.location.href = 'https://dhofstra.com/LandingPage/'; }}
              title="Go to Home"
            >{React.createElement("svg",{viewBox:"0 0 24 24",width:20,height:20,fill:"currentColor",style:{display:"block"}},React.createElement("path",{d:"M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"}))}</button>
            <div style={{ width: '100%', height: 1, background: 'var(--border-dim)' }} />
            <button
              className="map-btn"
              onClick={() => { if (mapRef.current) { mapRef.current.setView([Gv.defaultCenter.lat, Gv.defaultCenter.lng], Gv.defaultZoom, { animate: true }); } setMobileMenuOpen(false); }}
              title="Reset view"
            >{React.createElement("svg",{viewBox:"0 0 24 24",width:20,height:20,fill:"currentColor",style:{display:"block"}},React.createElement("path",{d:"M17.65 6.35A7.958 7.958 0 0012 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0112 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"}))}</button>
            <div style={{ width: '100%', height: 1, background: 'var(--border-dim)' }} />
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', padding: '6px 0' }}>
              <span style={{ fontSize: 9, color: 'var(--text-dim)', lineHeight: 1.2 }}>Zoom</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-dim)', lineHeight: 1.3 }}>{mobileZoom.toFixed(1)}×</span>
            </div>
            <div style={{ width: '100%', height: 1, background: 'var(--border-dim)' }} />
            <label style={{ fontSize: 9, color: 'var(--text-dim)', textAlign: 'center', width: '100%' }}>Rotate</label>
            <input
              type="number"
              defaultValue={Gv.defaultBearing}
              onChange={(e) => {
                const v = parseFloat(e.target.value) || 0;
                if (mapRef.current) mapRef.current.setBearing(v);
              }}
              style={{
                width: 56,
                padding: '2px 4px',
                fontSize: 12,
                textAlign: 'center',
                border: '1px solid var(--border-dim)',
                borderRadius: 4,
                background: 'var(--bg-primary)',
                color: 'var(--text)',
                outline: 'none',
              }}
              title="Map rotation in degrees"
            />
          </div>
        )}
        {/* Separator */}
        <div style={{ width: 1, background: 'var(--border-dim)', margin: '2px 0' }} />
        {/* Schedule button */}
        <button
          onClick={() => setScheduleOpen(true)}
          title="Sprinkler Schedule"
          style={{
            padding: '6px 8px',
            fontSize: 14,
            border: 'none',
            borderRadius: 4,
            background: 'transparent',
            color: 'var(--accent)',
            cursor: 'pointer',
            transition: 'all 0.1s ease',
            minHeight: 36,
          }}
        >
          🗓
        </button>
        <div style={{ width: 1, background: 'var(--border-dim)', margin: '2px 0' }} />
        {[[0, 'All'], [1, 'Z1'], [2, 'Z2'], [3, 'Z3'], [4, 'Z4']].map(([z, label]) => (
          <button
            key={z}
            onClick={() => handleSetActiveZone(z)}
            style={{
              padding: '6px 8px',
              fontSize: 11,
              fontWeight: 600,
              textTransform: 'uppercase',
              border: 'none',
              borderRadius: 4,
              background: activeZone === z ? 'var(--accent)' : 'transparent',
              color: activeZone === z ? '#fff' : 'var(--text-dim)',
              cursor: 'pointer',
              transition: 'all 0.1s ease',
              minHeight: 36,
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Zone schedule overlay */}
      {activeZone > 0 && zones[activeZone] && (
        <div
          className="zone-schedule-overlay"
          style={{
            position: 'absolute',
            bottom: 16,
            left: 0,
            right: 0,
            zIndex: 9998,
            pointerEvents: 'none',
            textAlign: 'center',
          }}
        >
          <div
            onClick={() => { setActiveTab('zones'); setPanelOpen(true); }}
            style={{
              display: 'inline-block',
              background: 'var(--bg-panel)',
              border: '1px solid var(--border-dim)',
              borderRadius: 8,
              padding: '8px 16px',
              boxShadow: '0 2px 12px rgba(0,0,0,0.5)',
              pointerEvents: 'auto',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-panel-hover)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--bg-panel)'; }}
          >
            <span style={{ fontWeight: 700, color: 'var(--accent)', fontSize: 13 }}>
              Zone {activeZone}
            </span>
            <span style={{ color: 'var(--text-dim)', fontSize: 13, marginLeft: 8 }}>
              {(() => {
                const zd = zones[activeZone];
                if (!zd) return '';
                const dayLabels = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
                const daysStr = (zd.days || []).map(d => dayLabels[d]).join(',');
                const timeStr = zd.startTime || '';
                const durationStr = zd.duration ? `${zd.duration}min` : '';
                return [daysStr, timeStr, durationStr].filter(Boolean).join(', ');
              })()}
            </span>
          </div>
        </div>
      )}

      {/* Sync status */}
      <div
        style={{
          position: 'absolute',
          top: 52,
          right: panelOpen ? 310 : 60,
          zIndex: 9999,
          fontSize: 10,
          color: sync.syncStatus === 'saved' ? '#52b788' :
                 sync.syncStatus === 'saving' ? 'var(--accent)' :
                 sync.syncStatus === 'error' ? '#e63946' : 'var(--text-muted)',
          pointerEvents: 'none',
          textShadow: '0 1px 3px rgba(0,0,0,0.8)',
          padding: '2px 6px',
          borderRadius: 4,
          background: 'rgba(0,0,0,0.4)',
        }}
      >
        {sync.syncStatus === 'saved' ? '☁ Synced' :
         sync.syncStatus === 'saving' ? '☁ Saving...' :
         sync.syncStatus === 'error' ? '☁ Sync error' :
         '☁ Offline'}
      </div>

      {/* Move mode floating banner */}
      {moveActiveId !== null && (
        <div
          style={{
            position: 'absolute',
            bottom: 80,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 10001,
            background: 'linear-gradient(90deg, #d4880f, #f0a030)',
            color: '#1a1a2e',
            borderRadius: 8,
            padding: '10px 16px',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
            pointerEvents: 'auto',
            fontSize: 14,
            fontWeight: 600,
          }}
        >
          <span>↕ Move Mode — drag sprinkler to reposition</span>
          <button
            onClick={() => setMoveActiveId(null)}
            style={{
              padding: '6px 14px',
              border: '2px solid #1a1a2e',
              borderRadius: 6,
              background: '#1a1a2e',
              color: '#f0a030',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            Done ✕
          </button>
        </div>
      )}

      {/* Sync status indicator */}
      <SidePanel
        isOpen={panelOpen}
        onToggle={handleTogglePanel}
        activeTab={activeTab}
        onSetActiveTab={handleSetActiveTab}
        zoneContent={zoneContent}
        sprinklerContent={sprinklerContent}
        hasSelection={!!selectedSprinkler}
        nextSchedule={getNextSchedule(zones)}
      />

      {scheduleOpen && (
        <ImageModal src="/SprinklerDesigner/images/sprinkler-schedule.jpg" onClose={() => setScheduleOpen(false)} />
      )}
    </div>
  );
}