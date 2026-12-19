// Ridgeline Rescue — shared constants. One job: every number the game tunes lives here.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const DT = 1 / 60;

// Flight model (metres, seconds, degrees).
export const MIN_SPEED = 21; // m/s — below this the plane stalls and sinks
export const MAX_SPEED = 58; // m/s at full throttle
export const BASE_SPEED = 16; // m/s at idle throttle
export const MAX_PITCH_UP = 12;
export const MAX_PITCH_DOWN = -9;
export const MAX_BANK = 32;
export const TURN_RATE = 0.0075; // heading rad/s per rad of bank per m/s of speed
export const FUEL_MAX = 100;
export const FUEL_DRAIN_IDLE = 0.22; // per second
export const FUEL_DRAIN_FULL = 0.55; // per second at full throttle
export const TIME_LIMIT = 300; // seconds on the clock at the start of a run
export const LIVES = 3;
export const CRATES_PER_LOAD = 2;

// Scoring.
export const RING_POINTS = 100;
export const RING_TIME_BONUS = 5; // seconds
export const ZONE_POINTS = 250;
export const LANDING_POINTS = 150;

// World layout (metres along the valley).
export const VALLEY_LENGTH = 12500;
export const VALLEY_HALF_WIDTH = 170; // flat valley floor; ridges rise beyond this
export const STRIP_Z = [0, 4000, 8000, 12000];
export const STRIP_HALF_LEN = 160;
export const STRIP_HALF_W = 13;
export const ZONE_Z = [1500, 3000, 5500, 7000, 9500, 11000];
export const ZONE_RADIUS = 28;
export const RING_Z = [800, 2200, 3600, 4700, 6200, 7800, 8800, 10200, 11500, 11850];
export const RING_RADIUS = 16;

// Colours — one dawn palette, used by every draw call.
export const PALETTE = {
  skyTop: '#1c2340',
  skyMid: '#5a4a7a',
  skyLow: '#e8824a',
  sun: '#ffd98a',
  ridgeFar: '#4a3f66',
  ridgeMid: '#5d4a55',
  ridgeNear: '#3d4a33',
  snow: '#f2eef7',
  groundFar: '#6d7a4a',
  groundNear: '#4c5a2e',
  river: '#7fb3d9',
  pine: '#1e3a1e',
  pineLight: '#2e5a26',
  rock: '#8a8578',
  strip: '#8a6f4d',
  stripEdge: '#f5f0e0',
  ring: '#ffd23e',
  ringGlow: '#ff9d00',
  zone: '#ff6b35',
  smoke: '#cfc8bd',
  planeRed: '#c0392b',
  planeWhite: '#f5f2e8',
  planeDark: '#2c2c34',
  hudBg: 'rgba(10, 14, 28, 0.72)',
  hudText: '#f5f2e8',
  hudAccent: '#ffd23e',
  hudWarn: '#ff6b35',
};
