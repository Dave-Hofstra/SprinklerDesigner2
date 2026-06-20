import { useState, useCallback, useEffect, useRef } from 'react';
import Gv from '../config/appConfig';

const API_ROOT = `${Gv.apiBase}/SprinklerDesigner/api`;
const MAIN_DESIGN_ID = 'main';

/**
 * useApiSync - Hook for saving/loading designs from the server.
 * Uses design ID "test" for the test environment so data stays separate.
 */
export function useApiSync(sprinklers, zones, zoneControls, onRemoteUpdate) {
  const [syncStatus, setSyncStatus] = useState('idle');
  const lastSaveRef = useRef(0);
  const saveTimerRef = useRef(null);
  const eventSourceRef = useRef(null);
  const lastSavedSnapshotRef = useRef('');
  const skipNextSaveRef = useRef(false);
  const initialServerLoadDoneRef = useRef(false);

  // Load from Server on Mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_ROOT}/designs/${MAIN_DESIGN_ID}`);
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && data && data.sprinklers && data.sprinklers.length > 0) {
            const restored = {};
            data.sprinklers.forEach((sp) => { restored[sp.id] = sp; });
            let restoredZones = data.zones;
            if (!restoredZones || typeof restoredZones !== 'object' || Array.isArray(restoredZones)) {
              restoredZones = {};
            }
            let restoredZoneControls = data.zoneControls || {};
            if (Array.isArray(restoredZoneControls)) {
              const zcObj = {};
              restoredZoneControls.forEach(zc => { zcObj[zc.zone] = zc; });
              restoredZoneControls = zcObj;
            }
            const snapshot = JSON.stringify({ s: data.sprinklers, z: restoredZones, zc: restoredZoneControls });
            lastSavedSnapshotRef.current = snapshot;
            onRemoteUpdate(restored, restoredZones || {}, restoredZoneControls);
          }
        }
      } catch (e) {
        // Server not available — okay, use local state
      } finally {
        if (!cancelled) {
          initialServerLoadDoneRef.current = true;
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // SSE Connection
  useEffect(() => {
    let es;
    let reconnectTimer = null;

    function connect() {
      if (es) es.close();
      try {
        es = new EventSource(`${API_ROOT}/stream`);
        es.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === 'designUpdate') {
              if (msg.designId === MAIN_DESIGN_ID && onRemoteUpdate) {
                const data = msg.data;
                if (data && data.sprinklers) {
                  const restored = {};
                  data.sprinklers.forEach((sp) => { restored[sp.id] = sp; });
                  let restoredZones = data.zones;
                  if (!restoredZones || typeof restoredZones !== 'object' || Array.isArray(restoredZones)) {
                    restoredZones = {};
                  }
                  let restoredZoneControls = data.zoneControls || {};
                  if (Array.isArray(restoredZoneControls)) {
                    const zcObj = {};
                    restoredZoneControls.forEach(zc => { zcObj[zc.zone] = zc; });
                    restoredZoneControls = zcObj;
                  }
                  skipNextSaveRef.current = true;
                  const snapshot = JSON.stringify({ s: data.sprinklers, z: restoredZones, zc: restoredZoneControls });
                  lastSavedSnapshotRef.current = snapshot;
                  onRemoteUpdate(restored, restoredZones || {}, restoredZoneControls);
                }
              }
            }
          } catch (e) { /* ignore parse errors */ }
        };
        es.onerror = () => {
          if (es) es.close();
          if (!reconnectTimer) {
            reconnectTimer = setTimeout(() => {
              reconnectTimer = null;
              connect();
            }, 3000);
          }
        };
        eventSourceRef.current = es;
      } catch (e) {
        // SSE not available — fine
      }
    }

    connect();

    return () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
  }, [onRemoteUpdate]);

  // Auto-save on changes (debounced)
  useEffect(() => {
    if (!initialServerLoadDoneRef.current) return;

    const sprinklerArray = Object.values(sprinklers);
    if (sprinklerArray.length === 0) return;

    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      lastSavedSnapshotRef.current = JSON.stringify({ s: sprinklerArray.map(({ zone, ...rest }) => ({ ...rest, zone })), z: zones, zc: zoneControls });
      return;
    }

    const snapshot = JSON.stringify({ s: sprinklerArray.map(({ zone, ...rest }) => ({ ...rest, zone })), z: zones, zc: zoneControls });
    if (snapshot === lastSavedSnapshotRef.current) {
      return;
    }

    const now = Date.now();
    if (now - lastSaveRef.current < 2000) {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        doSave();
      }, 2000);
      return;
    }
    doSave();

    async function doSave() {
      lastSaveRef.current = Date.now();
      const shareData = {
        sprinklers: sprinklerArray.map(({ id, lat, lng, brand, type, distance, pattern, rotation, zone, color }) => ({
          id, lat, lng, brand, type, distance, pattern, rotation, zone, color,
        })),
        zones,
        zoneControls,
      };

      setSyncStatus('saving');
      try {
        const res = await fetch(`${API_ROOT}/designs/${MAIN_DESIGN_ID}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(shareData),
        });
        if (res.ok) {
          setSyncStatus('saved');
          lastSavedSnapshotRef.current = snapshot;
        } else {
          setSyncStatus('error');
        }
      } catch (e) {
        setSyncStatus('error');
      }
    }
  }, [sprinklers, zones, zoneControls]);

  return { syncStatus };
}