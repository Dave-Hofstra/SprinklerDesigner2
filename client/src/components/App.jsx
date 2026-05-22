import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Gv, { version } from '../config/appConfig';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { useApiSync } from '../hooks/useApiSync';
import { getNextSchedule } from '../utils/scheduleUtils';
import MapView from './MapView';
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

/**
 * Compress an object into a compact URL-safe string.
 */
function compress(obj) {
  try {
    return btoa(JSON.stringify(obj));
  } catch {
    return '';
  }
}

function decompress(str) {
  try {
    return JSON.parse(atob(str));
  } catch {
    return null;
  }
}

/**
 * Serialize sprinklers + zones to the URL hash for cross-device sharing.
 */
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
    if (data.z) {
      setZones(data.z);
    }
    window.location.hash = '';
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * App - Root component.
 *
 * Architecture:
 * - Map (Leaflet satellite) fills the entire viewport
 * - Side panel slides from the right with Zones/Sprinkler tabs
 * - Sprinkler tab shows editable InfoCard when a sprinkler is selected,
 *   or a scrollable list of all sprinklers when nothing is selected.
 * - Cloud sync saves designs to the server for cross-device access
 */
export default function App() {
  const [sprinklers, setSprinklers] = useLocalStorage('sd2-sprinklers', {});
  const [zones, setZones] = useLocalStorage('sd2-zones', DEFAULT_ZONES);
  const [activeZone, setActiveZone] = useLocalStorage('sd2-active-zone', 0);
  const [selectedId, setSelectedId] = useLocalStorage('sd2-selected', null);
  const [defaultAddress, setDefaultAddress] = useLocalStorage('sd2-address', Gv.defaultAddress);
  const [zoneControls, setZoneControls] = useLocalStorage('sd2-zone-controls', {});

  // Cloud sync hook — receives remote updates for live cross-device sync
  const handleRemoteUpdate = useCallback((newSprinklers, newZones) => {
    setSprinklers(newSprinklers);
    setZones(newZones);
  }, [setSprinklers, setZones]);

  const sync = useApiSync(sprinklers, zones, activeZone, defaultAddress, handleRemoteUpdate);

  // Panel state
  const [panelOpen, setPanelOpen] = useState(true);
  const [activeTab, setActiveTab] = useState('zones');
  const [centerOnId, setCenterOnId] = useState(null);

  // Restore from URL hash
  useUrlSync(sprinklers, zones, setSprinklers, setZones);

  // Auto-switch to Sprinkler tab when selecting a sprinkler
  useEffect(() => {
    if (selectedId) {
      setActiveTab('sprinkler');
    }
  }, [selectedId]);

  const handleTogglePanel = useCallback(() => {
    setPanelOpen((prev) => !prev);
  }, []);

  const handleSetActiveTab = useCallback((tab) => {
    setActiveTab(tab);
  }, []);

  /** Share current design via URL */
  const handleShare = useCallback(() => {
    const sprinklerArray = Object.values(sprinklers);
    if (sprinklerArray.length === 0) return;
    // Strip unnecessary fields for URL sharing
    const shareData = {
      s: sprinklerArray.map(({ id, lat, lng, brand, type, distance, pattern, rotation, zone, color }) => ({
        id, lat, lng, brand, type, distance, pattern, rotation, zone, color,
      })),
      z: zones,
    };
    const encoded = compress(shareData);
    if (!encoded) return;
    const url = `${window.location.origin}${window.location.pathname}#${encoded}`;
    navigator.clipboard.writeText(url).then(() => {
      const btn = document.getElementById('share-btn');
      if (btn) {
        const orig = btn.textContent;
        btn.textContent = '✓ Copied!';
        setTimeout(() => { btn.textContent = orig; }, 2000);
      }
    }).catch(() => {
      window.location.hash = encoded;
    });
  }, [sprinklers, zones]);

  // ---- Sprinkler Handlers ----

  const handleAddSprinkler = useCallback((sprinkler) => {
    setSprinklers((prev) => ({
      ...prev,
      [sprinkler.id]: sprinkler,
    }));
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
    const newSprinkler = {
      id: maxId + 1,
      lat: Gv.defaultCenter.lat,
      lng: Gv.defaultCenter.lng,
      brand: 'Toro',
      type: 'Spray Head',
      distance: 12,
      pattern: 'Full',
      rotation: 0,
      zone: activeZone || 1,  // 0 = "All" → default to zone 1
      color: '#00b4d8',
      address: defaultAddress,
    };
    setSprinklers((prev) => ({
      ...prev,
      [newSprinkler.id]: newSprinkler,
    }));
    setSelectedId(newSprinkler.id);
  }, [sprinklers, activeZone, setSprinklers, setSelectedId]);

  const handleDeleteSprinkler = useCallback((id) => {
    setSprinklers((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setSelectedId((prev) => (prev === id ? null : prev));
  }, [setSprinklers, setSelectedId]);

  // ---- Select from list in sidebar (also centers map) ----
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
    setZones((prev) => ({
      ...prev,
      [zone]: { ...(prev[zone] || {}), ...updates },
    }));
  }, [setZones]);

  // ---- Cloud Sync Handlers ----

  const handleLoadDesign = useCallback(async (id) => {
    const data = await sync.switchDesign(id);
    if (!data) return;
    if (data.sprinklers) {
      const restored = {};
      data.sprinklers.forEach((sp) => { restored[sp.id] = sp; });
      setSprinklers(restored);
    }
    if (data.zones) {
      setZones(data.zones);
    }
  }, [sync, setSprinklers, setZones]);

  const handleNewDesign = useCallback(() => {
    sync.createNewDesign();
    setSprinklers({});
    setZones(DEFAULT_ZONES);
    setSelectedId(null);
  }, [sync, setSprinklers, setZones, setSelectedId]);

  // ---- Zone Control Markers ----
  const handleAddZoneControl = useCallback((zone) => {
    setZoneControls((prev) => {
      // Remove existing control for this zone, then re-add at map center
      const updated = { ...prev };
      delete updated[zone];
      updated[zone] = {
        zone,
        lat: Gv.defaultCenter.lat,
        lng: Gv.defaultCenter.lng,
      };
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

  // ---- Derived Data ----

  const selectedSprinkler = selectedId ? sprinklers[selectedId] || null : null;
  const sprinklerArray = Object.values(sprinklers);

  // ---- Tab Content ----

  const zoneContent = (
    <ZonePanel
      activeZone={activeZone}
      zones={zones}
      onSetActiveZone={handleSetActiveZone}
      onUpdateZone={handleUpdateZone}
      onShare={handleShare}
      sync={sync}
      onLoadDesign={handleLoadDesign}
      onNewDesign={handleNewDesign}
      zoneControls={zoneControls}
      onAddZoneControl={handleAddZoneControl}
      onRemoveZoneControl={handleRemoveZoneControl}
      embedded
    />
  );

  const handleBackFromInfoCard = useCallback(() => {
    setSelectedId(null);
    setActiveTab('sprinkler'); // switch to list view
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
      {/* Map fills the entire viewport */}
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
      />

      {/* Side panel toggle button — always visible, above map */}
      <button
        className="panel-toggle-btn"
        onClick={handleTogglePanel}
        title={panelOpen ? "Close sidebar" : "Open sidebar"}
        style={{
          position: 'absolute',
          top: 12,
          right: panelOpen ? 290 : 12,
          zIndex: 9999,
          width: 44,
          height: 44,
          fontSize: 24,
          border: '2px solid var(--accent)',
          borderRadius: 8,
          background: 'var(--bg-panel)',
          color: 'var(--accent)',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 2px 12px rgba(0,0,0,0.5)',
          pointerEvents: 'auto',
          transition: 'right 0.25s ease',
        }}
      >
        {panelOpen ? '✕' : '☰'}
      </button>

      {/* Sync status indicator */}
      <div
        style={{
          position: 'absolute',
          top: 12,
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

      {/* Side panel */}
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
    </div>
  );
}