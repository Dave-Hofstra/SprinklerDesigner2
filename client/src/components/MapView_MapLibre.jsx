import React, { useCallback, useRef, useEffect, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import Gv from '../config/appConfig';
import { getSprayArcPoints } from '../utils/sprayGeometry';

// ESRI World Imagery raster tile source (same tiles as Leaflet version)
const ESRI_SATELLITE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const ESRI_ATTRIBUTION =
  '&copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community';

function createSprinklerElement(color, selected) {
  const size = selected ? 20 : 15;
  const border = selected ? '#fff' : 'rgba(255,255,255,0.6)';
  const el = document.createElement('div');
  el.className = 'sprinkler-marker-ml';
  el.style.cssText = `
    width:${size}px;height:${size}px;
    border-radius:50%;
    background:${color};
    border:3px solid ${border};
    box-shadow:0 0 6px rgba(0,0,0,0.5), 0 0 ${selected ? 14 : 4}px ${color}80;
    cursor:pointer;
    transition:all 0.15s ease;
  `;
  return el;
}

function createZoneControlElement(z) {
  const el = document.createElement('div');
  el.innerHTML = `<div style="
    width:38px;height:38px;
    border-radius:50%;
    background:rgba(0,0,0,0.85);
    border:3px solid #555;
    color:#fff;
    font-size:18px;
    font-weight:700;
    display:flex;
    align-items:center;
    justify-content:center;
    box-shadow:0 0 8px rgba(0,0,0,0.5);
    cursor:pointer;
  ">${z}</div>`;
  return el.firstElementChild;
}

/**
 * MapView_MapLibre - Full-screen MapLibre GL map replacing Leaflet.
 * Same interface as the Leaflet MapView component.
 */
export default function MapView_MapLibre({
  sprinklers,
  activeZone,
  selectedId,
  onAddSprinkler,
  onSelectSprinkler,
  onMoveSprinkler,
  onCenterOnSprinkler,
  centerKey,
  zoneControls,
  onMoveZoneControl,
  onScheduleClick,
  isMobile,
  onMapReady,
  onZoomChange,
  moveActiveId,
  onMoveComplete,
  onLongPress,
  onToggleMoveMode,
}) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef({});
  const spraySourcesRef = useRef(new Set());
  const zoneControlMarkersRef = useRef({});
  const sprinklersRef = useRef(sprinklers);
  const selectedIdRef = useRef(selectedId);
  const activeZoneRef = useRef(activeZone);
  const callbacksRef = useRef({ onSelectSprinkler, onMoveSprinkler });
  const callbacksRefZoneCtrl = useRef({ onMoveZoneControl });

  // Keep refs current
  useEffect(() => { sprinklersRef.current = sprinklers; }, [sprinklers]);
  useEffect(() => { selectedIdRef.current = selectedId; }, [selectedId]);
  useEffect(() => { activeZoneRef.current = activeZone; }, [activeZone]);
  useEffect(() => {
    callbacksRef.current = { onSelectSprinkler, onMoveSprinkler };
  }, [onSelectSprinkler, onMoveSprinkler]);
  useEffect(() => {
    callbacksRefZoneCtrl.current = { onMoveZoneControl };
  }, [onMoveZoneControl]);
  const moveActiveRef = useRef(moveActiveId);
  useEffect(() => { moveActiveRef.current = moveActiveId; }, [moveActiveId]);
  const onMoveCompleteRef = useRef(onMoveComplete);
  useEffect(() => { onMoveCompleteRef.current = onMoveComplete; }, [onMoveComplete]);
  const onLongPressRef = useRef(onLongPress);
  useEffect(() => { onLongPressRef.current = onLongPress; }, [onLongPress]);

  const [mapReady, setMapReady] = useState(false);
  const [zoom, setZoom] = useState(Gv.defaultZoom);
  const [bearing, setBearing] = useState(Gv.defaultBearing);
  const bearingInputRef = useRef(null);

  // ============== Initialize MapLibre Map ==============
  useEffect(() => {
    if (mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: {
        version: 8,
        name: 'Satellite',
        sources: {
          esri: {
            type: 'raster',
            tiles: [ESRI_SATELLITE_URL],
            tileSize: 256,
            maxzoom: 21,
            attribution: ESRI_ATTRIBUTION,
          },
        },
        layers: [
          {
            id: 'esri-satellite',
            type: 'raster',
            source: 'esri',
          },
        ],
      },
      center: [Gv.defaultCenter.lng, Gv.defaultCenter.lat],
      zoom: Gv.defaultZoom,
      bearing: Gv.defaultBearing,
      attributionControl: false,
      maxZoom: Gv.maxZoom,
      minZoom: Gv.minZoom,
    });

    // Disable map rotation via gestures (still allow programmatic)
    map.touchZoomRotate.disableRotation();

    map.on('load', () => {
      setMapReady(true);
      if (onMapReady) onMapReady(map);
    });

    map.on('zoom', () => {
      setZoom(map.getZoom());
      if (onZoomChange) onZoomChange(map.getZoom());
    });

    map.on('rotate', () => {
      setBearing(Math.round(map.getBearing() * 10) / 10);
    });

    // Click on map deselects (but skip if click was on a marker)
    map.on('click', (e) => {
      const target = e.originalEvent && e.originalEvent.target;
      if (target && target.closest && target.closest('.maplibregl-marker')) return;
      callbacksRef.current.onSelectSprinkler(null);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ============== Custom scroll zoom (0.5× steps like Leaflet version) ==============
  useEffect(() => {
    if (!mapReady) return;
    const map = mapRef.current;
    const container = map.getContainer();

    const handleWheel = (e) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.5 : 0.5;
      const newZoom = map.getZoom() + delta;
      map.setZoom(Math.round(newZoom * 2) / 2, { duration: 100 });
    };

    container.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      container.removeEventListener('wheel', handleWheel);
    };
  }, [mapReady]);

  // ============== Center on sprinkler ==============
  useEffect(() => {
    if (!mapReady || typeof onCenterOnSprinkler !== 'number') return;
    const s = sprinklers[onCenterOnSprinkler];
    if (s) {
      mapRef.current.flyTo({
        center: [s.lng, s.lat],
        zoom: mapRef.current.getZoom(),
        duration: 300,
      });
    }
  }, [onCenterOnSprinkler, centerKey, mapReady, sprinklers]);

  // ============== Sync markers + spray polygons ==============
  useEffect(() => {
    if (!mapReady) return;
    const map = mapRef.current;
    const currentKeys = new Set(Object.keys(sprinklers));

    // Remove stale markers and spray layers
    Object.keys(markersRef.current).forEach((id) => {
      if (!currentKeys.has(id)) {
        markersRef.current[id].remove();
        delete markersRef.current[id];
        // Remove spray layers
        const sprayId = `spray-${id}`;
        if (map.getLayer(sprayId)) map.removeLayer(sprayId);
        if (map.getSource(sprayId)) map.removeSource(sprayId);
        spraySourcesRef.current.delete(sprayId);
      }
    });

    // Add/update markers and spray layers
    Object.entries(sprinklers).forEach(([id, sp]) => {
      const isSelected = parseInt(id, 10) === selectedIdRef.current;
      const isDimmed = activeZoneRef.current !== 0 && sp.zone !== activeZoneRef.current && !isSelected;
      const brandColor = sp.brand === 'Toro' ? '#e63946' : sp.color;
      const color = isDimmed ? brandColor + '60' : brandColor;

      // --- Marker ---
      const isMoveTarget = moveActiveRef.current !== null;
      if (markersRef.current[id]) {
        // Update existing marker position and appearance
        const m = markersRef.current[id];
        m.setLngLat([sp.lng, sp.lat]);
        const el = m.getElement();
        const size = isSelected ? 20 : 15;
        const borderColor = isSelected ? '#fff' : 'rgba(255,255,255,0.6)';
        el.style.width = size + 'px';
        el.style.height = size + 'px';
        el.style.background = color;
        el.style.border = '3px solid ' + borderColor;
        el.style.boxShadow = '0 0 6px rgba(0,0,0,0.5), 0 0 ' + (isSelected ? 14 : 4) + 'px ' + color + '80';
        el.style.cursor = isMoveTarget ? 'move' : (isSelected ? 'pointer' : 'pointer');
        m.setDraggable(isMoveTarget);
      } else {
        // Create new marker (not draggable by default)
        const el = createSprinklerElement(color, isSelected);
        const marker = new maplibregl.Marker({ element: el, draggable: false })
          .setLngLat([sp.lng, sp.lat])
          .addTo(map);

        // Click handler
        el.addEventListener('click', () => {
          const currSelected = selectedIdRef.current;
          callbacksRef.current.onSelectSprinkler(
            parseInt(id, 10) === currSelected ? null : parseInt(id, 10)
          );
        });

        // Drag handler
        marker.on('dragend', () => {
          const lngLat = marker.getLngLat();
          callbacksRef.current.onMoveSprinkler(parseInt(id, 10), lngLat.lat, lngLat.lng);
          // Stay in move mode — user must tap Done or toggle {React.createElement("svg",{viewBox:"0 0 572.156 572.156",width:20,height:20,fill:"currentColor",style:{display:"block"}},React.createElement("path",{d:"M495.405,241.769 418.657,197.457 418.657,258.115 314.042,258.115 314.042,153.498 374.699,153.498 330.389,76.751 286.078,0 241.769,76.751 197.457,153.498 258.115,153.498 258.115,258.115 153.498,258.115 153.498,197.457 76.751,241.767 0,286.078 76.751,330.387 153.498,374.699 153.498,314.042 258.115,314.042 258.115,418.657 197.457,418.657 241.767,495.405 286.078,572.156 330.387,495.405 374.699,418.657 314.042,418.657 314.042,314.042 418.657,314.042 418.657,374.699 495.405,330.389 572.156,286.078Z"}))} off to exit
        });

        markersRef.current[id] = marker;
      }

      // --- Spray polygon (GeoJSON fill layer) ---
      const allPoints = getSprayArcPoints(sp.lat, sp.lng, sp.distance, sp.pattern, sp.rotation, 32);
      const sprayId = `spray-${id}`;
      const arcColor = isSelected ? '#ffd700' : (isDimmed ? '#4fc3ff40' : '#4fc3ff');
      const fillOpacity = isSelected ? 0.50 : (isDimmed ? 0.08 : 0.20);
      const lineWidth = isSelected ? 2.5 : 1.5;
      const lineOpacity = isDimmed ? 0.3 : 0.7;

      if (map.getSource(sprayId)) {
        // Update existing layer data
        const features = allPoints.map((pts) => ({
          type: 'Feature',
          geometry: {
            type: 'Polygon',
            coordinates: [pts.map((p) => [p[1], p[0]])], // [lng, lat] order
          },
        }));
        map.getSource(sprayId).setData({ type: 'FeatureCollection', features });
        // Update paint properties
        map.setPaintProperty(sprayId, 'fill-color', arcColor);
        map.setPaintProperty(sprayId, 'fill-opacity', fillOpacity);
        map.setPaintProperty(sprayId, 'fill-outline-color', arcColor);
      } else if (allPoints.length > 0) {
        // Create new source + layer
        const features = allPoints.map((pts) => ({
          type: 'Feature',
          geometry: {
            type: 'Polygon',
            coordinates: [pts.map((p) => [p[1], p[0]])],
          },
        }));
        map.addSource(sprayId, {
          type: 'geojson',
          data: { type: 'FeatureCollection', features },
        });
        map.addLayer({
          id: sprayId,
          type: 'fill',
          source: sprayId,
          paint: {
            'fill-color': arcColor,
            'fill-opacity': fillOpacity,
            'fill-outline-color': arcColor,
          },
        });
        spraySourcesRef.current.add(sprayId);
      }
    });
  }, [sprinklers, mapReady, selectedId, activeZone, moveActiveId]);

  // ============== Zone Control Markers ==============
  useEffect(() => {
    if (!mapReady) return;
    const map = mapRef.current;
    const current = new Set(Object.keys(zoneControls || {}));

    Object.keys(zoneControlMarkersRef.current).forEach((z) => {
      if (!current.has(z)) {
        zoneControlMarkersRef.current[z].remove();
        delete zoneControlMarkersRef.current[z];
      }
    });

    Object.entries(zoneControls || {}).forEach(([z, ctrl]) => {
      if (zoneControlMarkersRef.current[z]) {
        zoneControlMarkersRef.current[z].setLngLat([ctrl.lng, ctrl.lat]);
      } else {
        const el = createZoneControlElement(z);
        const marker = new maplibregl.Marker({ element: el, draggable: true })
          .setLngLat([ctrl.lng, ctrl.lat])
          .addTo(map);

        marker.on('dragend', () => {
          const lngLat = marker.getLngLat();
          const fn = callbacksRefZoneCtrl.current.onMoveZoneControl;
          if (fn) fn(parseInt(z, 10), lngLat.lat, lngLat.lng);
        });

        zoneControlMarkersRef.current[z] = marker;
      }
    });
  }, [zoneControls, mapReady]);

  // ============== Reset View ==============
  const handleResetView = useCallback(() => {
    if (!mapRef.current) return;
    mapRef.current.flyTo({
      center: [Gv.defaultCenter.lng, Gv.defaultCenter.lat],
      zoom: Gv.defaultZoom,
      bearing: Gv.defaultBearing,
      duration: 500,
    });
  }, []);

  return (
    <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, pointerEvents: 'none' }}>
      {/* Map container */}
      <div
        ref={mapContainerRef}
        style={{ width: '100%', height: '100%', pointerEvents: 'auto' }}
      />

      {/* MapLibre attribution (inline since we disabled built-in) */}
      <div
        style={{
          position: 'absolute',
          bottom: 6,
          right: 6,
          zIndex: 1000,
          fontSize: 9,
          color: 'var(--text-muted)',
          background: 'rgba(13, 27, 42, 0.7)',
          padding: '2px 6px',
          borderRadius: 4,
          pointerEvents: 'none',
        }}
        dangerouslySetInnerHTML={{ __html: ESRI_ATTRIBUTION }}
      />

      {/* Toolbar overlay */}
      {!isMobile && (
        <div
          className="map-toolbar"
          style={{
            position: 'absolute',
            top: 12,
            left: 12,
            zIndex: 1000,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 4,
            background: 'var(--bg-panel)',
            border: '1px solid var(--border-dim)',
            borderRadius: 6,
            padding: 4,
            boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
            pointerEvents: 'auto',
          }}
        >
          <button className="map-btn" onClick={() => window.location.href = 'https://dhofstra.com/LandingPage/'} title="Go to Home">{React.createElement("svg",{viewBox:"0 0 24 24",width:20,height:20,fill:"currentColor",style:{display:"block"}},React.createElement("path",{d:"M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"}))}</button>
          <div style={{ width: '100%', height: 1, background: 'var(--border-dim)', margin: '2px 0' }} />
          <button className="map-btn" onClick={handleResetView} title="Reset view">{React.createElement("svg",{viewBox:"0 0 24 24",width:20,height:20,fill:"currentColor",style:{display:"block"}},React.createElement("path",{d:"M17.65 6.35A7.958 7.958 0 0012 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0112 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"}))}</button>
          <div style={{ width: '100%', height: 1, background: 'var(--border-dim)', margin: '2px 0' }} />

          <button
            className="map-btn"
            onClick={onToggleMoveMode}
            title={moveActiveId !== null ? 'Disable move mode' : 'Enable move mode'}
            style={{
              width: 32,
              height: 32,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 18,
              fontWeight: 700,
              lineHeight: 1,
              border: 'none',
              borderRadius: 4,
              background: moveActiveId !== null ? 'rgba(240,160,48,0.3)' : 'transparent',
              color: moveActiveId !== null ? '#f0a030' : 'var(--text)',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >{React.createElement("svg",{viewBox:"0 0 572.156 572.156",width:20,height:20,fill:"currentColor",style:{display:"block"}},React.createElement("path",{d:"M495.405,241.769 418.657,197.457 418.657,258.115 314.042,258.115 314.042,153.498 374.699,153.498 330.389,76.751 286.078,0 241.769,76.751 197.457,153.498 258.115,153.498 258.115,258.115 153.498,258.115 153.498,197.457 76.751,241.767 0,286.078 76.751,330.387 153.498,374.699 153.498,314.042 258.115,314.042 258.115,418.657 197.457,418.657 241.767,495.405 286.078,572.156 330.387,495.405 374.699,418.657 314.042,418.657 314.042,314.042 418.657,314.042 418.657,374.699 495.405,330.389 572.156,286.078Z"}))}</button>
          <div style={{ width: '100%', height: 1, background: 'var(--border-dim)', margin: '2px 0' }} />

                    <button className="map-btn" onClick={onScheduleClick} title="Sprinkler Schedule">🗓</button>
          <div style={{ width: '100%', height: 1, background: 'var(--border-dim)', margin: '2px 0' }} />
          <div style={{ width: '100%', height: 1, background: 'var(--border-dim)', margin: '2px 0' }} />          <button className="map-btn" onClick={() => mapRef.current?.zoomIn()} title="Zoom in">+</button>
          <span className="map-zoom-label" style={{ textAlign: 'center', fontSize: 10, color: 'var(--text-dim)', width: '100%' }}>
            {zoom.toFixed(1)}×
          </span>
          <button className="map-btn" onClick={() => mapRef.current?.zoomOut()} title="Zoom out">{React.createElement("svg",{viewBox:"0 0 24 24",width:20,height:20,fill:"currentColor",style:{display:"block"}},React.createElement("path",{d:"M19 13H5v-2h14v2z"}))}</button>
          <div style={{ width: '100%', height: 1, background: 'var(--border-dim)', margin: '2px 0' }} />
          <label style={{ fontSize: 9, color: 'var(--text-dim)', textAlign: 'center', width: '100%' }}>Rotate</label>
          <input
            ref={bearingInputRef}
            type="number"
            value={bearing}
            onChange={(e) => {
              const v = parseFloat(e.target.value) || 0;
              const map = mapRef.current;
              if (map) map.setBearing(v);
            }}
            style={{
              width: 64,
              padding: '2px 0',
              fontSize: 12,
              textAlign: 'center',
              MozAppearance: 'textfield',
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

      {/* Version stamp */}
      <div
        style={{
          position: 'absolute',
          bottom: 6,
          left: 12,
          zIndex: 1000,
          fontSize: 10,
          color: 'var(--text-muted)',
          pointerEvents: 'none',
          textShadow: '0 1px 3px rgba(0,0,0,0.8)',
        }}
      >
        {Gv.build} | MapLibre GL | Zoom {zoom}
      </div>
    </div>
  );
}