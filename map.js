// Ultra-Sharp Vector Official Leonida Map (Read-Only)
// Renders official game vector geometry (gamemap.bin.gz + world.bin.gz) at native HiDPI resolution.
// Sharp at ANY zoom level, synced with PS5 save progress, fullscreen mode, place search & distance calc.
// Derived from Save Garage's GPL-3.0 vector map format (Copyright 2026 NotHGM).

window.LeonidaMap = (() => {
  const CHECKED_KEY = 'gta6-tracker-map-checked-v1';
  const NOTES_KEY = 'gta6-tracker-map-notes-v1';
  const THEME_KEY = 'gta6-tracker-map-theme-v2';
  const SPOTS_KEY = 'leonida-custom-spots-v1';

  let pinNotes = {};
  try { pinNotes = JSON.parse(localStorage.getItem(NOTES_KEY) || '{}') || {}; } catch (_) { pinNotes = {}; }
  function savePinNotes() {
    try { localStorage.setItem(NOTES_KEY, JSON.stringify(pinNotes)); } catch (_) {}
  }

  let customSpots = [];
  try { customSpots = JSON.parse(localStorage.getItem(SPOTS_KEY) || '[]'); if (!Array.isArray(customSpots)) customSpots = []; } catch (_) { customSpots = []; }
  function saveCustomSpots() {
    try { localStorage.setItem(SPOTS_KEY, JSON.stringify(customSpots)); } catch (_) {}
  }

  const GM_KIND = { depth: 1, land: 10, sand: 11, wild: 12, park: 13, building: 20 };
  const MM_KIND = {
    shallow1: 1, shallow2: 2, water: 3, rural: 4, farm: 5, wetland: 6, town: 7,
    sand: 8, park: 9, river: 10, runway: 11,
    minor: 20, street: 21, main: 22, motorway: 23, rail: 24, building: 30,
  };
  const MM_AREAS = ['shallow1', 'shallow2', 'water', 'rural', 'farm', 'wetland', 'town', 'sand', 'park', 'river', 'runway'];
  const MM_ROADS = ['minor', 'street', 'main', 'motorway'];
  const ROAD_KINDS = ['motorway', 'main', 'street', 'minor', 'rail', 'track'];
  const ROAD_ORDER = ['track', 'rail', 'minor', 'street', 'main', 'motorway'];
  const PAD = 24;

  // Authentic GTA VI PS5 Pause-Menu Map Palette (0.25m official minimap.bin vectors + 2.5D height-shaded buildings)
  const MM_PAL_PS5 = {
    sea: '#66a9cf',
    area: {
      shallow1: '#7ebde0',
      shallow2: '#98d1ec',
      water: '#86c2e2',
      rural: '#e7ebd9',
      farm: '#ecead6',
      wetland: '#d6e5cc',
      town: '#efede6',
      sand: '#f5e7c4',
      park: '#bee0b4',
      river: '#8ec7e4',
      runway: '#d6d1c5',
    },
    bldLow: '#dcd5c8',
    bldMid: '#cfd6e0',
    bldTall: '#bcc8db',
    bldEdge: '#9faec2',
    bldShadow: 'rgba(15, 23, 42, 0.19)',
    rail: '#9b958b',
    border: 'rgba(15, 23, 42, 0.22)',
    road: {
      minor:    { w: 4.0, fill: '#ffffff', edge: '#ddd7cb', px: 0.7, far: 5.0 },
      street:   { w: 6.2, fill: '#ffffff', edge: '#cfc8ba', px: 1.0, far: 11.5 },
      main:     { w: 9.2, fill: '#fff5d1', edge: '#dcc282', px: 1.45, far: 34.0 },
      motorway: { w: 11.0, fill: '#fabf5e', edge: '#c9862d', px: 2.15, far: Infinity },
    },
    labelCounty: 'rgba(15, 23, 42, 0.56)',
    labelCountyStroke: 'rgba(255, 255, 255, 0.85)',
    labelTown: '#0f172a',
    labelTownStroke: 'rgba(255, 255, 255, 0.95)',
    labelArea: '#1e293b',
    labelAreaStroke: 'rgba(255, 255, 255, 0.90)',
  };

  // Sleek Vice-Night PS5 Dark Map Palette (high-contrast roads & glowing 2.5D skyline)
  const MM_PAL_NIGHT = {
    sea: '#081322',
    area: {
      shallow1: '#0c1b31',
      shallow2: '#112542',
      water: '#0e1f38',
      rural: '#181f2b',
      farm: '#1b212d',
      wetland: '#152524',
      town: '#1d2433',
      sand: '#272b38',
      park: '#172e26',
      river: '#122947',
      runway: '#293040',
    },
    bldLow: '#2b3447',
    bldMid: '#354159',
    bldTall: '#435374',
    bldEdge: '#56688e',
    bldShadow: 'rgba(2, 6, 15, 0.50)',
    rail: '#5b647a',
    border: 'rgba(148, 163, 184, 0.24)',
    road: {
      minor:    { w: 4.0, fill: '#313b50', edge: '#141925', px: 0.7, far: 5.0 },
      street:   { w: 6.2, fill: '#414e6b', edge: '#121722', px: 1.0, far: 11.5 },
      main:     { w: 9.2, fill: '#5b6c92', edge: '#111622', px: 1.45, far: 34.0 },
      motorway: { w: 11.0, fill: '#dda14a', edge: '#472e0d', px: 2.15, far: Infinity },
    },
    labelCounty: 'rgba(226, 232, 240, 0.50)',
    labelCountyStroke: 'rgba(6, 10, 18, 0.90)',
    labelTown: '#f8fafc',
    labelTownStroke: 'rgba(6, 10, 18, 0.96)',
    labelArea: '#bae6fd',
    labelAreaStroke: 'rgba(6, 10, 18, 0.92)',
  };

  // Satellite overlay palette (crisp PS5 roads & subtle building outlines over real land.webp relief)
  const MM_PAL_SAT = {
    sea: '#0c2338',
    bldLow: 'rgba(226, 232, 240, 0.24)',
    bldMid: 'rgba(241, 245, 249, 0.34)',
    bldTall: 'rgba(255, 255, 255, 0.44)',
    bldEdge: 'rgba(15, 23, 42, 0.65)',
    bldShadow: 'rgba(0, 0, 0, 0.32)',
    rail: 'rgba(180, 190, 204, 0.78)',
    border: 'rgba(255, 255, 255, 0.32)',
    road: {
      minor:    { w: 3.8, fill: 'rgba(248, 250, 252, 0.72)', edge: 'rgba(15, 23, 42, 0.40)', px: 0.65, far: 4.5 },
      street:   { w: 5.8, fill: 'rgba(255, 255, 255, 0.85)', edge: 'rgba(15, 23, 42, 0.55)', px: 0.95, far: 10.5 },
      main:     { w: 8.6, fill: 'rgba(255, 248, 214, 0.92)', edge: 'rgba(30, 25, 15, 0.65)', px: 1.35, far: 32.0 },
      motorway: { w: 10.6, fill: '#f9c765', edge: '#614111', px: 2.05, far: Infinity },
    },
    labelCounty: 'rgba(241, 245, 249, 0.72)',
    labelCountyStroke: 'rgba(6, 10, 18, 0.90)',
    labelTown: '#ffffff',
    labelTownStroke: 'rgba(6, 10, 18, 0.96)',
    labelArea: '#e0f2fe',
    labelAreaStroke: 'rgba(6, 10, 18, 0.92)',
  };

  const PAL_LIGHT = {
    deep: '#246f8f',
    depth: ['#287898', '#2e83a3', '#358faf', '#3d9bb9', '#46a7c3', '#51b4cd', '#60c2d7'],
    land: '#d5d9de',
    sand: '#e2decb',
    wild: '#c6d4c2',
    park: '#6eb389',
    block: '#a3b5cb',
    blockEdge: '#7f95b0',
    border: 'rgba(15, 23, 42, 0.28)',
    labelCounty: 'rgba(15, 23, 42, 0.58)',
    labelCountyStroke: 'rgba(255, 255, 255, 0.78)',
    labelTown: '#0f172a',
    labelTownStroke: 'rgba(255, 255, 255, 0.94)',
    labelArea: '#1e293b',
    labelAreaStroke: 'rgba(255, 255, 255, 0.88)',
  };

  const PAL_DARK = {
    deep: '#0a1424',
    depth: ['#0c182b', '#0e1d33', '#11223b', '#142844', '#172e4d', '#1b3557', '#203e64'],
    land: '#1e2432',
    sand: '#2a2f3a',
    wild: '#1c2b26',
    park: '#203b2e',
    block: '#2c3547',
    blockEdge: '#3d4961',
    border: 'rgba(148, 163, 184, 0.25)',
    labelCounty: 'rgba(226, 232, 240, 0.45)',
    labelCountyStroke: 'rgba(9, 11, 18, 0.85)',
    labelTown: '#f8fafc',
    labelTownStroke: 'rgba(9, 11, 18, 0.95)',
    labelArea: '#bae6fd',
    labelAreaStroke: 'rgba(9, 11, 18, 0.9)',
    roads: {
      track: { fill: '#3d4554' },
      rail: { fill: '#576075' },
      minor: { fill: '#343c4d', edge: null },
      street: { fill: '#434d63', edge: '#151924' },
      main: { fill: '#5a6682', edge: '#121621' },
      motorway: { fill: '#b89448', edge: '#2a2315' },
    },
  };

  const RS = {
    track: { w: 3, px: 0.9, fill: '#e3ddc9', far: 5, dash: [6, 5] },
    rail: { w: 2.5, px: 1.0, fill: '#8e96a3', far: 24, dash: [9, 5] },
    minor: { w: 5, px: 1.0, fill: '#eef1f4', edge: '#b6bec8', far: 4.5 },
    street: { w: 7, px: 1.25, fill: '#f6f7f9', edge: '#aeb7c2', far: 11 },
    main: { w: 10, px: 1.6, fill: '#ffffff', edge: '#9aa5b2', far: 32 },
    motorway: { w: 12.5, px: 2.3, fill: '#f3e49c', edge: '#b39f59', far: Infinity },
  };

  const M = {
    loaded: false,
    loading: false,
    leonida: null,
    world: null,
    game: null,
    minimap: null,     // Official 0.25m PS5 pause-map vector geometry (minimap.bin.gz)
    places: null,
    meta: { groupsFr: {}, catsFr: {} },
    catsById: {},
    searchIndex: [], // named places for instant map search
    enabled: new Set(['cards', 'operations', 'banks', 'stunt-jumps', 'under-bridges', 'knife-flights', 'hoops', 'doubloons']),
    checked: new Set(),
    hideChecked: false,
    statusFilter: 'all', // 'all' | 'todo' | 'done'
    cardTeamFilter: 'all', // 'all' | 'recommended15' | '<teamName>'
    showLabels: true,
    fullscreen: false,
    theme: localStorage.getItem(THEME_KEY) || 'ps5',
    catSearch: '',
    groupOpenState: {}, // preserves every <details> open/closed state in Calques & Lieux
    selectedPin: null,
    hoveredPin: null,
    playerPos: null,
    mapSync: {},
    pinCache: {},      // pre-indexed pins per category (0 string ops in draw loop!)
    catStatsCache: {}, // O(1) stats per category
    baseCanvas: null,  // offscreen vector base-map cache (120 FPS hover & click!)
    baseCtx: null,
    lastCamKey: '',
    route: [],         // optimized multi-stop route [{key, title, x, y, ...}]
    routeDistM: 0,
    customPin: null,   // right-click personal waypoint {x, y}
    showHeatmap: false, // hot-zone density overlay for unfinished objectives
    radiusFilter: 0,    // 0 = all | 500 | 1000 | 2000 metres around player
    clusterMode: true,  // smart pin clustering when zoomed out
    visibleClusters: [],
    rulerMode: false,   // M key: click 2 points to measure distance & travel time
    rulerPts: [],       // [{x, y}, {x, y}]
    cx: -3400,
    cy: 700,
    mpp: 22,
    initializedView: false,
    canvas: null,
    ctx: null,
    dragging: false,
    dragMoved: false,
    dragStartX: 0,
    dragStartY: 0,
    startCx: 0,
    startCy: 0,
    visiblePins: [],
    saveDoneActiveCount: 0,
    rafPending: false,
    keyBound: false,
  };

  try {
    const saved = JSON.parse(localStorage.getItem(CHECKED_KEY) || '[]');
    if (Array.isArray(saved)) saved.forEach(id => M.checked.add(id));
  } catch (_) {}

  function saveChecked() {
    try { localStorage.setItem(CHECKED_KEY, JSON.stringify([...M.checked])); } catch (_) {}
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function normName(s) {
    return String(s || '').toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ').trim();
  }

  function normCard(s) {
    return String(s || '')
      .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s*[-–(]\s*standard\s*\)?\s*$/, '')
      .replace(/deep red/g, 'red')
      .replace(/navy blue/g, 'blue')
      .replace(/dark blue/g, 'blue')
      .replace(/light blue/g, 'teal')
      .replace(/dusty pink/g, 'pink')
      .replace(/bright orange/g, 'orange')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function pinKey(catId, idx, pid) {
    return `${catId}:${pid || idx}`;
  }

  function getSavePinInfo(catId, rawTitle, idx) {
    // 1. Exact save-key lookup via places.json['pts'][catId]['k'] (stunts, bridges, knife, hoops, doubloons)
    const byKeyCat = M.mapSync?._byKey?.[catId];
    if (byKeyCat && idx != null) {
      const kMap = M.places?.pts?.[catId]?.k;
      if (kMap && kMap[String(idx)] != null) {
        const kv = String(kMap[String(idx)]).toLowerCase();
        if (byKeyCat[kv]) return byKeyCat[kv];
      }
    }
    // 2. Normalized name lookup (480 collectible cards, operations, gyms, robberies, minigolf)
    const table = M.mapSync?.[catId];
    if (!table || !rawTitle) return null;
    if (catId === 'cards') {
      return table[normCard(rawTitle)] || null;
    }
    return table[normName(rawTitle)] || null;
  }

  function rebuildPinCache() {
    M.pinCache = {};
    M.catStatsCache = {};
    const ptsMap = M.places?.pts || {};
    for (const cat of (M.places?.cats || [])) {
      const catId = cat.id;
      const data = ptsMap[catId];
      if (!data || !Array.isArray(data.p)) continue;
      const coords = data.p;
      const ids = data.id || [];
      const titles = data.t || {};
      const count = Math.floor(coords.length / 3);
      const catName = M.meta.catsFr[catId] || cat.name || catId;
      const color = cat.color || '#38e8ff';
      const hasSync = Boolean(M.mapSync?._byKey?.[catId] || M.mapSync?.[catId]);
      const arr = new Array(count);
      let saveDoneCnt = 0;
      for (let i = 0; i < count; i++) {
        const key = pinKey(catId, i, ids[i]);
        const rawTitle = titles[String(i)] || '';
        const saveInfo = hasSync ? getSavePinInfo(catId, rawTitle, i) : null;
        const saveDone = saveInfo?.status === 'done';
        if (saveDone) saveDoneCnt++;
        arr[i] = {
          key, catId, catName, color, i,
          title: rawTitle || `${catName} #${i + 1}`,
          x: coords[i * 3], y: coords[i * 3 + 1], z: coords[i * 3 + 2],
          saveInfo,
          saveDone,
          savePartial: saveInfo?.status === 'partial',
        };
      }
      M.pinCache[catId] = arr;
      M.catStatsCache[catId] = { total: count, saveDone: saveDoneCnt, synced: hasSync };
    }
  }

  function distFromPlayer(x, y) {
    if (!M.playerPos || !Number.isFinite(M.playerPos.x)) return '';
    const dx = x - M.playerPos.x;
    const dy = y - M.playerPos.y;
    const d = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    const dirs = ['à l’est', 'au nord-est', 'au nord', 'au nord-ouest', 'à l’ouest', 'au sud-ouest', 'au sud', 'au sud-est'];
    const dir = dirs[Math.round(((angle + 360) % 360) / 45) % 8];
    const distStr = d >= 1000 ? `${(d / 1000).toFixed(2).replace('.', ',')} km` : `${Math.round(d)} m`;
    const who = M.playerPos.character ? M.playerPos.character.charAt(0).toUpperCase() + M.playerPos.character.slice(1) : 'toi';
    return `À ${distStr} ${dir} de ${who}`;
  }

  async function gunzip(buf) {
    const b = new Uint8Array(buf);
    if (b[0] !== 0x1f || b[1] !== 0x8b) return buf;
    return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }

  function magic(buf, m) {
    return String.fromCharCode(...new Uint8Array(buf, 0, 4)) === m;
  }

  function parseWorld(buf) {
    if (!magic(buf, 'SGWD')) throw new Error('world: not SGWD');
    const dv = new DataView(buf);
    if (dv.getUint16(4, true) !== 2) throw new Error('world: not version 2');
    let o = 6;
    const tw = dv.getUint16(o, true), th = dv.getUint16(o + 2, true);
    o += 16 + 2 * tw * th;
    const lines = dims => {
      const ox = dv.getInt32(o, true), oy = dv.getInt32(o + 4, true), n = dv.getUint32(o + 8, true);
      o += 12;
      const counts = [];
      for (let k = 0; k < n; k++) counts.push(dv.getUint16(o + 2 * k, true));
      o += 2 * n;
      const out = [];
      for (const m of counts) {
        let x = ox, y = oy;
        const pts = new Float64Array(dims * m);
        for (let k = 0; k < m; k++) {
          x += dv.getInt16(o, true); y += dv.getInt16(o + 2, true); o += 4;
          pts[dims * k] = x; pts[dims * k + 1] = y;
          if (dims === 3) { pts[dims * k + 2] = dv.getInt16(o, true) / 10; o += 2; }
        }
        out.push(pts);
      }
      return out;
    };
    const coast = lines(2);
    const roads = {};
    const nl = dv.getUint8(o); o += 1;
    for (let k = 0; k < nl; k++) {
      const kind = dv.getUint8(o); o += 1;
      roads[ROAD_KINDS[kind] || ('k' + kind)] = lines(3);
    }
    const borders = lines(2);
    return { coast, roads, borders };
  }

  function parseGameMap(buf) {
    if (!magic(buf, 'SGGM')) throw new Error('game map: not SGGM');
    const dv = new DataView(buf);
    if (dv.getUint16(4, true) !== 1) throw new Error('game map: not version 1');
    const xMin = dv.getInt32(6, true), yMax = dv.getInt32(10, true), cm = dv.getUint16(14, true), nl = dv.getUint8(16);
    let o = 17;
    const layers = [];
    for (let l = 0; l < nl; l++) {
      const kind = dv.getUint8(o), nch = dv.getUint32(o + 1, true);
      o += 5;
      const chunks = [];
      for (let c = 0; c < nch; c++) {
        const cr = dv.getUint16(o, true), cc = dv.getUint16(o + 2, true), ns = dv.getUint32(o + 4, true);
        o += 8;
        const per = [];
        for (let k = 0; k < ns; k++) per.push(dv.getUint16(o + 2 * k, true));
        o += 2 * ns;
        const nr = per.reduce((a, b) => a + b, 0);
        const counts = [];
        for (let k = 0; k < nr; k++) counts.push(dv.getUint16(o + 2 * k, true));
        o += 2 * nr;
        let x = xMin + cc * cm, y = yMax - cr * cm, ri = 0;
        const box = [Infinity, Infinity, -Infinity, -Infinity], shapes = [];
        for (const n of per) {
          const rings = [];
          for (let k = 0; k < n; k++, ri++) {
            const m = counts[ri], p = new Float32Array(2 * m);
            for (let j = 0; j < m; j++) {
              x += dv.getInt16(o, true); y += dv.getInt16(o + 2, true); o += 4;
              p[2 * j] = x; p[2 * j + 1] = y;
              if (x < box[0]) box[0] = x; if (x > box[2]) box[2] = x;
              if (y < box[1]) box[1] = y; if (y > box[3]) box[3] = y;
            }
            rings.push(p);
          }
          shapes.push(rings);
        }
        chunks.push({ cr, cc, box, shapes, path: null });
      }
      layers.push({ kind, chunks });
    }
    return { xMin, yMax, chunkM: cm, layers };
  }

  function grow(b, x, y) {
    if (x < b[0]) b[0] = x; if (x > b[2]) b[2] = x;
    if (y < b[1]) b[1] = y; if (y > b[3]) b[3] = y;
  }
  const hits = (b, q, m = 0) => b[0] - m <= q[2] && b[2] + m >= q[0] && b[1] - m <= q[3] && b[3] + m >= q[1];

  function prepareRoads(G, world) {
    const cm = G.chunkM;
    const key = (x, y) => Math.floor((G.yMax - y) / cm) * 4096 + Math.floor((x - G.xMin) / cm);
    G.roads = {};
    for (const kind of ROAD_ORDER) {
      const sq = new Map();
      for (const L of (world.roads[kind] || [])) {
        const m = L.length / 3;
        let cur = null, curKey = -1;
        for (let k = 1; k < m; k++) {
          const ax = L[3 * k - 3], ay = L[3 * k - 2], bx = L[3 * k], by = L[3 * k + 1];
          const kk = key((ax + bx) / 2, (ay + by) / 2);
          if (kk !== curKey) {
            let s = sq.get(kk);
            if (!s) sq.set(kk, s = { pts: [], box: [Infinity, Infinity, -Infinity, -Infinity], path: null });
            cur = s; curKey = kk;
            s.pts.push(NaN, NaN, ax, ay);
            grow(s.box, ax, ay);
          }
          cur.pts.push(bx, by);
          grow(cur.box, bx, by);
        }
      }
      G.roads[kind] = [...sq.values()];
    }
    const bp = new Path2D();
    for (const line of (world.borders || [])) {
      if (line.length < 4) continue;
      bp.moveTo(line[0], line[1]);
      for (let j = 2; j < line.length; j += 2) bp.lineTo(line[j], line[j + 1]);
    }
    G.bordersPath = bp;
  }

  function parseMinimap(buf) {
    if (!magic(buf, 'SGMM')) throw new Error('minimap: not SGMM');
    const dv = new DataView(buf);
    if (dv.getUint16(4, true) !== 1) throw new Error('minimap: not version 1');
    const ns = dv.getUint32(6, true);
    const squares = [];
    let o = 10, total = 0;
    for (let s = 0; s < ns; s++) {
      const col = dv.getInt16(o, true), row = dv.getInt16(o + 2, true), nl = dv.getUint16(o + 4, true);
      o += 6;
      const ox = col * 1024, oy = row * 1024;
      const sq = { box: [ox, oy, ox + 1024, oy + 1024], kinds: new Map(), bld: null };
      for (let l = 0; l < nl; l++) {
        const kind = dv.getUint8(o), np = dv.getUint32(o + 1, true), isB = (kind === MM_KIND.building);
        o += 5;
        const polys = [], box = [Infinity, Infinity, -Infinity, -Infinity];
        const h = isB ? new Float32Array(np) : null;
        const base = isB ? new Float32Array(np) : null;
        for (let p = 0; p < np; p++) {
          const nr = dv.getUint8(o++), rings = [];
          for (let r = 0; r < nr; r++) {
            const m = dv.getUint16(o, true), a = new Float32Array(2 * m);
            o += 2;
            let x = ox * 4, y = oy * 4;
            for (let j = 0; j < m; j++, o += 4) {
              x += dv.getInt16(o, true);
              y += dv.getInt16(o + 2, true);
              const wx = x / 4, wy = y / 4;
              a[2 * j] = wx;
              a[2 * j + 1] = wy;
              if (wx < box[0]) box[0] = wx; if (wx > box[2]) box[2] = wx;
              if (wy < box[1]) box[1] = wy; if (wy > box[3]) box[3] = wy;
            }
            rings.push(a);
          }
          polys.push(rings);
          if (isB) {
            h[p] = dv.getUint16(o, true) / 10;
            base[p] = dv.getInt16(o + 2, true) / 10;
            o += 4;
          }
        }
        total += np;
        const layer = { polys, box, path: null };
        if (isB) sq.bld = Object.assign(layer, { h, base, tiers: null });
        else sq.kinds.set(kind, layer);
      }
      squares.push(sq);
    }
    return { n: total, squares };
  }

  function mmPolysPath(layer) {
    if (layer.path) return layer.path;
    const p = new Path2D();
    for (const rings of layer.polys) {
      for (const r of rings) {
        if (r.length < 4) continue;
        p.moveTo(r[0], r[1]);
        for (let j = 2; j < r.length; j += 2) p.lineTo(r[j], r[j + 1]);
        p.closePath();
      }
    }
    return (layer.path = p);
  }

  function mmBuildingTiers(bld) {
    if (bld.tiers) return bld.tiers;
    const low = new Path2D(), mid = new Path2D(), tall = new Path2D();
    let hasLow = false, hasMid = false, hasTall = false;
    const polys = bld.polys, hs = bld.h;
    for (let i = 0; i < polys.length; i++) {
      const h = hs ? hs[i] : 8;
      let target;
      if (h >= 34) { target = tall; hasTall = true; }
      else if (h >= 13) { target = mid; hasMid = true; }
      else { target = low; hasLow = true; }
      for (const r of polys[i]) {
        if (r.length < 4) continue;
        target.moveTo(r[0], r[1]);
        for (let j = 2; j < r.length; j += 2) target.lineTo(r[j], r[j + 1]);
        target.closePath();
      }
    }
    return (bld.tiers = {
      low: hasLow ? low : null,
      mid: hasMid ? mid : null,
      tall: hasTall ? tall : null,
    });
  }

  function getActiveMmPal() {
    if (M.theme === 'dark') return MM_PAL_NIGHT;
    if (M.theme === 'satellite') return MM_PAL_SAT;
    return MM_PAL_PS5;
  }

  function paintMinimapLayers(ctx, mm, q, one, pal, isSat, bordersPath) {
    const sq = [];
    for (let i = 0; i < mm.squares.length; i++) {
      const s = mm.squares[i];
      if (hits(s.box, q, 12)) sq.push(s);
    }

    // 1. Land, shallow sea, rivers, parks, sand, runways (skipped in Satellite so land.webp photo shines through)
    if (!isSat && pal.area) {
      for (const name of MM_AREAS) {
        const code = MM_KIND[name];
        const col = pal.area[name];
        if (!col) continue;
        ctx.fillStyle = col;
        for (let i = 0; i < sq.length; i++) {
          const L = sq[i].kinds.get(code);
          if (L && hits(L.box, q, 2)) ctx.fill(mmPolysPath(L), 'evenodd');
        }
      }
    }

    // 2. Subtle county borders when zoomed out
    if (bordersPath && one > 3) {
      ctx.strokeStyle = pal.border || 'rgba(148,163,184,0.22)';
      ctx.lineWidth = one * 1.25;
      ctx.setLineDash([one * 6, one * 6]);
      ctx.stroke(bordersPath);
      ctx.setLineDash([]);
    }

    // 3. Official 0.25m Buildings with 2.5D height-tiered roofs & PS5 cast shadows!
    if (one < 18) {
      const alpha = one > 11 ? 0.50 : (one > 7 ? 0.80 : 1.0);
      ctx.globalAlpha = alpha;
      const drawShadows = one < 4.5 && pal.bldShadow;
      const drawEdges = one < 2.8 && pal.bldEdge;
      ctx.lineWidth = Math.min(one * 0.75, 0.9);
      ctx.strokeStyle = pal.bldEdge || 'rgba(0,0,0,0.3)';

      // Cast drop-shadows for mid-rise & skyscrapers (gives instant PS5 architectural depth!)
      if (drawShadows) {
        ctx.fillStyle = pal.bldShadow;
        ctx.save();
        ctx.translate(2.2, -2.2);
        for (let i = 0; i < sq.length; i++) {
          const L = sq[i].bld;
          if (!L || !hits(L.box, q, 8)) continue;
          const tr = mmBuildingTiers(L);
          if (tr.mid) ctx.fill(tr.mid, 'nonzero');
        }
        ctx.translate(2.6, -2.6);
        for (let i = 0; i < sq.length; i++) {
          const L = sq[i].bld;
          if (!L || !hits(L.box, q, 10)) continue;
          const tr = mmBuildingTiers(L);
          if (tr.tall) ctx.fill(tr.tall, 'nonzero');
        }
        ctx.restore();
      }

      // Low / Mid / Tall building fills + crisp roof outlines
      const tierDefs = [
        ['low', pal.bldLow],
        ['mid', pal.bldMid],
        ['tall', pal.bldTall],
      ];
      for (const [tk, col] of tierDefs) {
        ctx.fillStyle = col;
        for (let i = 0; i < sq.length; i++) {
          const L = sq[i].bld;
          if (!L || !hits(L.box, q, 2)) continue;
          const p = mmBuildingTiers(L)[tk];
          if (!p) continue;
          ctx.fill(p, 'nonzero');
          if (drawEdges) ctx.stroke(p);
        }
      }
      ctx.globalAlpha = 1;
    }

    // 4. Official Real-Width PS5 Road Polygons (casing pass then fill pass so every junction & highway ramp blends seamlessly!)
    const shown = MM_ROADS.filter(k => one <= pal.road[k].far);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const pass of ['edge', 'fill']) {
      for (const k of shown) {
        const st = pal.road[k];
        const code = MM_KIND[k];
        if (pass === 'edge' && (!st.edge || (k === 'minor' && one > 2.2) || (k === 'street' && one > 5.5))) continue;
        const grow = Math.max(0, st.px * one - st.w);
        for (let i = 0; i < sq.length; i++) {
          const L = sq[i].kinds.get(code);
          if (!L || !hits(L.box, q, 14)) continue;
          const p = mmPolysPath(L);
          if (pass === 'edge') {
            ctx.strokeStyle = st.edge;
            ctx.lineWidth = Math.max(one * 1.25, 0.75) + grow;
            ctx.stroke(p);
          } else {
            ctx.fillStyle = st.fill;
            ctx.fill(p, 'nonzero');
            if (grow > 0) {
              ctx.strokeStyle = st.fill;
              ctx.lineWidth = grow;
              ctx.stroke(p);
            }
          }
        }
      }
    }

    // 5. Railways
    if (one <= 22 && pal.rail) {
      ctx.fillStyle = pal.rail;
      ctx.strokeStyle = pal.rail;
      for (let i = 0; i < sq.length; i++) {
        const L = sq[i].kinds.get(MM_KIND.rail);
        if (!L || !hits(L.box, q, 4)) continue;
        const p = mmPolysPath(L);
        ctx.fill(p, 'nonzero');
        if (one > 1.4) {
          ctx.lineWidth = Math.min(one * 0.85, 2.8);
          ctx.stroke(p);
        }
      }
    }
  }

  function areaPath(c) {
    if (c.path) return c.path;
    const p = new Path2D();
    for (const s of c.shapes) for (const r of s) {
      p.moveTo(r[0], r[1]);
      for (let j = 2; j < r.length; j += 2) p.lineTo(r[j], r[j + 1]);
      p.closePath();
    }
    return (c.path = p);
  }

  function roadPath(s) {
    if (s.path) return s.path;
    const p = new Path2D(), a = s.pts;
    for (let j = 0; j < a.length; j += 2) {
      if (Number.isNaN(a[j])) { p.moveTo(a[j + 2], a[j + 3]); j += 2; }
      else p.lineTo(a[j], a[j + 1]);
    }
    return (s.path = p);
  }

  function buildSearchIndex() {
    M.searchIndex = [];
    const ptsMap = M.places?.pts || {};
    for (const [catId, data] of Object.entries(ptsMap)) {
      const cat = M.catsById[catId];
      if (!cat || cat.group === 'spawns' || !data?.t) continue;
      const coords = data.p || [];
      const ids = data.id || [];
      const catName = M.meta.catsFr[catId] || cat.name || catId;
      for (const [idxStr, title] of Object.entries(data.t)) {
        const i = Number(idxStr);
        if (!title || i * 3 + 2 >= coords.length) continue;
        M.searchIndex.push({
          catId,
          catName,
          color: cat.color || '#38e8ff',
          key: pinKey(catId, i, ids[i]),
          title,
          titleLow: title.toLowerCase(),
          x: coords[i * 3],
          y: coords[i * 3 + 1],
          z: coords[i * 3 + 2],
        });
      }
    }
  }

  async function ensureLoaded() {
    if (M.loaded) return;
    if (M.loading) {
      while (M.loading) await new Promise(r => setTimeout(r, 40));
      return;
    }
    M.loading = true;
    try {
      const [leoRes, placesRes, metaRes, gmRes, wdRes, mmRes] = await Promise.all([
        fetch('/map/leonida.json'),
        fetch('/map/places.json'),
        fetch('/api/map-meta'),
        fetch('/map/gamemap.bin.gz'),
        fetch('/map/world.bin.gz'),
        fetch('/map/minimap.bin.gz').catch(() => null),
      ]);
      M.leonida = await leoRes.json();
      M.places = await placesRes.json();
      M.meta = await metaRes.json();
      M.catsById = {};
      for (const c of (M.places.cats || [])) M.catsById[c.id] = c;
      buildSearchIndex();

      const [gmBuf, wdBuf, mmBuf] = await Promise.all([
        gmRes.arrayBuffer().then(gunzip),
        wdRes.arrayBuffer().then(gunzip),
        mmRes && mmRes.ok ? mmRes.arrayBuffer().then(gunzip).catch(() => null) : Promise.resolve(null),
      ]);
      M.world = parseWorld(wdBuf);
      M.game = parseGameMap(gmBuf);
      prepareRoads(M.game, M.world);
      if (mmBuf) {
        try { M.minimap = parseMinimap(mmBuf); } catch (e) { console.warn('minimap parse failed:', e); M.minimap = null; }
      }
      // Preload real Leonida satellite/relief raster texture for Satellite mode
      if (!M.landImg) {
        const img = new Image();
        img.onload = () => { M.lastCamKey = ''; scheduleDraw(); };
        img.src = '/map/land.webp';
        M.landImg = img;
      }
      M.loaded = true;
    } finally {
      M.loading = false;
    }
  }

  function worldToScreen(x, y) {
    const w = M.canvas?.clientWidth || 800;
    const h = M.canvas?.clientHeight || 640;
    return [w / 2 + (x - M.cx) / M.mpp, h / 2 - (y - M.cy) / M.mpp];
  }

  function screenToWorld(sx, sy) {
    const w = M.canvas?.clientWidth || 800;
    const h = M.canvas?.clientHeight || 640;
    return [M.cx + (sx - w / 2) * M.mpp, M.cy - (sy - h / 2) * M.mpp];
  }

  function fitView() {
    if (!M.canvas || !M.leonida) return;
    const w = M.canvas.clientWidth || 800;
    const h = M.canvas.clientHeight || 640;
    const g = M.leonida.ground;
    const spanX = g.xMax - g.xMin;
    const spanY = g.yMax - g.yMin;
    M.cx = (g.xMin + g.xMax) / 2;
    M.cy = (g.yMin + g.yMax) / 2;
    M.mpp = Math.max(spanX / w, spanY / h) * 1.04;
    M.initializedView = true;
    scheduleDraw();
  }

  function centerOn(x, y, targetMpp = 1.6) {
    M.cx = x;
    M.cy = y;
    M.mpp = Math.min(M.mpp, targetMpp);
    scheduleDraw();
  }

  function zoomBy(factor, mx, my) {
    if (!M.canvas) return;
    const w = M.canvas.clientWidth || 800;
    const h = M.canvas.clientHeight || 640;
    const px = mx != null ? mx : w / 2;
    const py = my != null ? my : h / 2;
    const [wx, wy] = screenToWorld(px, py);
    M.mpp = Math.min(38, Math.max(0.28, M.mpp / factor));
    M.cx = wx - (px - w / 2) * M.mpp;
    M.cy = wy + (py - h / 2) * M.mpp;
    scheduleDraw();
  }

  function scheduleDraw() {
    if (M.rafPending) return;
    M.rafPending = true;
    requestAnimationFrame(() => {
      M.rafPending = false;
      draw();
    });
  }

  function updateHideLabel() {
    const hideLbl = document.querySelector('#map-hide-checked + span');
    if (hideLbl) {
      hideLbl.textContent = `Masquer déjà faits (${M.saveDoneActiveCount} save + ${M.checked.size} cochés)`;
    }
  }

  function pinMatchesCardFilter(p) {
    if (p.catId !== 'cards' || M.cardTeamFilter === 'all') return true;
    const team = p.saveInfo?.team || '';
    if (M.cardTeamFilter === 'recommended15') {
      return window.LeonidaProTips ? window.LeonidaProTips.classifyCardSet(team, team) !== 'skip' : true;
    }
    return team === M.cardTeamFilter;
  }

  function categoryStats(catId) {
    const cached = M.catStatsCache[catId];
    const arr = M.pinCache[catId];
    if (!cached || !arr) return { total: 0, done: 0, synced: false };
    let done = cached.saveDone;
    if (M.checked.size > 0) {
      for (let i = 0; i < arr.length; i++) {
        if (!arr[i].saveDone && M.checked.has(arr[i].key)) done++;
      }
    }
    return { total: cached.total, done, synced: cached.synced };
  }

  function draw() {
    if (!M.canvas || !M.ctx || !M.loaded || !M.game) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = M.canvas.clientWidth || 800;
    const h = M.canvas.clientHeight || 640;
    const cw = Math.round(w * dpr);
    const ch = Math.round(h * dpr);
    if (M.canvas.width !== cw || M.canvas.height !== ch) {
      M.canvas.width = cw;
      M.canvas.height = ch;
    }

    if (!M.baseCanvas) {
      M.baseCanvas = document.createElement('canvas');
      M.baseCtx = M.baseCanvas.getContext('2d');
    }
    const camKey = `${cw}x${ch}|${M.cx.toFixed(3)}|${M.cy.toFixed(3)}|${M.mpp.toFixed(5)}|${M.theme}|${M.showLabels}`;
    const one = M.mpp;

    if (camKey !== M.lastCamKey) {
      M.lastCamKey = camKey;
      if (M.baseCanvas.width !== cw || M.baseCanvas.height !== ch) {
        M.baseCanvas.width = cw;
        M.baseCanvas.height = ch;
      }
      const ctx = M.baseCtx;
      const isSat = M.theme === 'satellite';
      const mmPal = getActiveMmPal();
      const PAL = (M.theme === 'light' || M.theme === 'ps5') ? PAL_LIGHT : PAL_DARK;
      const labelPal = M.minimap ? mmPal : PAL;
      const G = M.game;
      const x0 = M.cx - (w / 2) * M.mpp;
      const y1 = M.cy + (h / 2) * M.mpp;
      const mppCanvas = M.mpp / dpr;
      const q = [x0, y1 - h * M.mpp, x0 + w * M.mpp, y1];

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = M.minimap ? mmPal.sea : (isSat ? '#0c2338' : PAL.deep);
      ctx.fillRect(0, 0, cw, ch);

      if (isSat && M.landImg && M.landImg.complete && M.landImg.naturalWidth && (M.leonida?.land || M.leonida?.ground)) {
        const gr = M.leonida.land || M.leonida.ground;
        const sx0 = (gr.xMin - x0) / mppCanvas;
        const sy0 = (y1 - gr.yMax) / mppCanvas;
        const sw = (gr.xMax - gr.xMin) / mppCanvas;
        const sh = (gr.yMax - gr.yMin) / mppCanvas;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(M.landImg, sx0, sy0, sw, sh);
      }

      ctx.setTransform(1 / mppCanvas, 0, 0, -1 / mppCanvas, -x0 / mppCanvas, y1 / mppCanvas);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      if (M.minimap) {
        paintMinimapLayers(ctx, M.minimap, q, one, mmPal, isSat, G.bordersPath);
      } else {
        for (const L of G.layers) {
          if (L.kind >= GM_KIND.building) {
            if (L.kind !== GM_KIND.building || one > 28) continue;
            ctx.fillStyle = isSat ? 'rgba(226, 232, 240, 0.36)' : PAL.block;
            ctx.strokeStyle = isSat ? 'rgba(15, 23, 42, 0.65)' : PAL.blockEdge;
            ctx.lineWidth = Math.min(one * 0.85, 1.3);
            for (const c of L.chunks) {
              if (hits(c.box, q, 2)) {
                const p = areaPath(c);
                ctx.fill(p, 'evenodd');
                if (one < 3.5) ctx.stroke(p);
              }
            }
            continue;
          }
          if (isSat) continue;
          ctx.fillStyle = L.kind < GM_KIND.land
            ? (PAL.depth[L.kind - GM_KIND.depth] || PAL.deep)
            : ({ [GM_KIND.land]: PAL.land, [GM_KIND.sand]: PAL.sand, [GM_KIND.wild]: PAL.wild, [GM_KIND.park]: PAL.park }[L.kind] || PAL.land);
          for (const c of L.chunks) {
            if (hits(c.box, q, PAD)) ctx.fill(areaPath(c), 'evenodd');
          }
        }

        if (G.bordersPath && one > 2.5) {
          ctx.strokeStyle = PAL.border;
          ctx.lineWidth = one * 1.4;
          ctx.setLineDash([one * 6, one * 6]);
          ctx.stroke(G.bordersPath);
          ctx.setLineDash([]);
        }

        const shown = ROAD_ORDER.filter(k => one <= RS[k].far && G.roads[k]?.length);
        for (const pass of ['edge', 'fill']) {
          for (const k of shown) {
            const st = PAL.roads ? { ...RS[k], ...PAL.roads[k] } : RS[k];
            if (pass === 'edge' && !st.edge) continue;
            const wFill = Math.max(st.w, st.px * one);
            const wEdge = wFill + Math.max(2.2, 1.35 * one);
            ctx.lineWidth = pass === 'edge' ? wEdge : wFill;
            ctx.strokeStyle = pass === 'edge' ? st.edge : st.fill;
            ctx.setLineDash(st.dash && pass === 'fill' ? st.dash.map(v => v * Math.max(one, 1)) : []);
            ctx.lineCap = st.dash ? 'butt' : 'round';
            for (const s of G.roads[k]) {
              if (hits(s.box, q, 24)) ctx.stroke(roadPath(s));
            }
          }
        }
      }
      ctx.setLineDash([]);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Place names (crisp PS5 typography)
      if (M.showLabels && Array.isArray(M.leonida?.places)) {
        const taken = [];
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const rank = { town: 0, county: 1, area: 2 };
        const sorted = [...M.leonida.places].sort((a, b) => (rank[a.kind] ?? 3) - (rank[b.kind] ?? 3));

        for (const pl of sorted) {
          if (pl.kind === 'county' && one < 6) continue;
          if (pl.kind === 'town' && (one > 36 || one < 0.7)) continue;
          if (pl.kind === 'area' && one > 11) continue;
          const [sx, sy] = worldToScreen(pl.x, pl.y);
          if (sx < -60 || sx > w + 60 || sy < -24 || sy > h + 24) continue;

          let text = pl.name;
          if (pl.kind === 'county') {
            text = pl.name.toUpperCase();
            ctx.font = '800 13px Segoe UI, sans-serif';
            ctx.fillStyle = labelPal.labelCounty;
            ctx.strokeStyle = labelPal.labelCountyStroke;
            ctx.lineWidth = 3.2;
          } else if (pl.kind === 'town') {
            ctx.font = '800 13.5px Segoe UI, sans-serif';
            ctx.fillStyle = labelPal.labelTown;
            ctx.strokeStyle = labelPal.labelTownStroke;
            ctx.lineWidth = 3.8;
          } else {
            ctx.font = '700 11.5px Segoe UI, sans-serif';
            ctx.fillStyle = labelPal.labelArea;
            ctx.strokeStyle = labelPal.labelAreaStroke;
            ctx.lineWidth = 3.2;
          }
          const tw = ctx.measureText(text).width + 14;
          const th = 19;
          const box = [sx - tw / 2, sy - th / 2, sx + tw / 2, sy + th / 2];
          if (taken.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
          taken.push(box);
          ctx.strokeText(text, sx, sy);
          ctx.fillText(text, sx, sy);
        }
      }
    } // end baseCanvas cache rebuild

    // Blit cached static vector map in ~0.2 ms!
    const ctx = M.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(M.baseCanvas, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Optional Hot-Zone Farm Heatmap (glowing density halos on unfinished pins!)
    if (M.showHeatmap) {
      const halfW0 = w / 2, halfH0 = h / 2, invM0 = 1 / M.mpp;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const heatR = Math.max(24, Math.min(58, 220 / Math.max(2, one)));
      for (const catId of M.enabled) {
        const arr = M.pinCache[catId];
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const p = arr[i];
          if (p.saveDone || M.checked.has(p.key)) continue;
          if (!pinMatchesCardFilter(p)) continue;
          const sx = halfW0 + (p.x - M.cx) * invM0;
          const sy = halfH0 - (p.y - M.cy) * invM0;
          if (sx < -heatR || sx > w + heatR || sy < -heatR || sy > h + heatR) continue;
          const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, heatR);
          g.addColorStop(0, 'rgba(255, 95, 135, 0.20)');
          g.addColorStop(0.5, 'rgba(255, 154, 90, 0.09)');
          g.addColorStop(1, 'rgba(255, 154, 90, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(sx, sy, heatR, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // Around-Me Radar Ring (500 m / 1 km / 2 km around Jason/Lucia!)
    const hasRadar = Boolean(M.radiusFilter > 0 && M.playerPos && Number.isFinite(M.playerPos.x));
    if (hasRadar) {
      const [px, py] = worldToScreen(M.playerPos.x, M.playerPos.y);
      const radPx = M.radiusFilter / M.mpp;
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, radPx, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(56, 232, 255, 0.08)';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = 'rgba(56, 232, 255, 0.85)';
      ctx.stroke();
      ctx.setLineDash([]);
      const rTxt = M.radiusFilter >= 1000 ? `📍 Rayon ${(M.radiusFilter / 1000)} km` : `📍 Rayon ${M.radiusFilter} m`;
      ctx.font = '800 11.5px Segoe UI, sans-serif';
      const tw = ctx.measureText(rTxt).width + 14;
      ctx.fillStyle = 'rgba(9, 11, 18, 0.88)';
      ctx.fillRect(px - tw / 2, py - radPx - 22, tw, 18);
      ctx.fillStyle = '#38e8ff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(rTxt, px, py - radPx - 13);
      ctx.restore();
    }

    // Pins + Smart Clustering (pre-indexed -> 120 FPS even with 4,000+ pins!)
    M.visiblePins = [];
    M.visibleClusters = [];
    M.saveDoneActiveCount = 0;
    const pinScale = window.LeonidaSettings ? ({ small: 0.78, normal: 1, large: 1.32 }[window.LeonidaSettings.get('mapPinSize')] || 1) : 1;
    const radius = (one < 2 ? 7.5 : (one < 8 ? 6.2 : 5.0)) * pinScale;
    const halfW = w / 2, halfH = h / 2, invMpp = 1 / M.mpp;
    const filterMode = M.hideChecked ? 'todo' : M.statusFilter;
    const useClusters = Boolean(M.clusterMode && one > 6.5);
    const rawDrawList = [];

    for (const catId of M.enabled) {
      const arr = M.pinCache[catId];
      if (!arr) continue;

      for (let i = 0; i < arr.length; i++) {
        const p = arr[i];
        const manualDone = M.checked.has(p.key);
        const isDone = manualDone || p.saveDone;
        if (p.saveDone) M.saveDoneActiveCount++;

        if (filterMode === 'todo' && isDone) continue;
        if (filterMode === 'done' && !isDone) continue;
        if (!pinMatchesCardFilter(p)) continue;
        if (hasRadar && Math.hypot(p.x - M.playerPos.x, p.y - M.playerPos.y) > M.radiusFilter) continue;

        const sx = halfW + (p.x - M.cx) * invMpp;
        const sy = halfH - (p.y - M.cy) * invMpp;
        if (sx < -16 || sx > w + 16 || sy < -16 || sy > h + 16) continue;

        rawDrawList.push({ p, sx, sy, manualDone, isDone });
      }
    }

    const drawSinglePin = ({ p, sx, sy, manualDone, isDone }) => {
      const isSel = M.selectedPin && M.selectedPin.key === p.key;
      const isHov = M.hoveredPin && M.hoveredPin.key === p.key;
      const r = isSel ? radius + 3.4 : (isHov ? radius + 2.2 : (isDone ? radius * 1.05 : radius));

      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fillStyle = isDone ? '#16a34a' : (p.savePartial ? '#f59e0b' : p.color);
      ctx.fill();
      ctx.lineWidth = isSel ? 2.8 : 1.7;
      ctx.strokeStyle = isSel ? '#ffffff' : (isDone ? '#dcfce7' : (p.savePartial ? '#fef08a' : '#090b12'));
      ctx.stroke();

      if (isDone && r >= 4.2) {
        ctx.beginPath();
        ctx.moveTo(sx - r * 0.42, sy + r * 0.04);
        ctx.lineTo(sx - r * 0.10, sy + r * 0.36);
        ctx.lineTo(sx + r * 0.44, sy - r * 0.30);
        ctx.lineWidth = Math.max(1.5, r * 0.28);
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }

      M.visiblePins.push({
        key: p.key,
        catId: p.catId,
        catName: p.catName,
        color: p.color,
        title: p.title,
        x: p.x, y: p.y, z: p.z, sx, sy, r,
        checked: manualDone,
        saveInfo: p.saveInfo,
      });
    };

    if (useClusters && rawDrawList.length > 50) {
      const cellPx = 38;
      const grid = new Map();
      for (let i = 0; i < rawDrawList.length; i++) {
        const item = rawDrawList[i];
        const gk = Math.floor(item.sx / cellPx) * 4096 + Math.floor(item.sy / cellPx);
        let b = grid.get(gk);
        if (!b) grid.set(gk, b = []);
        b.push(item);
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const bucket of grid.values()) {
        if (bucket.length < 3) {
          for (const item of bucket) drawSinglePin(item);
          continue;
        }
        let sumSx = 0, sumSy = 0, sumX = 0, sumY = 0, doneC = 0;
        for (const item of bucket) {
          sumSx += item.sx; sumSy += item.sy;
          sumX += item.p.x; sumY += item.p.y;
          if (item.isDone) doneC++;
        }
        const n = bucket.length;
        const csx = sumSx / n, csy = sumSy / n;
        const cwx = sumX / n, cwy = sumY / n;
        const cr = Math.min(20, 10.5 + Math.log2(n) * 2.2);
        const allDone = doneC === n;

        ctx.beginPath();
        ctx.arc(csx, csy, cr + 3, 0, Math.PI * 2);
        ctx.fillStyle = allDone ? 'rgba(34, 197, 94, 0.25)' : 'rgba(255, 95, 135, 0.28)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(csx, csy, cr, 0, Math.PI * 2);
        ctx.fillStyle = allDone ? '#16a34a' : (n >= 20 ? '#ff5f87' : '#0891b2');
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 11px Segoe UI, sans-serif';
        ctx.fillText(String(n), csx, csy + 0.5);

        M.visibleClusters.push({ sx: csx, sy: csy, r: cr + 3, wx: cwx, wy: cwy, count: n });
      }
    } else {
      for (let i = 0; i < rawDrawList.length; i++) drawSinglePin(rawDrawList[i]);
    }

    // Saved multi-waypoints (customSpots) drawn as bright golden stars & clickable!
    for (let i = 0; i < customSpots.length; i++) {
      const sp = customSpots[i];
      const [sx, sy] = worldToScreen(sp.x, sp.y);
      if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) continue;
      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, 10, 0, Math.PI * 2);
      ctx.fillStyle = '#facc15';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#090b12';
      ctx.stroke();
      ctx.font = '12px Segoe UI Emoji, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sp.icon || '⭐', sx, sy + 0.5);
      ctx.restore();
      M.visiblePins.push({
        key: 'spot:' + sp.id,
        catId: 'custom',
        catName: 'Mon spot perso',
        color: '#facc15',
        title: `${sp.icon || '⭐'} ${sp.title}`,
        x: sp.x, y: sp.y, z: 0, sx, sy, r: 12,
        checked: false,
        saveInfo: null,
        spotId: sp.id,
      });
    }

    // Multi-stop optimized tour route (① -> ② -> ... -> ⑩)
    if (M.route.length) {
      ctx.save();
      ctx.beginPath();
      let started = false;
      if (M.playerPos && Number.isFinite(M.playerPos.x)) {
        const [px, py] = worldToScreen(M.playerPos.x, M.playerPos.y);
        ctx.moveTo(px, py);
        started = true;
      }
      for (const stop of M.route) {
        const [sx, sy] = worldToScreen(stop.x, stop.y);
        if (!started) { ctx.moveTo(sx, sy); started = true; }
        else ctx.lineTo(sx, sy);
      }
      ctx.setLineDash([9, 6]);
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = '#ff9a5a';
      ctx.shadowColor = '#ff5f87';
      ctx.shadowBlur = 10;
      ctx.stroke();
      ctx.restore();

      // Draw numbered step badges ①..⑩
      ctx.font = '900 11px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      M.route.forEach((stop, idx) => {
        const [sx, sy] = worldToScreen(stop.x, stop.y);
        ctx.beginPath();
        ctx.arc(sx, sy, 11, 0, Math.PI * 2);
        ctx.fillStyle = idx === 0 ? '#ff5f87' : '#ff9a5a';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        ctx.fillStyle = '#090b12';
        ctx.fillText(String(idx + 1), sx, sy + 0.5);
      });
    }

    // Distance Ruler overlay (M key)
    if (M.rulerPts.length) {
      const pts = M.rulerPts.map(pt => worldToScreen(pt.x, pt.y));
      ctx.save();
      if (pts.length === 2) {
        ctx.beginPath();
        ctx.setLineDash([7, 5]);
        ctx.moveTo(pts[0][0], pts[0][1]);
        ctx.lineTo(pts[1][0], pts[1][1]);
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#38e8ff';
        ctx.stroke();
        ctx.setLineDash([]);

        const distM = Math.hypot(M.rulerPts[1].x - M.rulerPts[0].x, M.rulerPts[1].y - M.rulerPts[0].y);
        const distTxt = distM >= 1000 ? `${(distM / 1000).toFixed(2).replace('.', ',')} km` : `${Math.round(distM)} m`;
        const carSec = Math.max(1, Math.round(distM / 48));   // ~173 km/h fast car
        const heliSec = Math.max(1, Math.round(distM / 78));  // ~280 km/h helicopter
        const mx = (pts[0][0] + pts[1][0]) / 2;
        const my = (pts[0][1] + pts[1][1]) / 2 - 14;
        const badge = `📏 ${distTxt}  •  🚗 ~${carSec}s  •  🚁 ~${heliSec}s`;
        ctx.font = '800 12px Segoe UI, sans-serif';
        const bw = ctx.measureText(badge).width + 18;
        ctx.fillStyle = 'rgba(9, 11, 18, 0.92)';
        ctx.strokeStyle = '#38e8ff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(mx - bw / 2, my - 13, bw, 26, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e0f2fe';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badge, mx, my);
      }
      pts.forEach(([sx, sy]) => {
        ctx.beginPath();
        ctx.arc(sx, sy, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = '#38e8ff';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#090b12';
        ctx.stroke();
      });
      ctx.restore();
    }

    // Custom right-click pin
    if (M.customPin) {
      const [sx, sy] = worldToScreen(M.customPin.x, M.customPin.y);
      ctx.beginPath();
      ctx.arc(sx, sy, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#facc15';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#090b12';
      ctx.stroke();
      ctx.font = '800 11px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#090b12';
      ctx.lineWidth = 3;
      ctx.strokeText('📌 Mon repère', sx, sy - 16);
      ctx.fillText('📌 Mon repère', sx, sy - 16);
    }

    // Player current position pin + optional route line to selected pin
    if (M.playerPos && Number.isFinite(M.playerPos.x) && Number.isFinite(M.playerPos.y)) {
      const [sx, sy] = worldToScreen(M.playerPos.x, M.playerPos.y);
      if (!M.route.length && M.selectedPin && Number.isFinite(M.selectedPin.x) && Number.isFinite(M.selectedPin.y)) {
        const [tx, ty] = worldToScreen(M.selectedPin.x, M.selectedPin.y);
        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([8, 6]);
        ctx.moveTo(sx, sy);
        ctx.lineTo(tx, ty);
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#38e8ff';
        ctx.shadowColor = '#38e8ff';
        ctx.shadowBlur = 8;
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(sx, sy, 15, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 95, 135, 0.30)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx, sy, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#ff5f87';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.font = '800 12px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#090b12';
      ctx.lineWidth = 3.5;
      const who = M.playerPos.character ? M.playerPos.character.charAt(0).toUpperCase() + M.playerPos.character.slice(1) : 'Ma position';
      const lbl = '📍 ' + who;
      ctx.strokeText(lbl, sx, sy - 19);
      ctx.fillText(lbl, sx, sy - 19);
    }

    updateHideLabel();
    const countEl = document.getElementById('map-pin-count');
    if (countEl) {
      const zoomLabel = one < 1 ? `${(one * 100).toFixed(0)} cm/px` : `${one.toFixed(1)} m/px`;
      const routeTxt = M.route.length ? ` • 🧭 Tournée ${M.route.length} pts (${(M.routeDistM / 1000).toFixed(2).replace('.', ',')} km)` : '';
      countEl.textContent = `${M.visiblePins.length.toLocaleString('fr-FR')} points visibles • Vectoriel (${zoomLabel})${routeTxt}`;
    }
  }

  function findPinAt(mx, my) {
    let best = null;
    let bestDist = 14;
    for (let i = M.visiblePins.length - 1; i >= 0; i--) {
      const p = M.visiblePins[i];
      const d = Math.hypot(mx - p.sx, my - p.sy);
      if (d <= Math.max(p.r + 5, bestDist)) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  const _mediaMemCache = new Map();
  let _mediaReqSeq = 0;

  function findNearestAreaName(x, y) {
    const places = Array.isArray(M.leonida?.places) ? M.leonida.places : [];
    let best = null;
    let bestD = Infinity;
    for (const pl of places) {
      if (!Number.isFinite(pl.x) || !Number.isFinite(pl.y)) continue;
      if (pl.kind === 'county') continue;
      const d = Math.hypot(pl.x - x, pl.y - y);
      if (d < bestD) { bestD = d; best = pl.name; }
    }
    return best || '';
  }

  function altitudeHint(z) {
    const n = Number(z);
    if (!Number.isFinite(n)) return '';
    if (n < -1.5) return `🌊 Sous l’eau (${Math.round(n)} m)`;
    if (n > 22) return `🏢 En hauteur / Toit (+${Math.round(n)} m)`;
    return `🏠 Niveau sol (${Math.round(n)} m)`;
  }

  function drawTacticalMiniMap(canvas, p, one = 0.58, tagLabel = '🛰️ Bâtiment (50m)') {
    if (!canvas || !p || (!M.minimap && !M.game)) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = 168, h = 114;
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');

    const isSat = M.theme === 'satellite';
    const mmPal = getActiveMmPal();
    const PAL = (M.theme === 'light' || M.theme === 'ps5') ? PAL_LIGHT : PAL_DARK;
    const G = M.game;
    const x0 = p.x - (w / 2) * one;
    const y1 = p.y + (h / 2) * one;
    const mppCanvas = one / dpr;
    const q = [x0, y1 - h * one, x0 + w * one, y1];

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = M.minimap ? mmPal.sea : PAL.deep;
    ctx.fillRect(0, 0, cw, ch);

    if (isSat && M.landImg && M.landImg.complete && M.landImg.naturalWidth && (M.leonida?.land || M.leonida?.ground)) {
      const gr = M.leonida.land || M.leonida.ground;
      ctx.drawImage(M.landImg, (gr.xMin - x0) / mppCanvas, (y1 - gr.yMax) / mppCanvas, (gr.xMax - gr.xMin) / mppCanvas, (gr.yMax - gr.yMin) / mppCanvas);
    }

    ctx.setTransform(1 / mppCanvas, 0, 0, -1 / mppCanvas, -x0 / mppCanvas, y1 / mppCanvas);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (M.minimap) {
      paintMinimapLayers(ctx, M.minimap, q, one, mmPal, isSat, null);
    } else if (G) {
      for (const L of G.layers) {
        if (L.kind >= GM_KIND.building) {
          if (L.kind !== GM_KIND.building) continue;
          ctx.fillStyle = PAL.block;
          ctx.strokeStyle = PAL.blockEdge;
          ctx.lineWidth = Math.min(one * 0.85, 1.3);
          for (const c of L.chunks) {
            if (hits(c.box, q, 2)) {
              const path = areaPath(c);
              ctx.fill(path, 'evenodd');
              if (one < 3.5) ctx.stroke(path);
            }
          }
          continue;
        }
        ctx.fillStyle = L.kind < GM_KIND.land
          ? (PAL.depth[L.kind - GM_KIND.depth] || PAL.deep)
          : ({ [GM_KIND.land]: PAL.land, [GM_KIND.sand]: PAL.sand, [GM_KIND.wild]: PAL.wild, [GM_KIND.park]: PAL.park }[L.kind] || PAL.land);
        for (const c of L.chunks) {
          if (hits(c.box, q, PAD)) ctx.fill(areaPath(c), 'evenodd');
        }
      }

      const shown = ROAD_ORDER.filter(k => one <= RS[k].far && G.roads[k]?.length);
      for (const pass of ['edge', 'fill']) {
        for (const k of shown) {
          const st = PAL.roads ? { ...RS[k], ...PAL.roads[k] } : RS[k];
          if (pass === 'edge' && !st.edge) continue;
          const wFill = Math.max(st.w, st.px * one);
          const wEdge = wFill + Math.max(2.2, 1.35 * one);
          ctx.lineWidth = pass === 'edge' ? wEdge : wFill;
          ctx.strokeStyle = pass === 'edge' ? st.edge : st.fill;
          ctx.setLineDash(st.dash && pass === 'fill' ? st.dash.map(v => v * Math.max(one, 1)) : []);
          ctx.lineCap = st.dash ? 'butt' : 'round';
          for (const s of G.roads[k]) {
            if (hits(s.box, q, 24)) ctx.stroke(roadPath(s));
          }
        }
      }
    }
    ctx.setLineDash([]);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Subtle radar ring
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.30)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 28, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    // Crosshair lines + glowing pin
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(w / 2 - 14, h / 2); ctx.lineTo(w / 2 + 14, h / 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w / 2, h / 2 - 14); ctx.lineTo(w / 2, h / 2 + 14); ctx.stroke();

    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 10, 0, Math.PI * 2);
    ctx.fillStyle = (p.color || '#38e8ff') + '38';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = p.color || '#ff5f87';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Label badge
    ctx.fillStyle = 'rgba(9, 11, 18, 0.82)';
    ctx.fillRect(4, 4, 112, 16);
    ctx.fillStyle = '#38e8ff';
    ctx.font = '700 9.5px Segoe UI, sans-serif';
    ctx.fillText(tagLabel, 8, 15);
    ctx.restore();
  }

  function openPhotoLightbox(images, startIdx) {
    let idx = Math.max(0, Math.min(images.length - 1, startIdx || 0));
    const ov = document.createElement('div');
    ov.className = 'cmd-overlay';
    ov.style.paddingTop = '4vh';
    ov.style.zIndex = '260';

    const drawLb = () => {
      const im = images[idx];
      ov.innerHTML = `
        <div class="card cmd-modal" style="width:860px;max-width:95vw;max-height:90vh;padding:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">
            <div style="font-weight:800;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">📸 ${esc(im.title || 'Capture emplacement GTA VI')} (${idx + 1}/${images.length})</div>
            <button class="btn" id="lb-close" style="padding:4px 10px;">✕ Fermer</button>
          </div>
          <div style="position:relative;background:#05070d;border-radius:10px;overflow:hidden;display:flex;align-items:center;justify-content:center;min-height:320px;max-height:68vh;">
            <img src="${esc(im.img)}" onerror="this.src='${esc(im.thumb)}'" style="max-width:100%;max-height:68vh;object-fit:contain;display:block;" />
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:10px;flex-wrap:wrap;">
            <div style="display:flex;gap:6px;">
              <button class="btn" id="lb-prev" ${images.length <= 1 ? 'disabled' : ''}>◀ Précédente</button>
              <button class="btn" id="lb-next" ${images.length <= 1 ? 'disabled' : ''}>Suivante ▶</button>
            </div>
            <div style="font-size:11.5px;color:var(--muted);">Clique en dehors ou appuie sur Échap pour fermer</div>
          </div>
        </div>
      `;
      ov.querySelector('#lb-close').onclick = () => ov.remove();
      ov.querySelector('#lb-prev').onclick = () => { idx = (idx - 1 + images.length) % images.length; drawLb(); };
      ov.querySelector('#lb-next').onclick = () => { idx = (idx + 1) % images.length; drawLb(); };
    };
    ov.onclick = (e) => { if (e.target === ov) ov.remove(); };
    document.body.appendChild(ov);
    drawLb();
  }

  function openVideoGuideModal(vid) {
    const ov = document.createElement('div');
    ov.className = 'cmd-overlay';
    ov.style.paddingTop = '5vh';
    ov.style.zIndex = '260';
    ov.innerHTML = `
      <div class="card cmd-modal" style="width:860px;max-width:95vw;padding:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">
          <div style="font-weight:800;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">▶️ ${esc(vid.title || 'Guide vidéo GTA VI')}</div>
          <div style="display:flex;gap:6px;">
            <button class="btn" id="vid-open-yt" style="font-size:12px;padding:5px 10px;">🌐 Ouvrir sur YouTube</button>
            <button class="btn" id="vid-close" style="padding:4px 10px;">✕</button>
          </div>
        </div>
        <div style="position:relative;width:100%;aspect-ratio:16/9;background:#000;border-radius:10px;overflow:hidden;">
          <iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(vid.id)}?autoplay=1&rel=0" style="width:100%;height:100%;border:0;" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
        </div>
      </div>
    `;
    ov.onclick = (e) => { if (e.target === ov) ov.remove(); };
    ov.querySelector('#vid-close').onclick = () => ov.remove();
    ov.querySelector('#vid-open-yt').onclick = () => {
      fetch('/api/system/open-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: vid.url }) });
    };
    document.body.appendChild(ov);
  }

  async function loadPinMediaInto(hostEl, p, areaName) {
    if (!hostEl || !p) return;
    const seq = ++_mediaReqSeq;
    const catEn = M.catsById[p.catId]?.name || p.catName || '';
    const cacheKey = `${p.title}|${catEn}|${areaName}|${Math.round(p.x)}|${Math.round(p.y)}`.toLowerCase();

    const renderMedia = (data) => {
      if (seq !== _mediaReqSeq || !document.body.contains(hostEl)) return;
      const elevEl = document.getElementById('map-pop-elev');
      if (elevEl && data.elevation?.label) {
        elevEl.textContent = data.elevation.label;
      }
      const imgs = data.images || [];
      const vids = data.videos || [];
      if (!imgs.length && !vids.length) {
        hostEl.innerHTML = `
          <div style="font-size:11.5px;color:var(--muted);display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
            <span>🎯 Position exacte au mètre près ci-dessus</span>
            <button class="btn" id="pm-more-vid" style="padding:3px 8px;font-size:11px;">▶️ Guide vidéo secteur</button>
          </div>
        `;
      } else {
        hostEl.innerHTML = `
          ${imgs.length ? `
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span style="font-size:11.5px;font-weight:700;color:var(--cyan);">📸 Photo vérifiée de cet emplacement</span>
            </div>
            <div class="loc-media-grid" style="grid-template-columns:repeat(${Math.min(imgs.length, 3)}, 1fr);">
              ${imgs.slice(0, 3).map((im, i) => `
                <div class="loc-photo-thumb" data-lb-idx="${i}" title="${esc(im.title || '')}">
                  <img src="${esc(im.thumb)}" loading="lazy" alt="" onerror="this.parentElement.style.display='none'" />
                </div>
              `).join('')}
            </div>
          ` : ''}
          ${vids.length ? `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:${imgs.length ? 8 : 0}px;">
              <span style="font-size:11.5px;font-weight:700;color:var(--pink);">▶️ Guide vidéo exact de cet emplacement</span>
            </div>
            <div class="loc-vid-list">
              ${vids.slice(0, 2).map((v, vi) => `
                <button class="loc-vid-row" data-vid-idx="${vi}">
                  <img class="loc-vid-thumb" src="${esc(v.thumb)}" loading="lazy" alt="" />
                  <div style="font-size:11.5px;font-weight:600;line-height:1.3;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;">${esc(v.title)}</div>
                </button>
              `).join('')}
            </div>
          ` : ''}
        `;
      }
      hostEl.querySelectorAll('[data-lb-idx]').forEach(el => {
        el.onclick = () => openPhotoLightbox(imgs, Number(el.dataset.lbIdx));
      });
      hostEl.querySelectorAll('[data-vid-idx]').forEach(el => {
        el.onclick = () => openVideoGuideModal(vids[Number(el.dataset.vidIdx)]);
      });
      const bVid = hostEl.querySelector('#pm-more-vid');
      if (bVid && data.youtubeSearchUrl) bVid.onclick = () => fetch('/api/system/open-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: data.youtubeSearchUrl }) });
    };

    if (_mediaMemCache.has(cacheKey)) {
      renderMedia(_mediaMemCache.get(cacheKey));
      return;
    }

    hostEl.innerHTML = '<div style="font-size:11.5px;color:var(--muted);padding:3px 0;">🔍 Vérification de la hauteur & d’une capture exacte…</div>';
    try {
      const qs = new URLSearchParams({
        q: p.title || '', cat: catEn, area: areaName || '',
        x: String(p.x ?? ''), y: String(p.y ?? ''), z: String(p.z ?? ''),
      });
      const r = await fetch('/api/location-media?' + qs.toString());
      const data = await r.json();
      _mediaMemCache.set(cacheKey, data);
      renderMedia(data);
    } catch (_) {
      if (seq === _mediaReqSeq) hostEl.innerHTML = '<div style="font-size:11.5px;color:var(--muted);">Double vue tactique exacte ci-dessus.</div>';
    }
  }

  function renderPopup() {
    const box = document.getElementById('map-popup');
    if (!box) return;
    const p = M.selectedPin;
    if (!p) { box.style.display = 'none'; return; }
    const isChecked = M.checked.has(p.key);
    const si = p.saveInfo;
    const distTxt = distFromPlayer(p.x, p.y);
    const areaName = findNearestAreaName(p.x, p.y);
    const altTxt = altitudeHint(p.z);
    const autoPhotos = window.LeonidaSettings ? (window.LeonidaSettings.get('mapAutoPhotos') !== false) : true;

    let saveBadge = '';
    if (si) {
      if (si.status === 'done') saveBadge = `<div class="tip-box" style="margin-top:8px;border-color:#22c55e;background:rgba(34,197,94,0.14);color:#86efac;font-size:12px;"><b>✅ Validé dans ta save PS5</b>${si.detail ? ' — ' + esc(si.detail) : ''}</div>`;
      else if (si.status === 'partial') saveBadge = `<div class="tip-box" style="margin-top:8px;border-color:#f59e0b;background:rgba(245,158,11,0.14);color:#fde68a;font-size:12px;"><b>🔄 Entamé dans ta save PS5</b>${si.detail ? ' — ' + esc(si.detail) : ''}</div>`;
      else saveBadge = `<div class="tip-box" style="margin-top:8px;border-color:#f43f5e;background:rgba(244,63,94,0.12);color:#fda4af;font-size:12px;"><b>❌ Pas encore fait dans ta save PS5</b>${si.detail ? ' — ' + esc(si.detail) : ''}</div>`;
    }
    let extraTip = '';
    if (p.catId === 'cards') {
      extraTip = '<div style="font-size:11px;color:#94a3b8;margin-top:6px;">💡 <b>Astuce :</b> utilise <code>L3 + R3</code> (Focus) en intérieur et <b>Rydeme / Paradise Taxi</b> pour enchaîner.</div>';
    } else if (p.catId === 'flamingos') {
      extraTip = '<div style="font-size:11px;color:#94a3b8;margin-top:6px;">💡 <b>Astuce :</b> vrai flamant = <b>bec blanc à pointe noire</b>. Revends tes briques à <b>Tyrone</b> ($1 600).</div>';
    } else if (p.catId === 'meteorites') {
      extraTip = '<div style="font-size:11px;color:#94a3b8;margin-top:6px;">💡 <b>Nuit uniquement :</b> les météorites brillent en rose/violet uniquement la nuit (dors dans une planque).</div>';
    } else if (p.catId === 'doubloons') {
      extraTip = '<div style="font-size:11px;color:#94a3b8;margin-top:6px;">💡 <b>Astuce :</b> combinaison de plongée (Kenton Chap. 1) + Détecteur de métaux. Revends à Kenton Rees !</div>';
    } else if (p.catId === 'wyman') {
      extraTip = '<div style="font-size:11px;color:#94a3b8;margin-top:6px;">💡 <b>Casse de Wyman :</b> scanne la pièce avec WAiNK puis paie la restauration via BuckMe (récompense finale : ’72 Deviant).</div>';
    } else if (p.catId === 'easter-eggs') {
      extraTip = '<div style="font-size:11px;color:#94a3b8;margin-top:6px;">💡 <b>Easter Egg :</b> découvrir un événement étrange valide aussi le trophée <i>The Truth is Out There</i> !</div>';
    } else if (p.catId === 'labs') {
      extraTip = '<div style="font-size:11px;color:#fde68a;margin-top:6px;">🧪 <b>Labos Kitty Litter (Tyrone — Spin on This) :</b> GTA VI ne stocke pas chaque labo individuellement en clair dans <code>memory.dat</code>. Coche-le en 1 clic ou avec <b>Espace</b> (« ⚡ Fait → Suivant ») dès que tu le détruis !</div>';
    } else if (p.catId === 'standouts') {
      extraTip = '<div style="font-size:11px;color:#94a3b8;margin-top:6px;">💡 <b>Véhicule rare :</b> scanne-le avec WAiNK (200 véhicules requis pour le 100 %) ou gare-le au garage !</div>';
    }
    if (!saveBadge && p.catId !== 'custom' && !M.catStatsCache[p.catId]?.synced) {
      extraTip = '<div style="font-size:11px;color:var(--muted);margin-top:6px;">✋ <b>Suivi manuel :</b> cette catégorie n’est pas détaillée lieu par lieu dans la save PS5 — coche avec <b>Espace</b>.</div>' + extraTip;
    }

    box.style.display = 'block';
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
        <div>
          <span class="badge" style="background:${esc(p.color)}26;color:${esc(p.color)};border:1px solid ${esc(p.color)}66;">${esc(p.catName)}</span>
          ${areaName ? `<span class="badge b-info" style="margin-left:4px;">📍 ${esc(areaName)}</span>` : ''}
          <div style="font-weight:800;font-size:15px;margin-top:5px;">${esc(p.title)}</div>
          <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">
            <b id="map-pop-elev">${esc(altTxt || 'Niveau sol')}</b> • X ${Math.round(p.x)}, Y ${Math.round(p.y)}
          </div>
          ${distTxt ? `<div style="font-size:11.5px;color:var(--cyan);margin-top:2px;">🧭 ${esc(distTxt)}</div>` : ''}
        </div>
        <button class="btn" id="map-pop-close" style="padding:4px 9px;">✕</button>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px;">
        <canvas id="map-pop-mini-1" style="width:100%;height:114px;border-radius:9px;border:1px solid var(--border-strong);display:block;cursor:pointer;" title="Cliquer pour zoomer sur le bâtiment"></canvas>
        <canvas id="map-pop-mini-2" style="width:100%;height:114px;border-radius:9px;border:1px solid var(--border-strong);display:block;cursor:pointer;" title="Cliquer pour voir le quartier"></canvas>
      </div>

      <div id="map-pop-custom-photo" style="margin-top:8px;"></div>

      <div id="map-pop-media" style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border);">
        ${autoPhotos ? '' : '<button class="btn" id="map-pop-load-media" style="width:100%;font-size:12px;">📸 Vérifier guide exact</button>'}
      </div>

      <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;">
        <button class="btn" id="map-pop-mapgenie" style="flex:1;font-size:11.5px;padding:5px 8px;border-color:rgba(56,232,255,0.45);color:#bae6fd;" title="Ouvre MapGenie Leonida et copie automatiquement le nom exact à coller (Ctrl+V)">↗ Voir sur MapGenie</button>
        <button class="btn" id="map-pop-add-photo" style="font-size:11.5px;padding:5px 8px;" title="Attacher ta propre capture d’écran à ce lieu (ou colle directement avec Ctrl+V)">📸 Ma capture</button>
        <input type="file" id="map-pop-photo-file" accept="image/png,image/jpeg,image/webp" style="display:none;" />
      </div>

      ${saveBadge}
      ${extraTip}
      <div style="margin-top:8px;">
        <input type="text" id="map-pop-note" value="${esc(pinNotes[p.key] || '')}" placeholder="📝 Note perso sur ce lieu (ex. sur le toit, la nuit…)" style="width:100%;font-size:11.5px;padding:6px 8px;border-radius:8px;background:rgba(255,255,255,0.05);border:1px solid var(--border);color:var(--text);" />
      </div>
      <div style="display:flex;gap:6px;margin-top:9px;flex-wrap:wrap;">
        <button class="btn ${isChecked ? '' : 'btn-primary'}" id="map-pop-toggle" style="flex:1;min-width:110px;">
          ${isChecked ? '↩️ Retirer coche' : '✅ Cocher fait'}
        </button>
        ${!isChecked && p.catId !== 'custom' ? `<button class="btn" id="map-pop-done-next" style="background:linear-gradient(135deg,#22c55e,#06b6d4);color:#06111a;font-weight:800;border:none;" title="Marquer fait et voler au prochain point le plus proche (Espace)">⚡ Fait → Suivant</button>` : ''}
        <button class="btn" id="map-pop-copy" title="Copier les coordonnées">📋</button>
        <button class="btn" id="map-pop-zoom" title="Zoomer sur ce lieu">🎯</button>
      </div>
    `;

    const mini1 = document.getElementById('map-pop-mini-1');
    const mini2 = document.getElementById('map-pop-mini-2');
    drawTacticalMiniMap(mini1, p, 0.56, '🛰️ Bâtiment (50m)');
    drawTacticalMiniMap(mini2, p, 2.55, '🗺️ Quartier (250m)');
    if (mini1) mini1.onclick = () => centerOn(p.x, p.y, 0.65);
    if (mini2) mini2.onclick = () => centerOn(p.x, p.y, 2.5);

    const mediaHost = document.getElementById('map-pop-media');
    if (autoPhotos) {
      loadPinMediaInto(mediaHost, p, areaName);
    } else {
      const loadBtn = document.getElementById('map-pop-load-media');
      if (loadBtn) loadBtn.onclick = () => loadPinMediaInto(mediaHost, p, areaName);
    }

    const noteInp = document.getElementById('map-pop-note');
    if (noteInp) {
      noteInp.onchange = () => {
        const v = noteInp.value.trim();
        if (v) pinNotes[p.key] = v;
        else delete pinNotes[p.key];
        savePinNotes();
      };
    }

    // Load user's own attached screenshot for this pin (if any)
    const customPhotoHost = document.getElementById('map-pop-custom-photo');
    const refreshCustomPhoto = (bust = 0) => {
      if (!customPhotoHost) return;
      const photoUrl = `/api/pin-photo?key=${encodeURIComponent(p.key)}${bust ? '&t=' + bust : ''}`;
      const probe = new Image();
      probe.onload = () => {
        if (!document.body.contains(customPhotoHost)) return;
        customPhotoHost.innerHTML = `
          <div style="position:relative;border-radius:9px;overflow:hidden;border:1px solid var(--cyan);background:#05070d;">
            <img src="${photoUrl}" id="map-pop-custom-img" style="width:100%;max-height:135px;object-fit:cover;display:block;cursor:pointer;" title="Cliquer pour agrandir ta capture" />
            <button class="btn" id="map-pop-del-photo" style="position:absolute;top:5px;right:5px;padding:2px 6px;font-size:10.5px;background:rgba(9,11,18,0.85);">🗑️</button>
          </div>
        `;
        customPhotoHost.querySelector('#map-pop-custom-img').onclick = () => openPhotoLightbox([{ img: photoUrl, thumb: photoUrl, title: p.title + ' (Ma capture)' }], 0);
        customPhotoHost.querySelector('#map-pop-del-photo').onclick = async () => {
          await fetch('/api/pin-photo/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: p.key }) });
          customPhotoHost.innerHTML = '';
          window.GTA6Tools?.toast?.('🗑️ Capture supprimée');
        };
      };
      probe.src = photoUrl;
    };
    refreshCustomPhoto();

    const uploadCustomPhotoFile = (file) => {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const r = await fetch('/api/pin-photo', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ key: p.key, dataBase64: reader.result }),
          });
          const d = await r.json();
          if (!d.ok) throw new Error(d.error || 'Erreur');
          window.GTA6Tools?.toast?.('📸 Capture enregistrée sur ce point !');
          refreshCustomPhoto(Date.now());
        } catch (e) {
          window.GTA6Tools?.toast?.('❌ ' + e.message);
        }
      };
      reader.readAsDataURL(file);
    };
    M._uploadCustomPhotoFile = uploadCustomPhotoFile;

    const addPhotoBtn = document.getElementById('map-pop-add-photo');
    const photoFileInp = document.getElementById('map-pop-photo-file');
    if (addPhotoBtn && photoFileInp) {
      addPhotoBtn.onclick = () => photoFileInp.click();
      photoFileInp.onchange = (e) => uploadCustomPhotoFile(e.target.files?.[0]);
    }

    const mgBtn = document.getElementById('map-pop-mapgenie');
    if (mgBtn) {
      mgBtn.onclick = () => {
        const cleanTitle = String(p.title || '').replace(/\s*#\d+\b/, '').trim();
        const catEn = M.catsById[p.catId]?.name || p.catName || '';
        const clipText = (cleanTitle && cleanTitle.toLowerCase() !== catEn.toLowerCase()) ? cleanTitle : `${catEn}${areaName ? ' ' + areaName : ''}`;
        navigator.clipboard?.writeText(clipText).catch(() => {});
        fetch('/api/system/open-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: 'https://mapgenie.io/grand-theft-auto-6/maps/leonida' }),
        });
        window.GTA6Tools?.toast?.(`↗ MapGenie ouvert ! "${clipText}" copié (Ctrl+V dans la recherche)`);
      };
    }

    document.getElementById('map-pop-close').onclick = () => { M.selectedPin = null; renderPopup(); scheduleDraw(); };
    document.getElementById('map-pop-zoom').onclick = () => centerOn(p.x, p.y, 0.8);
    document.getElementById('map-pop-copy').onclick = () => {
      const txt = `${p.title} (${p.catName}${areaName ? ' — ' + areaName : ''}) — X:${Math.round(p.x)} Y:${Math.round(p.y)} Z:${Math.round(p.z)}`;
      navigator.clipboard?.writeText(txt).then(() => window.GTA6Tools?.toast?.('📋 Coordonnées copiées !'));
    };
    const markDoneAndJumpNext = () => {
      M.checked.add(p.key);
      saveChecked();
      window.LeonidaHub?.playChime?.('ok');
      // Find closest remaining pin in the SAME category from current pin!
      const arr = M.pinCache[p.catId] || [];
      let nextPin = null, bestD = Infinity;
      for (const cand of arr) {
        if (cand.key === p.key || cand.saveDone || M.checked.has(cand.key)) continue;
        if (!pinMatchesCardFilter(cand)) continue;
        const d = Math.hypot(cand.x - p.x, cand.y - p.y);
        if (d < bestD) { bestD = d; nextPin = cand; }
      }
      if (M.route.length) buildOptimizedRoute(M.route.length, false);
      if (nextPin) {
        M.selectedPin = { ...nextPin, checked: false };
        M.cx = nextPin.x; M.cy = nextPin.y; M.mpp = Math.min(M.mpp, 1.8);
        window.GTA6Tools?.toast?.(`✅ Validé ! Prochain à ${Math.round(bestD)} m → ${nextPin.title}`);
      } else {
        M.selectedPin = null;
        window.GTA6Tools?.toast?.(`🎉 Catégorie ${p.catName} terminée !`);
      }
      renderPopup();
      renderSidebar();
      scheduleDraw();
    };
    const doneNextBtn = document.getElementById('map-pop-done-next');
    if (doneNextBtn) doneNextBtn.onclick = markDoneAndJumpNext;
    M._markDoneAndJumpNext = markDoneAndJumpNext;
    document.getElementById('map-pop-toggle').onclick = () => {
      if (M.checked.has(p.key)) M.checked.delete(p.key);
      else M.checked.add(p.key);
      saveChecked();
      if (M.route.length) buildOptimizedRoute(M.route.length, false);
      renderPopup();
      renderSidebar();
      scheduleDraw();
    };
  }

  function openCategoryProgressModal() {
    if (!M.places) return;
    const ptsMap = M.places.pts || {};
    const rows = [];
    for (const c of (M.places.cats || [])) {
      if (!ptsMap[c.id] || c.group === 'spawns') continue;
      const st = categoryStats(c.id);
      if (st.total <= 0) continue;
      const pct = Math.round((st.done * 100) / st.total);
      rows.push({
        id: c.id,
        name: M.meta.catsFr[c.id] || c.name,
        group: M.meta.groupsFr[c.group] || c.group,
        color: c.color || '#38e8ff',
        done: st.done,
        total: st.total,
        pct,
        synced: st.synced,
      });
    }
    rows.sort((a, b) => (b.synced - a.synced) || (b.pct - a.pct) || (b.total - a.total));
    const totDone = rows.reduce((s, r) => s + r.done, 0);
    const totAll = rows.reduce((s, r) => s + r.total, 0);

    const ov = document.createElement('div');
    ov.className = 'cmd-overlay';
    ov.style.paddingTop = '5vh';
    ov.innerHTML = `
      <div class="card cmd-modal" style="width:760px;max-width:94vw;max-height:84vh;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">
          <div>
            <div style="font-size:17px;font-weight:900;">📊 Suivi Complet de la Carte (${rows.length} catégories)</div>
            <div style="font-size:12px;color:var(--muted);">Total validé (Save PS5 + coches) : <b style="color:var(--cyan);">${totDone.toLocaleString('fr-FR')} / ${totAll.toLocaleString('fr-FR')}</b> points</div>
          </div>
          <button class="btn" id="mprog-close">✕ Fermer</button>
        </div>
        <div style="overflow-y:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:8px;padding-right:4px;">
          ${rows.map(r => `
            <div class="row-card" style="padding:10px 12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                  <span style="width:9px;height:9px;border-radius:50%;background:${esc(r.color)};flex-shrink:0;"></span>
                  <b style="font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(r.name)}</b>
                </div>
                <span class="badge ${r.done >= r.total ? 'b-done' : (r.synced ? 'b-info' : 'b-muted')}">${r.done}/${r.total}</span>
              </div>
              <div class="bar" style="height:6px;margin:7px 0;"><div style="width:${r.pct}%;background:${r.done >= r.total ? '#22c55e' : 'linear-gradient(90deg,var(--pink),var(--cyan))'};"></div></div>
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--muted);">
                <span>${esc(r.group)} ${r.synced ? '• 🔄 Save PS5' : ''}</span>
                <button class="map-link-btn" data-mprog-go="${esc(r.id)}" style="padding:2px 8px;font-size:11px;">📍 Voir manquants</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    ov.onclick = (e) => { if (e.target === ov) ov.remove(); };
    ov.querySelector('#mprog-close').onclick = () => ov.remove();
    ov.querySelectorAll('[data-mprog-go]').forEach(btn => {
      btn.onclick = () => {
        const cid = btn.dataset.mprogGo;
        M.enabled.clear();
        M.enabled.add(cid);
        M.statusFilter = 'todo';
        M.hideChecked = true;
        M.selectedPin = null;
        ov.remove();
        renderSidebar();
        renderPopup();
        scheduleDraw();
      };
    });
    document.body.appendChild(ov);
  }

  function renderSidebar() {
    const side = document.getElementById('map-sidebar-list');
    if (!side || !M.places) return;
    const prevSideScroll = side.scrollTop;
    const parentScrollEl = side.closest('.map-sidebar');
    const prevParentScroll = parentScrollEl ? parentScrollEl.scrollTop : 0;
    const q = M.catSearch.trim().toLowerCase();
    const ptsMap = M.places.pts || {};

    // Instant matching named places when typing 2+ chars
    let placeHitsHtml = '';
    if (q.length >= 2) {
      const hitsList = M.searchIndex.filter(it => it.titleLow.includes(q)).slice(0, 12);
      if (hitsList.length) {
        placeHitsHtml = `
          <div class="map-search-hits">
            <div style="font-size:11px;font-weight:700;color:var(--cyan);margin-bottom:5px;">📍 Lieux trouvés (${hitsList.length}${hitsList.length === 12 ? '+' : ''})</div>
            ${hitsList.map((it, idx) => {
              const si = getSavePinInfo(it.catId, it.title);
              const ico = si?.status === 'done' ? '✅' : (si?.status === 'partial' ? '🔄' : '•');
              return `<button class="map-hit-btn" data-hit="${idx}">
                <span class="dot" style="background:${esc(it.color)}"></span>
                <span style="flex:1;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${ico} <b>${esc(it.title)}</b> <span style="color:var(--muted)">(${esc(it.catName)})</span></span>
              </button>`;
            }).join('')}
          </div>
        `;
        M._lastHits = hitsList;
      }
    }

    const groupsHtml = (M.places.groups || []).map(g => {
      if (g.id === 'spawns' && !q) return '';
      const cats = (g.cats || []).map(cid => M.catsById[cid]).filter(c => {
        if (!c || !ptsMap[c.id]) return false;
        const fr = M.meta.catsFr[c.id] || c.name;
        if (q && !(fr.toLowerCase().includes(q) || (c.name || '').toLowerCase().includes(q))) return false;
        return true;
      });
      if (!cats.length) return '';
      const activeCount = cats.filter(c => M.enabled.has(c.id)).length;
      const defaultOpen = activeCount > 0 || ['collectibles', 'stunts', 'activities', 'crime'].includes(g.id);
      const isOpen = Boolean(q) || (Object.prototype.hasOwnProperty.call(M.groupOpenState, g.id) ? M.groupOpenState[g.id] : defaultOpen);
      return `
        <details class="map-grp" data-mgroup="${esc(g.id)}" ${isOpen ? 'open' : ''}>
          <summary>
            <span>${esc(M.meta.groupsFr[g.id] || g.name)}</span>
            <span class="badge ${activeCount ? 'b-info' : 'b-muted'}">${activeCount}/${cats.length}</span>
          </summary>
          <div class="map-cats">
            ${cats.map(c => {
              const on = M.enabled.has(c.id);
              const st = categoryStats(c.id);
              const fr = M.meta.catsFr[c.id] || c.name;
              const rem = Math.max(0, st.total - st.done);
              const countLabel = st.synced
                ? `<span class="map-cat-n" style="color:${rem === 0 ? '#86efac' : '#67e8f9'};font-weight:700;" title="Synchronisé avec ta save PS5 : ${st.done} faits / ${st.total}">${st.done}/${st.total} ${rem === 0 ? '✅' : ''}</span>`
                : `<span class="map-cat-n">${st.done > 0 ? st.done + '/' : ''}${st.total}</span>`;
              const pct = st.total > 0 ? Math.round((st.done * 100) / st.total) : 0;
              return `
                <label class="map-cat ${on ? 'on' : ''}" style="flex-direction:column;align-items:stretch;gap:3px;">
                  <div style="display:flex;align-items:center;gap:7px;">
                    <input type="checkbox" data-mapcat="${esc(c.id)}" ${on ? 'checked' : ''} />
                    <span class="dot" style="background:${esc(c.color || '#38e8ff')}"></span>
                    <span class="map-cat-name">${esc(fr)}</span>
                    ${countLabel}
                  </div>
                  ${st.done > 0 ? `<div style="height:3px;border-radius:99px;background:rgba(255,255,255,0.08);overflow:hidden;margin-left:22px;"><div style="height:100%;width:${pct}%;background:${rem === 0 ? '#22c55e' : 'var(--cyan)'};"></div></div>` : ''}
                </label>
              `;
            }).join('')}
          </div>
        </details>
      `;
    }).join('');

    side.innerHTML = placeHitsHtml + (groupsHtml || (placeHitsHtml ? '' : '<div style="font-size:12px;color:var(--muted);padding:12px;">Aucun calque ni lieu trouvé.</div>'));

    // Restore exact scroll position & remember every group's open/closed toggle!
    side.scrollTop = prevSideScroll;
    if (parentScrollEl) parentScrollEl.scrollTop = prevParentScroll;

    side.querySelectorAll('details[data-mgroup]').forEach(det => {
      det.ontoggle = () => {
        if (!M.catSearch.trim()) M.groupOpenState[det.dataset.mgroup] = det.open;
      };
    });

    side.querySelectorAll('[data-hit]').forEach(btn => {
      btn.onclick = () => {
        const it = M._lastHits?.[Number(btn.dataset.hit)];
        if (!it) return;
        M.enabled.add(it.catId);
        M.selectedPin = { ...it, saveInfo: getSavePinInfo(it.catId, it.title), checked: M.checked.has(it.key) };
        centerOn(it.x, it.y, 1.1);
        renderSidebar();
        renderPopup();
      };
    });

    side.querySelectorAll('[data-mapcat]').forEach(cb => {
      cb.onchange = () => {
        const id = cb.dataset.mapcat;
        if (cb.checked) M.enabled.add(id);
        else M.enabled.delete(id);
        renderSidebar();
        scheduleDraw();
      };
    });
  }

  function applyPreset(preset) {
    M.enabled.clear();
    if (preset === 'cards') {
      M.enabled.add('cards');
    } else if (preset === 'all') {
      for (const c of (M.places?.cats || [])) {
        if ((M.places?.pts?.[c.id]?.p?.length || 0) > 0 && c.id !== 'bus-stops' && c.id !== 'encounters') {
          M.enabled.add(c.id);
        }
      }
    } else if (preset === 'collectibles') {
      ['flamingos', 'cards', 'doubloons', 'underwater', 'kenton', 'reading', 'style-magazines', 'tattoo-magazines', 'book-swaps', 'watches', 'playlists', 'meditations'].forEach(c => M.enabled.add(c));
    } else if (preset === 'stunts') {
      ['stunt-jumps', 'base-jumps', 'under-bridges', 'knife-flights'].forEach(c => M.enabled.add(c));
    } else if (preset === 'waink') {
      ['landmarks', 'curiosities', 'sculptures', 'billboards', 'no-flusher'].forEach(c => M.enabled.add(c));
    } else if (preset === 'activities') {
      ['hoops', 'gyms', 'races', 'shooting-ranges', 'drone-races', 'pool', 'minigolf', 'arcade', 'fishing'].forEach(c => M.enabled.add(c));
    } else if (preset === 'crime') {
      ['operations', 'banks', 'big-banks', 'payday-loans', 'jewelry', 'convenience', 'liquor', 'safes', 'atm-towables', 'labs', 'keypad-doors'].forEach(c => M.enabled.add(c));
    } else if (preset === 'secrets') {
      ['easter-eggs', 'wyman', 'doubloons', 'meteorites', 'standouts', 'murals', 'street-art', 'effigies', 'scoops'].forEach(c => M.enabled.add(c));
    } else if (preset === 'shops') {
      ['banks', 'pawn-shops', 'gun-stores', 'mod-shops', 'pay-n-spray', 'garages-for-sale', 'garages', 'clothes', 'bars'].forEach(c => M.enabled.add(c));
    }
    M.selectedPin = null;
    renderPopup();
    renderSidebar();
    scheduleDraw();
  }

  function jumpToCard(label) {
    const arr = M.pinCache['cards'] || [];
    const target = normCard(label);
    const hit = arr.find(p => normCard(p.title) === target) || arr.find(p => normCard(p.title).includes(target));
    M.enabled.add('cards');
    if (hit) {
      M.selectedPin = { ...hit, checked: M.checked.has(hit.key) };
      M.cx = hit.x; M.cy = hit.y; M.mpp = 1.0;
      renderPopup();
    }
    renderSidebar();
    scheduleDraw();
  }

  function focusCategory(catId) {
    if (!catId) return;
    M.enabled.clear();
    M.enabled.add(catId);
    M.selectedPin = null;
  }

  function buildOptimizedRoute(maxStops = 10, fitToRoute = true) {
    if (!M.places?.pts) return;
    const pool = [];
    for (const catId of M.enabled) {
      const cat = M.catsById[catId];
      const data = M.places.pts[catId];
      if (!cat || !data?.p) continue;
      const coords = data.p, ids = data.id || [], titles = data.t || {};
      const count = Math.floor(coords.length / 3);
      for (let i = 0; i < count; i++) {
        const key = pinKey(catId, i, ids[i]);
        const rawTitle = titles[String(i)] || '';
        const saveInfo = getSavePinInfo(catId, rawTitle, i);
        if (M.checked.has(key) || saveInfo?.status === 'done') continue;
        if (!pinMatchesCardFilter({ catId, saveInfo })) continue;
        pool.push({
          key, catId,
          catName: M.meta.catsFr[catId] || cat.name || catId,
          color: cat.color || '#38e8ff',
          title: rawTitle || (M.meta.catsFr[catId] || cat.name) + ' #' + (i + 1),
          x: coords[i * 3], y: coords[i * 3 + 1], z: coords[i * 3 + 2],
          checked: false, saveInfo,
        });
      }
    }
    if (!pool.length) {
      M.route = []; M.routeDistM = 0;
      scheduleDraw();
      return;
    }
    let curX = M.playerPos?.x ?? M.cx;
    let curY = M.playerPos?.y ?? M.cy;
    const route = [];
    let totalD = 0;
    const remaining = pool.slice();
    while (route.length < maxStops && remaining.length) {
      let bestIdx = 0, bestD = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const d = Math.hypot(remaining[i].x - curX, remaining[i].y - curY);
        if (d < bestD) { bestD = d; bestIdx = i; }
      }
      const next = remaining.splice(bestIdx, 1)[0];
      totalD += bestD;
      route.push(next);
      curX = next.x; curY = next.y;
    }
    M.route = route;
    M.routeDistM = totalD;
    const routeBtn = document.getElementById('map-route');
    if (routeBtn) routeBtn.textContent = route.length ? `✕ Tournée (${route.length})` : '🧭 Tournée (10)';
    if (route.length) {
      M.selectedPin = route[0];
      renderPopup();
      if (fitToRoute) {
        let minX = M.playerPos?.x ?? route[0].x, maxX = minX, minY = M.playerPos?.y ?? route[0].y, maxY = minY;
        for (const s of route) {
          if (s.x < minX) minX = s.x; if (s.x > maxX) maxX = s.x;
          if (s.y < minY) minY = s.y; if (s.y > maxY) maxY = s.y;
        }
        const w = M.canvas?.clientWidth || 800;
        const h = M.canvas?.clientHeight || 640;
        M.cx = (minX + maxX) / 2;
        M.cy = (minY + maxY) / 2;
        M.mpp = Math.min(30, Math.max(1.2, Math.max((maxX - minX) / (w * 0.72), (maxY - minY) / (h * 0.72))));
      }
    }
    scheduleDraw();
  }

  function clearRoute() {
    M.route = [];
    M.routeDistM = 0;
    const routeBtn = document.getElementById('map-route');
    if (routeBtn) routeBtn.textContent = '🧭 Tournée (10)';
    scheduleDraw();
  }

  const REGIONS = {
    all: null,
    vicedale: { x: -450, y: -400, mpp: 5.5 },
    mariana: { x: -4800, y: -5100, mpp: 8.5 },
    kelly: { x: -6100, y: 3100, mpp: 8.5 },
    leonard: { x: -1100, y: 4200, mpp: 7.5 },
    lummox: { x: -3900, y: 7200, mpp: 8.0 },
  };

  function focusRegion(key) {
    if (key === 'all' || !REGIONS[key]) { fitView(); return; }
    const rg = REGIONS[key];
    M.cx = rg.x; M.cy = rg.y; M.mpp = rg.mpp;
    scheduleDraw();
  }

  function jumpToPlace(item) {
    if (!item) return;
    if (typeof item === 'string') {
      const q = item.trim().toLowerCase();
      // 1. Try official Leonida map places (districts, keys, neighborhoods, towns, counties)
      const places = Array.isArray(M.leonida?.places) ? M.leonida.places : [];
      const lbl = places.find(l => String(l.name || '').toLowerCase() === q)
        || places.find(l => String(l.name || '').toLowerCase().includes(q));
      if (lbl && Number.isFinite(lbl.x) && Number.isFinite(lbl.y)) {
        M.cx = lbl.x; M.cy = lbl.y; M.mpp = 3.2;
        scheduleDraw();
        return;
      }
      // 2. Fallback to search index pins
      const hit = (M.searchIndex || []).find(p => p.titleLow.includes(q));
      if (hit) {
        M.enabled.add(hit.catId);
        M.selectedPin = { ...hit, saveInfo: getSavePinInfo(hit.catId, hit.title), checked: M.checked.has(hit.key) };
        M.cx = hit.x; M.cy = hit.y; M.mpp = 1.6;
        renderPopup();
        scheduleDraw();
      }
      return;
    }
    M.enabled.add(item.catId);
    M.selectedPin = { ...item, saveInfo: getSavePinInfo(item.catId, item.title), checked: M.checked.has(item.key) };
    M.cx = item.x; M.cy = item.y; M.mpp = 1.1;
    scheduleDraw();
  }

  function getSearchIndex() {
    return M.searchIndex || [];
  }

  function focusNearestUnfinished() {
    if (!M.playerPos || !Number.isFinite(M.playerPos.x) || !M.places?.pts) return;
    let best = null;
    let bestD = Infinity;
    for (const catId of M.enabled) {
      const cat = M.catsById[catId];
      const data = M.places.pts[catId];
      if (!cat || !data?.p) continue;
      const coords = data.p, ids = data.id || [], titles = data.t || {};
      const count = Math.floor(coords.length / 3);
      for (let i = 0; i < count; i++) {
        const key = pinKey(catId, i, ids[i]);
        const rawTitle = titles[String(i)] || '';
        const saveInfo = getSavePinInfo(catId, rawTitle, i);
        if (M.checked.has(key) || saveInfo?.status === 'done') continue;
        if (!pinMatchesCardFilter({ catId, saveInfo })) continue;
        const x = coords[i * 3], y = coords[i * 3 + 1], z = coords[i * 3 + 2];
        const d = Math.hypot(x - M.playerPos.x, y - M.playerPos.y);
        if (d < bestD) {
          bestD = d;
          best = {
            key, catId,
            catName: M.meta.catsFr[catId] || cat.name || catId,
            color: cat.color || '#38e8ff',
            title: rawTitle || (M.meta.catsFr[catId] || cat.name) + ' #' + (i + 1),
            x, y, z, checked: false, saveInfo,
          };
        }
      }
    }
    if (!best) return;
    M.selectedPin = best;
    const midX = (M.playerPos.x + best.x) / 2;
    const midY = (M.playerPos.y + best.y) / 2;
    const w = M.canvas?.clientWidth || 800;
    const h = M.canvas?.clientHeight || 640;
    const span = Math.max(Math.abs(best.x - M.playerPos.x) / (w * 0.55), Math.abs(best.y - M.playerPos.y) / (h * 0.55), 1.0);
    M.cx = midX;
    M.cy = midY;
    M.mpp = Math.min(28, Math.max(1.0, span));
    renderPopup();
    scheduleDraw();
  }

  function setFullscreen(on) {
    M.fullscreen = Boolean(on);
    const shell = document.querySelector('.map-shell');
    const fsBtn = document.getElementById('map-fs');
    if (shell) shell.classList.toggle('is-fullscreen', M.fullscreen);
    if (fsBtn) fsBtn.textContent = M.fullscreen ? '✕ Quitter plein écran' : '⛶ Plein écran';
    document.body.style.overflow = M.fullscreen ? 'hidden' : '';
    setTimeout(scheduleDraw, 30);
  }

  async function mount(hostEl, playerPos, mapSync) {
    M.playerPos = playerPos || null;
    M.mapSync = mapSync || {};
    hostEl.innerHTML = `
      <div class="map-shell ${M.fullscreen ? 'is-fullscreen' : ''}">
        <aside class="map-side card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <span style="font-weight:800;font-size:14px;">🗺️ Calques & Lieux</span>
            <span class="badge b-done" style="font-size:10px;">Sync PS5</span>
          </div>
          <input type="search" id="map-cat-search" placeholder="Chercher un lieu (Fleeca, Ajax, sauts…)" value="${esc(M.catSearch)}" style="width:100%;margin-bottom:8px;" />
          <div class="map-presets">
            <button class="pill" data-preset="cards" style="border-color:var(--pink);color:var(--pink);font-weight:700;">🃏 Cartes (482)</button>
            <button class="pill" data-preset="collectibles">Collectibles</button>
            <button class="pill" data-preset="stunts">Cascades</button>
            <button class="pill" data-preset="waink">WAiNK</button>
            <button class="pill" data-preset="activities">Activités</button>
            <button class="pill" data-preset="crime">Crime</button>
            <button class="pill" data-preset="secrets" style="border-color:var(--purple);color:var(--purple);">🔮 Secrets</button>
            <button class="pill" data-preset="shops">🏪 Boutiques</button>
            <button class="pill" data-preset="all">🌟 Tout (5 797)</button>
            <button class="pill" data-preset="clear">Masquer</button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-bottom:8px;">
            <button class="pill ${M.statusFilter === 'all' && !M.hideChecked ? 'active' : ''}" data-mstatus="all" style="font-size:11px;padding:5px 4px;">👁️ Tous</button>
            <button class="pill ${M.statusFilter === 'todo' || M.hideChecked ? 'active' : ''}" data-mstatus="todo" style="font-size:11px;padding:5px 4px;">❌ À faire</button>
            <button class="pill ${M.statusFilter === 'done' && !M.hideChecked ? 'active' : ''}" data-mstatus="done" style="font-size:11px;padding:5px 4px;">✅ Faits</button>
          </div>
          <select id="map-region-select" style="width:100%;margin-bottom:6px;padding:6px 10px;font-size:12px;" title="Zoomer rapidement sur une région">
            <option value="all">🌎 Zoom rapide : Tout Leonida</option>
            <option value="vicedale">🏙️ Vice City & Vice Beach (Vice-Dale)</option>
            <option value="mariana">🏝️ Leonida Keys & Key Lento (Mariana)</option>
            <option value="kelly">⚓ Port Gellhorn & Buckskin (Kelly)</option>
            <option value="leonard">🌴 Ambrosia, Belville & Waning Sands (Leonard)</option>
            <option value="lummox">⛰️ Mount Kalaga & Nord (Lummox)</option>
          </select>
          <select id="map-card-team-select" style="width:100%;margin-bottom:8px;padding:6px 10px;font-size:12px;border-color:rgba(255,95,135,0.45);" title="Filtrer les 480 cartes par set">
            <option value="all">🃏 Cartes : Tous les 18 sets (482)</option>
            <option value="recommended15">⚡ 15 sets recommandés (skip 3 sets durs)</option>
          </select>
          <label class="map-toggle-row">
            <input type="checkbox" id="map-hide-checked" ${M.hideChecked ? 'checked' : ''} />
            <span>Masquer déjà faits (${M.saveDoneActiveCount} save + ${M.checked.size} cochés)</span>
          </label>
          <div id="map-sidebar-list" class="map-side-scroll">Chargement de la carte vectorielle…</div>
          <div class="map-side-foot">
            <button class="btn" id="map-hide-all" style="padding:5px 7px;font-size:11px;" title="Tout décocher">🚫 Vider</button>
            <button class="btn" id="map-open-tracker" style="flex:1;padding:5px 8px;font-size:11px;border-color:var(--cyan);color:var(--cyan);">📊 Suivi (76)</button>
            <button class="btn" id="map-export-checks" style="padding:5px 7px;font-size:11px;" title="Exporter coches">💾</button>
            <button class="btn" id="map-import-checks" style="padding:5px 7px;font-size:11px;" title="Importer coches">📂</button>
            <input type="file" id="map-import-file" accept=".json" style="display:none;" />
          </div>
        </aside>

        <div class="map-stage card">
          <canvas id="leonida-canvas"></canvas>
          <div class="map-legend">
            <span><i style="background:#22c55e"></i> Fait</span>
            <span><i style="background:#f59e0b"></i> Entamé</span>
            <span><i style="background:#ff5f87"></i> Position save</span>
          </div>
          <div class="map-controls">
            <button class="btn" id="map-zoom-in" title="Zoomer (+)">＋</button>
            <button class="btn" id="map-zoom-out" title="Dézoomer (-)">－</button>
            <button class="btn" id="map-fit" title="Vue complète (0)">🗺️ Tout voir</button>
            ${M.playerPos ? `<button class="btn btn-primary" id="map-me" title="Centrer sur ma position">📍 Ma position</button><button class="btn" id="map-nearest" title="Trouver le point non fait le plus proche (N)">🎯 Plus proche</button><select id="map-radius-select" title="Filtrer les points autour de ta position" style="padding:5px 7px;font-size:11.5px;border-radius:8px;background:var(--bg);color:var(--text);border:1px solid ${M.radiusFilter ? 'var(--cyan)' : 'var(--border)'};"><option value="0" ${M.radiusFilter===0?'selected':''}>📍 Rayon : Tout</option><option value="500" ${M.radiusFilter===500?'selected':''}>📍 < 500 m</option><option value="1000" ${M.radiusFilter===1000?'selected':''}>📍 < 1 km</option><option value="2000" ${M.radiusFilter===2000?'selected':''}>📍 < 2 km</option></select>` : ''}
            <button class="btn" id="map-route" title="Tracer un itinéraire optimisé sur les 10 prochains points (R)">${M.route.length ? '✕ Tournée (' + M.route.length + ')' : '🧭 Tournée (10)'}</button>
            <button class="btn ${M.clusterMode ? 'btn-primary' : ''}" id="map-cluster" title="Regrouper automatiquement les points en bulles chiffrées au dézoom">🔵 Clusters</button>
            <button class="btn ${M.showHeatmap ? 'btn-primary' : ''}" id="map-heatmap" title="Afficher les zones les plus denses en objectifs non faits">🔥 Zones</button>
            <button class="btn" id="map-spots-btn" title="Gérer, exporter ou importer tes repères personnels (clic droit sur la carte pour en poser)">📌 Spots (${customSpots.length})</button>
            <button class="btn ${M.rulerMode ? 'btn-primary' : ''}" id="map-ruler" title="Mesurer la distance & temps voiture/hélico entre 2 points (M)">📏 Mesurer</button>
            <button class="btn ${M.theme === 'ps5' || M.theme === 'light' ? 'btn-primary' : ''}" data-mtheme="ps5" title="Carte officielle style Menu Pause PS5 (0,25 m)">🎮 PS5</button>
            <button class="btn ${M.theme === 'dark' ? 'btn-primary' : ''}" data-mtheme="dark" title="Carte PS5 mode Nuit (contraste fort)">🌙 Nuit</button>
            <button class="btn ${M.theme === 'satellite' ? 'btn-primary' : ''}" data-mtheme="satellite" title="Relief Satellite + Routes & Bâtiments PS5">🌍 Satellite</button>
            <button class="btn" id="map-labels" title="Afficher / masquer les villes">🏷️ Villes</button>
            <button class="btn" id="map-fs" title="Plein écran">${M.fullscreen ? '✕ Quitter plein écran' : '⛶ Plein écran'}</button>
            <a class="btn" href="https://mapgenie.io/grand-theft-auto-6/maps/leonida" target="_blank" rel="noopener" style="text-decoration:none;">↗ MapGenie</a>
          </div>
          <div class="map-statusbar">
            <span id="map-pin-count">Chargement de la géométrie vectorielle…</span>
            <span id="map-coords">Glisser pour déplacer • Molette / double-clic pour zoomer</span>
          </div>
          <div id="map-popup" class="map-popup" style="display:none;"></div>
        </div>
      </div>
    `;

    await ensureLoaded();
    rebuildPinCache();
    M.canvas = document.getElementById('leonida-canvas');
    M.ctx = M.canvas.getContext('2d');
    M.lastCamKey = '';

    renderSidebar();
    if (!M.initializedView) fitView();
    else scheduleDraw();
    renderPopup();

    // Controls
    document.getElementById('map-zoom-in').onclick = () => zoomBy(1.55);
    document.getElementById('map-zoom-out').onclick = () => zoomBy(1 / 1.55);
    document.getElementById('map-fit').onclick = () => fitView();
    const meBtn = document.getElementById('map-me');
    if (meBtn && M.playerPos) meBtn.onclick = () => centerOn(M.playerPos.x, M.playerPos.y, 1.6);
    const nearBtn = document.getElementById('map-nearest');
    if (nearBtn) nearBtn.onclick = () => { clearRoute(); focusNearestUnfinished(); };
    const routeBtn = document.getElementById('map-route');
    if (routeBtn) routeBtn.onclick = () => { if (M.route.length) clearRoute(); else buildOptimizedRoute(Number(window.LeonidaSettings?.get('mapTourStops') || 10), true); };
    const radSel = document.getElementById('map-radius-select');
    if (radSel) {
      radSel.onchange = (e) => {
        M.radiusFilter = Number(e.target.value || 0);
        radSel.style.borderColor = M.radiusFilter ? 'var(--cyan)' : 'var(--border)';
        if (M.radiusFilter > 0 && M.playerPos && Number.isFinite(M.playerPos.x)) {
          M.cx = M.playerPos.x;
          M.cy = M.playerPos.y;
          M.mpp = Math.max(1.2, (M.radiusFilter * 2.5) / Math.min(M.canvas?.clientWidth || 800, M.canvas?.clientHeight || 640));
          window.GTA6Tools?.toast?.(`📍 Radar actif : objectifs dans un rayon de ${M.radiusFilter >= 1000 ? (M.radiusFilter / 1000) + ' km' : M.radiusFilter + ' m'}`);
        }
        scheduleDraw();
      };
    }
    const clBtn = document.getElementById('map-cluster');
    if (clBtn) clBtn.onclick = () => {
      M.clusterMode = !M.clusterMode;
      clBtn.classList.toggle('btn-primary', M.clusterMode);
      scheduleDraw();
    };
    const spotsBtn = document.getElementById('map-spots-btn');
    if (spotsBtn) spotsBtn.onclick = () => openCustomSpotsModal();
    const heatBtn = document.getElementById('map-heatmap');
    if (heatBtn) heatBtn.onclick = () => {
      M.showHeatmap = !M.showHeatmap;
      heatBtn.classList.toggle('btn-primary', M.showHeatmap);
      scheduleDraw();
    };
    const rulerBtn = document.getElementById('map-ruler');
    if (rulerBtn) rulerBtn.onclick = () => {
      M.rulerMode = !M.rulerMode;
      if (!M.rulerMode) M.rulerPts = [];
      rulerBtn.classList.toggle('btn-primary', M.rulerMode);
      window.GTA6Tools?.toast?.(M.rulerMode ? '📏 Mode Règle actif : clique 2 points sur la carte' : 'Mode Règle désactivé');
      scheduleDraw();
    };
    const regSel = document.getElementById('map-region-select');
    if (regSel) regSel.onchange = (e) => focusRegion(e.target.value);
    const teamSel = document.getElementById('map-card-team-select');
    if (teamSel) {
      const teams = [...new Set(Object.values(M.mapSync?.cards || {}).map(v => v?.team).filter(Boolean))].sort();
      teams.forEach(tm => {
        const cls = window.LeonidaProTips?.classifyCardSet?.(tm, tm);
        const tag = cls === 'skip' ? ' ⏭️ (dur)' : (cls === 'easy' ? ' ⚡' : '');
        const opt = document.createElement('option');
        opt.value = tm;
        opt.textContent = `🃏 ${tm}${tag}`;
        teamSel.appendChild(opt);
      });
      teamSel.value = M.cardTeamFilter;
      teamSel.onchange = (e) => {
        M.cardTeamFilter = e.target.value;
        if (M.cardTeamFilter !== 'all') M.enabled.add('cards');
        renderSidebar();
        scheduleDraw();
      };
    }
    hostEl.querySelectorAll('[data-mtheme]').forEach(btn => {
      btn.onclick = () => {
        M.theme = btn.dataset.mtheme;
        try { localStorage.setItem(THEME_KEY, M.theme); } catch (_) {}
        hostEl.querySelectorAll('[data-mtheme]').forEach(b => b.classList.toggle('btn-primary', b.dataset.mtheme === M.theme));
        M.lastCamKey = '';
        scheduleDraw();
        if (M.selectedPin) renderPopup();
      };
    });
    const hideAllBtn = document.getElementById('map-hide-all');
    if (hideAllBtn) hideAllBtn.onclick = () => { M.enabled.clear(); M.selectedPin = null; renderPopup(); renderSidebar(); scheduleDraw(); };
    const trkBtn = document.getElementById('map-open-tracker');
    if (trkBtn) trkBtn.onclick = () => openCategoryProgressModal();
    document.getElementById('map-labels').onclick = () => { M.showLabels = !M.showLabels; scheduleDraw(); };
    document.getElementById('map-fs').onclick = () => setFullscreen(!M.fullscreen);
    document.getElementById('map-hide-checked').onchange = (e) => {
      M.hideChecked = e.target.checked;
      M.statusFilter = e.target.checked ? 'todo' : 'all';
      hostEl.querySelectorAll('[data-mstatus]').forEach(b => b.classList.toggle('active', b.dataset.mstatus === M.statusFilter));
      scheduleDraw();
    };
    hostEl.querySelectorAll('[data-mstatus]').forEach(btn => {
      btn.onclick = () => {
        M.statusFilter = btn.dataset.mstatus;
        M.hideChecked = (M.statusFilter === 'todo');
        const cb = document.getElementById('map-hide-checked');
        if (cb) cb.checked = M.hideChecked;
        hostEl.querySelectorAll('[data-mstatus]').forEach(b => b.classList.toggle('active', b.dataset.mstatus === M.statusFilter));
        scheduleDraw();
      };
    });
    document.getElementById('map-cat-search').oninput = (e) => { M.catSearch = e.target.value; renderSidebar(); };
    hostEl.querySelectorAll('[data-preset]').forEach(btn => {
      btn.onclick = () => applyPreset(btn.dataset.preset);
    });

    // Export / Import manual checkmarks
    document.getElementById('map-export-checks').onclick = () => {
      const blob = new Blob([JSON.stringify([...M.checked], null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'gta6-tracker-coches.json';
      a.click();
    };
    document.getElementById('map-import-checks').onclick = () => document.getElementById('map-import-file').click();
    document.getElementById('map-import-file').onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const arr = JSON.parse(await f.text());
        if (Array.isArray(arr)) {
          arr.forEach(k => M.checked.add(String(k)));
          saveChecked();
          renderSidebar();
          renderPopup();
          scheduleDraw();
        }
      } catch (_) {}
    };

    // Pan, zoom, double-click & click
    M.canvas.onwheel = (e) => {
      e.preventDefault();
      const rect = M.canvas.getBoundingClientRect();
      zoomBy(e.deltaY < 0 ? 1.25 : 1 / 1.25, e.clientX - rect.left, e.clientY - rect.top);
    };
    M.canvas.ondblclick = (e) => {
      const rect = M.canvas.getBoundingClientRect();
      zoomBy(2.0, e.clientX - rect.left, e.clientY - rect.top);
    };
    M.canvas.oncontextmenu = (e) => {
      e.preventDefault();
      const rect = M.canvas.getBoundingClientRect();
      const [wx, wy] = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
      const name = prompt('📌 Nom de ton nouveau repère perso (clic droit) :', 'Spot perso #' + (customSpots.length + 1));
      if (name === null) return;
      const icons = ['⭐', '🚗', '💰', '⚠️', '🎯', '🔥'];
      const icon = icons[customSpots.length % icons.length];
      const sp = { id: 'sp_' + Date.now(), title: (name.trim() || 'Mon spot'), icon, x: Math.round(wx), y: Math.round(wy) };
      customSpots.push(sp);
      saveCustomSpots();
      const sb = document.getElementById('map-spots-btn');
      if (sb) sb.textContent = `📌 Spots (${customSpots.length})`;
      M.selectedPin = {
        key: 'spot:' + sp.id, catId: 'custom', catName: 'Mon spot perso', color: '#facc15',
        title: `${sp.icon} ${sp.title}`, x: sp.x, y: sp.y, z: 0, checked: false, saveInfo: null, spotId: sp.id,
      };
      window.GTA6Tools?.toast?.(`📌 Repère « ${sp.title} » enregistré !`);
      renderPopup();
      scheduleDraw();
    };
    M.canvas.onpointerdown = (e) => {
      if (e.button !== 0) return;
      M.dragging = true;
      M.dragMoved = false;
      M.dragStartX = e.clientX;
      M.dragStartY = e.clientY;
      M.startCx = M.cx;
      M.startCy = M.cy;
      M.canvas.setPointerCapture(e.pointerId);
    };
    M.canvas.onpointermove = (e) => {
      const rect = M.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      if (M.dragging) {
        const dx = e.clientX - M.dragStartX;
        const dy = e.clientY - M.dragStartY;
        if (Math.hypot(dx, dy) > 4) M.dragMoved = true;
        M.cx = M.startCx - dx * M.mpp;
        M.cy = M.startCy + dy * M.mpp;
        scheduleDraw();
        return;
      }
      const [wx, wy] = screenToWorld(mx, my);
      const coordEl = document.getElementById('map-coords');
      const findClusterAt = (x, y) => {
        for (let i = M.visibleClusters.length - 1; i >= 0; i--) {
          const cl = M.visibleClusters[i];
          if (Math.hypot(cl.sx - x, cl.sy - y) <= cl.r + 3) return cl;
        }
        return null;
      };
      const hitCl = findClusterAt(mx, my);
      const hit = hitCl ? null : findPinAt(mx, my);
      M.canvas.style.cursor = (hit || hitCl) ? 'pointer' : 'grab';
      if (coordEl) {
        coordEl.textContent = hitCl
          ? `🔵 Cluster : ${hitCl.count} points groupés — clique pour zoomer`
          : (hit
              ? `${hit.catName} : ${hit.title} (X ${Math.round(hit.x)}, Y ${Math.round(hit.y)})`
              : `Curseur : X ${Math.round(wx)}, Y ${Math.round(wy)}`);
      }
      if ((hit?.key || null) !== (M.hoveredPin?.key || null)) {
        M.hoveredPin = hit;
        scheduleDraw();
      }
    };
    M.canvas.onpointerup = (e) => {
      if (!M.dragging) return;
      M.dragging = false;
      if (!M.dragMoved) {
        const rect = M.canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        if (M.rulerMode) {
          const [wx, wy] = screenToWorld(mx, my);
          if (M.rulerPts.length >= 2) M.rulerPts = [{ x: wx, y: wy }];
          else M.rulerPts.push({ x: wx, y: wy });
          scheduleDraw();
          return;
        }
        for (let i = M.visibleClusters.length - 1; i >= 0; i--) {
          const cl = M.visibleClusters[i];
          if (Math.hypot(cl.sx - mx, cl.sy - my) <= cl.r + 3) {
            M.cx = cl.wx;
            M.cy = cl.wy;
            M.mpp = Math.max(1.2, M.mpp * 0.35);
            scheduleDraw();
            return;
          }
        }
        const hit = findPinAt(mx, my);
        M.selectedPin = hit;
        renderPopup();
        scheduleDraw();
      }
    };
    if (!M.keyBound) {
      M.keyBound = true;
      window.addEventListener('resize', scheduleDraw);
      window.addEventListener('paste', (e) => {
        if (!M.selectedPin || !document.getElementById('leonida-canvas')) return;
        const items = e.clipboardData?.items || [];
        for (const it of items) {
          if (it.type && it.type.startsWith('image/')) {
            const f = it.getAsFile();
            if (f && typeof M._uploadCustomPhotoFile === 'function') {
              e.preventDefault();
              M._uploadCustomPhotoFile(f);
            }
            break;
          }
        }
      });
      window.addEventListener('keydown', (e) => {
        const tag = (e.target?.tagName || '').toLowerCase();
        const inInput = tag === 'input' || tag === 'textarea' || tag === 'select';
        if (e.key === 'Escape') {
          if (M.selectedPin) { M.selectedPin = null; renderPopup(); scheduleDraw(); }
          else if (M.fullscreen) setFullscreen(false);
          return;
        }
        if (inInput || e.ctrlKey || e.metaKey || e.altKey || !document.getElementById('leonida-canvas')) return;
        if (e.key === 'f' || e.key === 'F') setFullscreen(!M.fullscreen);
        else if (e.key === ' ' && M.selectedPin && M.selectedPin.catId !== 'custom' && typeof M._markDoneAndJumpNext === 'function') {
          e.preventDefault();
          M._markDoneAndJumpNext();
        }
        else if (e.key === 'n' || e.key === 'N') { clearRoute(); focusNearestUnfinished(); }
        else if (e.key === 'r' || e.key === 'R') {
          const stops = Number(window.LeonidaSettings?.get('mapTourStops') || 10);
          if (M.route.length) clearRoute(); else buildOptimizedRoute(stops, true);
        }
        else if (e.key === 'm' || e.key === 'M') {
          const rb = document.getElementById('map-ruler');
          if (rb) rb.click();
        }
        else if (e.key === '+' || e.key === '=') zoomBy(1.4);
        else if (e.key === '-' || e.key === '_') zoomBy(1 / 1.4);
        else if (e.key === '0') fitView();
      });
    }
  }

  function focusNearest() { clearRoute(); focusNearestUnfinished(); }
  function toggleTour() {
    const stops = Number(window.LeonidaSettings?.get('mapTourStops') || 10);
    if (M.route.length) clearRoute(); else buildOptimizedRoute(stops, true);
  }
  window.addEventListener('leonida:settings-changed', (e) => {
    const c = e.detail || {};
    if (c.mapTheme && M.theme !== c.mapTheme) {
      M.theme = c.mapTheme;
      M.lastCamKey = '';
      document.querySelectorAll('[data-mtheme]').forEach(b => b.classList.toggle('btn-primary', b.dataset.mtheme === M.theme));
    }
    if (typeof c.mapHideDone === 'boolean') M.hideChecked = c.mapHideDone;
    if (typeof c.mapShowLabels === 'boolean') { M.showLabels = c.mapShowLabels; M.lastCamKey = ''; }
    scheduleDraw();
  });

  function openCustomSpotsModal() {
    const ov = document.createElement('div');
    ov.className = 'cmd-overlay';
    ov.style.paddingTop = '6vh';
    const drawList = () => {
      ov.innerHTML = `
        <div class="card cmd-modal" style="width:600px;max-width:94vw;max-height:80vh;overflow-y:auto;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <div>
              <div style="font-size:17px;font-weight:900;">📌 Mes Repères Personnels (${customSpots.length})</div>
              <div style="font-size:11.5px;color:var(--muted);">Fais un <b>clic droit</b> n’importe où sur la carte PS5 pour poser un nouveau repère !</div>
            </div>
            <button class="btn" id="sp-close">✕</button>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
            <button class="btn" id="sp-export" style="font-size:12px;">📤 Exporter mes spots (.json)</button>
            <button class="btn" id="sp-import" style="font-size:12px;">📥 Importer spots d’un pote</button>
            <input type="file" id="sp-file" accept=".json,application/json" style="display:none;" />
          </div>
          ${customSpots.length ? `
            <div class="item-list">
              ${customSpots.map((sp, i) => `
                <div class="item-pill">
                  <div>
                    <div><b>${esc(sp.icon || '⭐')} ${esc(sp.title)}</b></div>
                    <div class="item-desc">X ${sp.x}, Y ${sp.y}</div>
                  </div>
                  <div style="display:flex;gap:5px;">
                    <button class="btn btn-primary" data-spgo="${i}" style="padding:4px 9px;font-size:11.5px;">📍 Aller</button>
                    <button class="btn" data-spdel="${i}" style="padding:4px 8px;font-size:11.5px;color:#fda4af;">🗑️</button>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : '<div class="empty">Aucun repère perso encore posé. Fais clic droit sur la carte PS5 !</div>'}
        </div>
      `;
      ov.querySelector('#sp-close').onclick = () => ov.remove();
      ov.querySelector('#sp-export').onclick = () => {
        const blob = new Blob([JSON.stringify(customSpots, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'leonida-mes-spots.json';
        a.click();
        window.GTA6Tools?.toast?.('📤 Repères exportés !');
      };
      ov.querySelector('#sp-import').onclick = () => ov.querySelector('#sp-file').click();
      ov.querySelector('#sp-file').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        try {
          const arr = JSON.parse(await f.text());
          if (Array.isArray(arr)) {
            arr.forEach(x => { if (x && Number.isFinite(x.x) && Number.isFinite(x.y)) customSpots.push({ id: 'sp_' + Date.now() + '_' + Math.random(), title: String(x.title || 'Spot'), icon: String(x.icon || '⭐'), x: Number(x.x), y: Number(x.y) }); });
            saveCustomSpots();
            const sb = document.getElementById('map-spots-btn');
            if (sb) sb.textContent = `📌 Spots (${customSpots.length})`;
            scheduleDraw();
            drawList();
            window.GTA6Tools?.toast?.(`📥 ${arr.length} repère(s) importé(s) !`);
          }
        } catch (_) {}
      };
      ov.querySelectorAll('[data-spgo]').forEach(b => {
        b.onclick = () => {
          const sp = customSpots[Number(b.dataset.spgo)];
          if (!sp) return;
          ov.remove();
          centerOn(sp.x, sp.y, 1.0);
        };
      });
      ov.querySelectorAll('[data-spdel]').forEach(b => {
        b.onclick = () => {
          customSpots.splice(Number(b.dataset.spdel), 1);
          saveCustomSpots();
          const sb = document.getElementById('map-spots-btn');
          if (sb) sb.textContent = `📌 Spots (${customSpots.length})`;
          scheduleDraw();
          drawList();
        };
      });
    };
    ov.onclick = (e) => { if (e.target === ov) ov.remove(); };
    document.body.appendChild(ov);
    drawList();
  }

  function startCustomZoneTour(zone) {
    if (!zone || !Array.isArray(zone.todoPins) || !zone.todoPins.length) return;
    const pool = [...zone.todoPins];
    const cats = new Set(pool.map(p => p.catId).filter(Boolean));
    cats.forEach(c => M.enabled.add(c));
    let curX = zone.x, curY = zone.y;
    const tour = [];
    let totD = 0;
    while (pool.length && tour.length < 10) {
      let bi = 0, bd = Infinity;
      for (let i = 0; i < pool.length; i++) {
        const d = Math.hypot(pool[i].x - curX, pool[i].y - curY);
        if (d < bd) { bd = d; bi = i; }
      }
      const nxt = pool.splice(bi, 1)[0];
      totD += bd;
      tour.push(nxt);
      curX = nxt.x; curY = nxt.y;
    }
    M.route = tour;
    M.routeDistM = totD;
    M.cx = zone.x; M.cy = zone.y; M.mpp = 3.2;
    const rb = document.getElementById('map-route');
    if (rb) rb.textContent = `✕ Tournée (${tour.length})`;
    renderSidebar();
    scheduleDraw();
    window.GTA6Tools?.toast?.(`🧭 Tournée « ${zone.name} » : ${tour.length} objectifs (${(totD / 1000).toFixed(1).replace('.', ',')} km) !`);
  }

  function focusXY(x, y, catId) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (catId) M.enabled.add(catId);
    M.cx = x;
    M.cy = y;
    M.mpp = 1.25;
    scheduleDraw();
  }

  return { mount, focusCategory, focusXY, applyPreset, ensureLoaded, getSearchIndex, jumpToPlace, jumpToCard, buildOptimizedRoute, startCustomZoneTour, focusNearest, toggleTour };
})();
