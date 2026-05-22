// Sprinkler Designer 2 - Version & App Configuration
// Format: MM/DD/YY HH:MM Docker

const Gv = {
  build: '05/22/26 12:32 Docker',
  // Default center: 2071 Rio Nuevo Drive, North Fort Myers, FL 33917
  defaultCenter: { lat: 26.76765, lng: -81.92143 },
  defaultZoom: 21,
  defaultBearing: 15,  // rotations adjusted for property orientation
  maxZoom: 28,         // Allow deep zoom for precise placement (blocky but usable)
  minZoom: 15,
  // API base URL for cross-device sync
  apiBase: '',  // Empty = same origin (proxied by nginx)
  defaultAddress: '2071 Rio Nuevo Drive, North Fort Myers, FL 33917',
  // Feet to meters conversion for Leaflet (1 ft = 0.3048 m)
  ftToM: 0.3048,
};

export default Gv;