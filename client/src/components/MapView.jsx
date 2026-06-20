import React, { useCallback, useRef, useEffect, useState } from 'react';
import L from 'leaflet';
import 'leaflet-rotate'; // Adds rotate/bearing support to L.Map
import Gv from '../config/appConfig';
import { getSprayArcPoints } from '../utils/sprayGeometry';

// Fix Leaflet default icon paths (vite bundling issue)
import iconUrl from 'leaflet/dist/images/marker-icon.png';
import iconRetinaUrl from 'leaflet/dist/images/marker-icon-2x.png';
import shadowUrl from 'leaflet/dist/images/marker-shadow.png';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({ iconUrl, iconRetinaUrl, shadowUrl });

// ESRI World Imagery tile layer — free, no API key needed
const ESRI_SATELLITE = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const ESRI_ATTRIBUTION = '&copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community';

// Custom CSS icon for sprinkler markers — we use a colored circle
function createSprinklerIcon(color, selected) {
  const size = selected ? 18 : 14;
  const border = selected ? '#fff' : 'rgba(255,255,255,0.6)';
  return L.divIcon({
    className: 'sprinkler-marker-icon',
    html: `<div style="
      width:${size}px;height:${size}px;
      border-radius:50%;
      background:${color};
      border:2px solid ${border};
      box-shadow:0 0 6px rgba(0,0,0,0.5), 0 0 ${selected ? 12 : 4}px ${color}80;
      transition:all 0.15s ease;
    "></div>`,
    iconSize: [size + 4, size + 4],
    iconAnchor: [(size + 4) / 2, (size + 4) / 2],
  });
}

/**
 * MapView - Full-screen Leaflet map with satellite imagery.
 * Handles:
 *  - ESRI satellite tiles
 *  - Draggable sprinkler markers
 *  - Spray arc polygons
 *  - Click to place / select
 */
export default function MapView({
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
}) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef({});
  const arcsRef = useRef({});
  const zoneControlMarkersRef = useRef({});
  const callbacksRefZoneCtrl = useRef({ onMoveZoneControl });
  const sprinklersRef = useRef(sprinklers);
  const selectedIdRef = useRef(selectedId);
  const activeZoneRef = useRef(activeZone);
  const callbacksRef = useRef({ onAddSprinkler, onSelectSprinkler, onMoveSprinkler });

  // Keep refs current
  useEffect(() => { sprinklersRef.current = sprinklers; }, [sprinklers]);
  useEffect(() => { selectedIdRef.current = selectedId; }, [selectedId]);
  useEffect(() => { activeZoneRef.current = activeZone; }, [activeZone]);
  useEffect(() => {
    callbacksRef.current = { onAddSprinkler, onSelectSprinkler, onMoveSprinkler };
  }, [onAddSprinkler, onSelectSprinkler, onMoveSprinkler]);
  useEffect(() => {
    callbacksRefZoneCtrl.current = { onMoveZoneControl };
  }, [onMoveZoneControl]);

  const [mapReady, setMapReady] = useState(false);
  const [zoom, setZoom] = useState(Gv.defaultZoom);
  const [bearing, setBearing] = useState(Gv.defaultBearing); // degrees
  const bearingInputRef = useRef(null);

  // ============== Initialize Leaflet Map ==============
  useEffect(() => {
    if (mapRef.current) return; // already initialized

    const map = L.map(mapContainerRef.current, {
      center: [Gv.defaultCenter.lat, Gv.defaultCenter.lng],
      zoom: Gv.defaultZoom,
      zoomControl: false,
      zoomSnap: 0.5,
      zoomDelta: 0.5,
      attributionControl: false,
      rotate: true,
      bearing: Gv.defaultBearing,
      touchRotate: true,
      shiftKeyRotate: true,
      rotateControl: {
        closeOnZeroBearing: false,
      },
    });

    // Fix: Override Leaflet's scroll wheel handler to respect 0.5× delta
    map.scrollWheelZoom.disable();
    map.on('wheel', (e) => {
      const delta = e.originalEvent.deltaY > 0 ? -0.5 : 0.5;
      const newZoom = map.getZoom() + delta;
      map.setZoom(Math.round(newZoom * 2) / 2, { animate: true });
    });

    L.tileLayer(ESRI_SATELLITE, {
      attribution: ESRI_ATTRIBUTION,
      maxNativeZoom: 21,
      maxZoom: Gv.maxZoom,
      minZoom: Gv.minZoom,
    }).addTo(map);

    map.on('zoomend', () => {
      setZoom(map.getZoom());
    });

    map.on('rotate', () => {
      const b = map.getBearing();
      setBearing(Math.round(b * 10) / 10);
    });

    map.on('click', () => {
      callbacksRef.current.onSelectSprinkler(null);
    });

    mapRef.current = map;
    setMapReady(true);

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // ============== Center on sprinkler (from sidebar) ==============
  useEffect(() => {
    if (!mapReady || typeof onCenterOnSprinkler !== 'number') return;
    const s = sprinklers[onCenterOnSprinkler];
    if (s) {
      mapRef.current.setView([s.lat, s.lng], mapRef.current.getZoom(), { animate: true, duration: 0.3 });
    }
  }, [onCenterOnSprinkler, centerKey, mapReady, sprinklers]);

  // ============== Sync markers with sprinklers ==============
  useEffect(() => {
    if (!mapReady) return;
    const map = mapRef.current;
    const currentIds = new Set(Object.keys(sprinklers));
    const markerIds = new Set(Object.keys(markersRef.current));

    markerIds.forEach((id) => {
      if (!currentIds.has(id)) {
        if (markersRef.current[id]) {
          map.removeLayer(markersRef.current[id]);
          delete markersRef.current[id];
        }
        if (arcsRef.current[id]) {
          const layers = arcsRef.current[id];
          layers.forEach(layer => map.removeLayer(layer));
          delete arcsRef.current[id];
        }
      }
    });

    Object.entries(sprinklers).forEach(([id, sp]) => {
      const isSelected = parseInt(id, 10) === selectedIdRef.current;
      const isDimmed = activeZoneRef.current !== 0 && sp.zone !== activeZoneRef.current && !isSelected;
      const brandColor = sp.brand === 'Toro' ? '#e63946' : sp.color;
      const color = isDimmed ? brandColor + '60' : brandColor;

      if (!markersRef.current[id]) {
        const icon = createSprinklerIcon(color, isSelected);
        const marker = L.marker([sp.lat, sp.lng], {
          icon,
          draggable: true,
          zIndexOffset: isSelected ? 1000 : (isDimmed ? -100 : 0),
        }).addTo(map);

        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          const currSelected = selectedIdRef.current;
          callbacksRef.current.onSelectSprinkler(
            parseInt(id, 10) === currSelected ? null : parseInt(id, 10)
          );
        });

        marker.on('dragstart', () => {
          marker._isDragging = true;
          const currentId = selectedIdRef.current;
          const markerId = parseInt(id, 10);
          if (currentId !== markerId) {
            callbacksRef.current.onSelectSprinkler(markerId);
          }
        });

        marker.on('dragend', () => {
          marker._isDragging = false;
          const pos = marker.getLatLng();
          callbacksRef.current.onMoveSprinkler(parseInt(id, 10), pos.lat, pos.lng);
        });

        markersRef.current[id] = marker;
      } else {
        const marker = markersRef.current[id];
        if (marker._isDragging) {
          // skip icon/position updates during drag
        } else {
          marker.setLatLng([sp.lat, sp.lng]);
          marker.setIcon(createSprinklerIcon(color, isSelected));
          marker.setZIndexOffset(isSelected ? 1000 : (isDimmed ? -100 : 0));
        }
      }

      // ============== Spray Arc(s) ==============
      const allPoints = getSprayArcPoints(sp.lat, sp.lng, sp.distance, sp.pattern, sp.rotation, 32);
      const arcColor = isSelected ? '#ffd700' : (isDimmed ? '#4fc3ff40' : '#4fc3ff');
      const fillOpacity = isDimmed ? 0.08 : 0.20;

      if (!arcsRef.current[id]) {
        arcsRef.current[id] = [];
      }
      const arcLayers = arcsRef.current[id];

      while (arcLayers.length < allPoints.length) {
        const poly = L.polygon(allPoints[arcLayers.length], {
          color: arcColor,
          weight: isSelected ? 2.5 : 1.5,
          opacity: isDimmed ? 0.3 : 0.7,
          fillColor: arcColor,
          fillOpacity,
          interactive: false,
        }).addTo(map);
        arcLayers.push(poly);
      }
      while (arcLayers.length > allPoints.length) {
        map.removeLayer(arcLayers.pop());
      }

      allPoints.forEach((pts, idx) => {
        arcLayers[idx].setLatLngs(pts);
        arcLayers[idx].setStyle({
          color: arcColor,
          weight: isSelected ? 2.5 : 1.5,
          opacity: isDimmed ? 0.3 : 0.7,
          fillColor: arcColor,
          fillOpacity,
        });
      });
    });
  }, [sprinklers, mapReady, selectedId, activeZone]);

  // ============== Zone Control Markers ==============
  useEffect(() => {
    if (!mapReady) return;
    const map = mapRef.current;
    const current = new Set(Object.keys(zoneControls || {}));
    const existing = new Set(Object.keys(zoneControlMarkersRef.current));

    existing.forEach((z) => {
      if (!current.has(z)) {
        map.removeLayer(zoneControlMarkersRef.current[z]);
        delete zoneControlMarkersRef.current[z];
      }
    });

    Object.entries(zoneControls || {}).forEach(([z, ctrl]) => {
      if (!zoneControlMarkersRef.current[z]) {
        const icon = L.divIcon({
          className: 'zone-control-marker-icon',
          html: `<div style="
            width:32px;height:32px;
            border-radius:50%;
            background:rgba(0,0,0,0.85);
            border:3px solid #555;
            color:#fff;
            font-size:16px;
            font-weight:700;
            display:flex;
            align-items:center;
            justify-content:center;
            box-shadow:0 0 8px rgba(0,0,0,0.5);
          ">${z}</div>`,
          iconSize: [38, 38],
          iconAnchor: [19, 19],
        });
        const marker = L.marker([ctrl.lat, ctrl.lng], {
          icon,
          draggable: true,
          zIndexOffset: 500,
        }).addTo(map);

        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          const fn = callbacksRefZoneCtrl.current.onMoveZoneControl;
          if (fn) fn(parseInt(z, 10), pos.lat, pos.lng);
        });

        zoneControlMarkersRef.current[z] = marker;
      } else {
        const marker = zoneControlMarkersRef.current[z];
        marker.setLatLng([ctrl.lat, ctrl.lng]);
      }
    });
  }, [zoneControls, mapReady]);

  // ============== Home / Reset Button ==============
  const handleResetView = useCallback(() => {
    if (!mapReady) return;
    mapRef.current.setView([Gv.defaultCenter.lat, Gv.defaultCenter.lng], Gv.defaultZoom, { animate: true });
  }, [mapReady]);

  // ============== Render ==============
  return (
    <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, pointerEvents: 'none' }}>
      <div
        ref={mapContainerRef}
        style={{ width: '100%', height: '100%', pointerEvents: 'auto' }}
      />

      {/* Toolbar overlay */}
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
        {/* Home button — navigates to LandingPage */}
        <button className="map-btn" onClick={() => window.location.href = 'https://dhofstra.com/LandingPage/'} title="Go to Home">⌂</button>
        <div style={{ width: '100%', height: 1, background: 'var(--border-dim)', margin: '2px 0' }} />
        {/* Reset view — re-centers and re-zooms */}
        <button className="map-btn" onClick={handleResetView} title="Reset view">↻</button>
        <div style={{ width: '100%', height: 1, background: 'var(--border-dim)', margin: '2px 0' }} />
        {/* Schedule button — opens sprinkler schedule image (hidden on mobile, shown in top toolbar instead) */}
        {!isMobile && <button className="map-btn" onClick={onScheduleClick} title="Sprinkler Schedule">🗓</button>}
        <div style={{ width: '100%', height: 1, background: 'var(--border-dim)', margin: '2px 0' }} />
        <button className="map-btn" onClick={() => mapRef.current?.zoomIn(0.5)} title="Zoom in">+</button>
        <span className="map-zoom-label" style={{ textAlign: 'center', fontSize: 10, color: 'var(--text-dim)', width: '100%' }}>
          {zoom}×
        </span>
        <button className="map-btn" onClick={() => mapRef.current?.zoomOut(0.5)} title="Zoom out">−</button>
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
        {Gv.build} | Zoom {zoom}
      </div>
    </div>
  );
}