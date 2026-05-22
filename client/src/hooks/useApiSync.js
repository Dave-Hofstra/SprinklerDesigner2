import { useState, useCallback, useEffect, useRef } from 'react';
import Gv from '../config/appConfig';

const API_ROOT = `${Gv.apiBase}/SprinklerDesigner2/api`;

/**
 * useApiSync - Hook for saving/loading designs from the server.
 * Provides auto-save on change and SSE-based real-time sync.
 *
 * Architecture:
 *  - On mount, loads the current design FROM THE SERVER (source of truth).
 *    This ensures that opening a stale tab or refreshing doesn't overwrite
 *    later edits made on another device.
 *  - After the initial server load, auto-save keeps the server in sync.
 *  - SSE delivers live updates from other devices.
 *
 * @param {Object} sprinklers - Current sprinkler map {id: sprinkler}
 * @param {Object} zones      - Current zone configs
 * @param {Function} onRemoteUpdate - Called when remote SSE delivers an update
 *        for the current design: onRemoteUpdate(newSprinklers, newZones)
 */
export function useApiSync(sprinklers, zones, activeZone, address, onRemoteUpdate) {
  const [designId, setDesignId] = useState(() => {
    // Generate a stable design ID per device/browser
    let id = localStorage.getItem('sd2-design-id');
    if (!id) {
      id = 'design_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
      localStorage.setItem('sd2-design-id', id);
    }
    return id;
  });

  const [savedDesigns, setSavedDesigns] = useState([]);
  const [syncStatus, setSyncStatus] = useState('idle'); // idle, saving, saved, error
  const lastSaveRef = useRef(0);
  const saveTimerRef = useRef(null);
  const eventSourceRef = useRef(null);
  const currentDesignIdRef = useRef(designId);
  const lastSavedSnapshotRef = useRef('');
  const designIdRef = useRef(designId);

  // Track whether we've loaded the server state on mount yet.
  // Until this is true, auto-save should NOT fire, preventing stale
  // localStorage from overwriting the server.
  const initialServerLoadDoneRef = useRef(false);

  // Keep refs in sync with state values
  useEffect(() => { currentDesignIdRef.current = designId; }, [designId]);
  useEffect(() => { designIdRef.current = designId; }, [designId]);

  // Track whether the last state change came from a remote update
  // to avoid echoing it back as a save
  const skipNextSaveRef = useRef(false);

  // ---- Load from Server on Mount ----
  // This runs once when the hook mounts. It fetches the current design
  // from the server and applies it, ensuring the server is the source of truth.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const id = designId;
      try {
        const res = await fetch(`${API_ROOT}/designs/${encodeURIComponent(id)}`);
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && data && data.sprinklers && data.sprinklers.length > 0) {
            const restored = {};
            data.sprinklers.forEach((sp) => { restored[sp.id] = sp; });
            // Normalize zones
            let restoredZones = data.zones;
            if (Array.isArray(restoredZones)) {
              const zonesObj = {};
              restoredZones.forEach(z => { zonesObj[z.id || z.zone] = z; });
              restoredZones = zonesObj;
            }
            // Set snapshot to match server state so auto-save won't re-save
            const snapshot = JSON.stringify({ s: data.sprinklers, z: restoredZones });
            lastSavedSnapshotRef.current = snapshot;
            // Apply server state
            onRemoteUpdate(restored, restoredZones || {});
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
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- SSE Connection ----
  useEffect(() => {
    let es;
    try {
      es = new EventSource(`${API_ROOT}/stream`);
      es.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);

          if (msg.type === 'designList') {
            setSavedDesigns(msg.designs || []);
          } else if (msg.type === 'designUpdate') {
            // If this update is for the currently-active design, auto-apply it
            // But only if WE didn't just cause this save (avoid echo)
            if (msg.designId === designIdRef.current && onRemoteUpdate) {
              const data = msg.data;
              if (data && data.sprinklers) {
                const restored = {};
                data.sprinklers.forEach((sp) => { restored[sp.id] = sp; });
                // Normalize zones to object if they come as array
                let restoredZones = data.zones;
                if (Array.isArray(restoredZones)) {
                  const zonesObj = {};
                  restoredZones.forEach(z => { zonesObj[z.id || z.zone] = z; });
                  restoredZones = zonesObj;
                }
                skipNextSaveRef.current = true;
                // Update our snapshot to match what the server has
                const snapshot = JSON.stringify({ s: data.sprinklers, z: restoredZones });
                lastSavedSnapshotRef.current = snapshot;
                onRemoteUpdate(restored, restoredZones || {});
              }
            }
          }
        } catch (e) { /* ignore parse errors */ }
      };
      es.onerror = () => {
        // Connection lost — will auto-reconnect
      };
      eventSourceRef.current = es;
    } catch (e) {
      // SSE not available (server not running) — fine
    }

    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
  }, [onRemoteUpdate]);

  // ---- Auto-save on changes (debounced) ----
  useEffect(() => {
    // IMPORTANT: Skip auto-save until the initial server load is complete.
    // This prevents stale localStorage from overwriting the server on
    // refresh or when opening a stale tab.
    if (!initialServerLoadDoneRef.current) return;

    const sprinklerArray = Object.values(sprinklers);
    if (sprinklerArray.length === 0) return;

    // If this state change came from a remote update, skip the save
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      // Update our snapshot so the next real change will be detected
      lastSavedSnapshotRef.current = JSON.stringify({ s: sprinklerArray.map(({ zone, ...rest }) => ({ ...rest, zone })), z: zones });
      return;
    }

    // Build a snapshot of current state for dedup
    const snapshot = JSON.stringify({ s: sprinklerArray.map(({ zone, ...rest }) => ({ ...rest, zone })), z: zones });
    // Don't save if nothing changed since last save
    if (snapshot === lastSavedSnapshotRef.current) {
      return;
    }

    const now = Date.now();
    if (now - lastSaveRef.current < 2000) {
      // Debounce: clear pending save and schedule a new one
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
      };

      setSyncStatus('saving');
      try {
        const res = await fetch(`${API_ROOT}/designs/${encodeURIComponent(designIdRef.current)}`, {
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
  }, [sprinklers, zones]);

  // ---- Load a design ----
  const loadDesign = useCallback(async (id) => {
    try {
      const res = await fetch(`${API_ROOT}/designs/${encodeURIComponent(id)}`);
      if (!res.ok) return null;
      const data = await res.json();
      return data;
    } catch (e) {
      return null;
    }
  }, []);

  // ---- Switch to a different design ----
  const switchDesign = useCallback(async (id) => {
    const data = await loadDesign(id);
    if (!data) return null;
    setDesignId(id);
    localStorage.setItem('sd2-design-id', id);
    return data;
  }, [loadDesign]);

  // ---- Create a new design ----
  const createNewDesign = useCallback(() => {
    const id = 'design_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    setDesignId(id);
    localStorage.setItem('sd2-design-id', id);
    return id;
  }, []);

  // ---- Delete a design ----
  const deleteDesign = useCallback(async (id) => {
    try {
      await fetch(`${API_ROOT}/designs/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (e) { /* ignore */ }
  }, []);

  return {
    designId,
    savedDesigns,
    syncStatus,
    switchDesign,
    createNewDesign,
    deleteDesign,
    loadDesign,
  };
}