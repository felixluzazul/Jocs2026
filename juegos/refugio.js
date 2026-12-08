"use strict";

/* ===================================================================
   JUEGO 7: REFUGIO (Idle arcade de supervivencia invernal cenital)
   =================================================================== */

function createRefugioGame() {
  const BEST_KEY = 'trazo_arcade_refugio_best';
  const SAVE_KEY = 'trazo_arcade_refugio_save_v2';
  const TWO_PI = Math.PI * 2;
  const SECTOR_SIZE = 760;
  const DAY_SEC = 48; // 1 día = 48 s (16 s trabajo · 16 s consumo · 16 s sueño)
  const MAX_XP = 25;
  const DELIVERIES_PER_XP = 5;
  const HQ_XP_CAPS = [0, 9, 19, 25];
  const HQ_WORKER_CAPS = [0, 1, 2, 3];
  const SCHOOL_XP_CAPS = [0, 3, 6, 10]; // XP inicial que aporta Escuela (Nv.1..3)
  const WORK_TICKS = [2.0, 4.0, 6.0, 7.8]; // 4 entregas visibles por turno de 8h
  const BUILDER_DAY_WAGE = 5; // 5🪙 por jornada de 8h (1.25🪙 cada 2h)
  const BUILD_CREW_CAPS = [0, 1, 2, 3]; // obreros diarios por obra según nivel destino (8h / 16h / 24h)
  const PLAYER_BUILD_RATE = 1.0; // horas de obra por segundo real pisando el solar (0🪙)
  const HAUL_CAP_PER_TICK = 7; // unidades que reparte un desempleado cada bloque de 2h
  const HQ_OUT_CAP_BASE = 28; // tope de muelle por nivel de sede si no hay porteadores
  const TRANSFORM_TARGETS = {
    tailor_hq: { pelt: 8 },
    smithy_hq: { iron: 8, coal: 8 },
    tavern_hq: { food: 6, wood: 6 }
  };
  const OVERTIME_MULT = 1.35; // +35% por 4h extra cuando no hay desempleados
  const OVERTIME_MORAL_COST = 6;
  const WAREHOUSE_RADII = [380, 490, 620];
  const MAX_DRAWN_AGENTS = 32;
  const MAX_PARTICLES = 90;
  const MAX_FLYING = 44;

  const PRICES = {
    food: 3,
    heat: 2,
    clothes: 9, // cada 3 días (~3/día)
    leisure: 3,
    imports: 5
  };
  const IMPORT_WHOLESALE = 3;

  // 10 recursos de almacén + fish/meat crudos que se convierten en food al depositar
  const STOCK_KEYS = ['wood', 'coal', 'iron', 'pelt', 'food', 'clothes', 'tools', 'steel', 'leisure', 'imports'];
  const RES_INFO = {
    wood:    { label: 'Madera',    short: 'Mad.', color: '#92400E', light: '#D97706', dark: '#5C2606', expVal: 2.0, heat: 7,  carry: true },
    fish:    { label: 'Pescado',   short: 'Pesc.',color: '#0284C7', light: '#7DD3FC', dark: '#075985', expVal: 2.5, heat: 0,  carry: true, toFood: 1 },
    coal:    { label: 'Carbón',    short: 'Carb.',color: '#1E293B', light: '#64748B', dark: '#0F172A', expVal: 4.5, heat: 13, carry: true },
    meat:    { label: 'Carne',     short: 'Carne',color: '#DC2626', light: '#FCA5A5', dark: '#991B1B', expVal: 5.0, heat: 0,  carry: true, toFood: 2 },
    pelt:    { label: 'Piel',      short: 'Piel', color: '#A16207', light: '#FDE047', dark: '#713F12', expVal: 4.5, heat: 0,  carry: true },
    iron:    { label: 'Hierro',    short: 'Hier.',color: '#475569', light: '#CBD5E1', dark: '#1E293B', expVal: 5.5, heat: 0,  carry: true },
    food:    { label: 'Comida',    short: 'Com.', color: '#059669', light: '#6EE7B7', dark: '#065F46', expVal: 2.5, heat: 0,  carry: true },
    clothes: { label: 'Trajes',    short: 'Traj.',color: '#7C3AED', light: '#C4B5FD', dark: '#5B21B6', expVal: 7.0, heat: 0,  carry: false },
    tools:   { label: 'Herram.',   short: 'Herr.',color: '#EA580C', light: '#FDBA74', dark: '#9A3412', expVal: 12.0,heat: 0,  carry: true },
    steel:   { label: 'Acero',     short: 'Acer.',color: '#0F766E', light: '#5EEAD4', dark: '#115E59', expVal: 18.0,heat: 0,  carry: true },
    leisure: { label: 'Ocio',      short: 'Ocio', color: '#DB2777', light: '#F9A8D4', dark: '#9D174D', expVal: 1.2, heat: 0,  carry: false },
    imports: { label: 'Import.',   short: 'Imp.', color: '#CA8A04', light: '#FEF08A', dark: '#854D0E', expVal: 0,   heat: 0,  carry: false }
  };

  // Reserva mínima de exportación: 2 meses (60 días) de consumo real del núcleo
  const EXPORT_RESERVE_DAYS = 60;
  const EXPORT_ORDER = ['steel', 'tools', 'clothes', 'iron', 'coal', 'pelt', 'food', 'wood', 'leisure'];
  const IMPORT_ORDER = ['food', 'coal', 'wood', 'clothes', 'iron', 'pelt', 'tools', 'steel', 'imports'];
  // Exploración más pausada y escalada por distancia al núcleo (d=1 -> 15%/d ≈ 6,7d; d=2 -> 5,9%/d ≈ 17d)
  const SCOUT_BASE_EXP_DAY = 15;
  const SCOUT_DIST_EXP = 1.35;

  // Vivienda: 3 niveles con coste en materiales + horas de obra (0🪙 directas; combustible lo compran y llevan los inquilinos)
  const HOUSE_LEVELS = [
    null,
    { name: 'Cabaña',     cap: 4, rent: 4,  maintCoins: 5,  maintRes: {}, heatDisc: 0.0, cost: { wood: 12 }, workHours: 24, color: '#B45309' },
    { name: 'Aislada',    cap: 6, rent: 8,  maintCoins: 16, maintRes: {}, heatDisc: 0.3, cost: { wood: 16, coal: 6, tools: 2 }, workHours: 72, color: '#0369A1' },
    { name: 'Térmica',    cap: 8, rent: 12, maintCoins: 32, maintRes: {}, heatDisc: 0.5, cost: { wood: 20, tools: 4, steel: 4 }, workHours: 144, color: '#0F766E' }
  ];

  const HOUSE_OFFSETS = [
    { dx: -150, dy: 96 },
    { dx: 0,    dy: 145 },
    { dx: 150,  dy: 96 }
  ];

  // 10 sedes de trabajo (Nv.1: 1 trab/XP9 · Nv.2: 2 trab/XP19 · Nv.3: 3 trab/XP25)
  // Coste solo en materiales + horas de obra (mín. 3–5d en Nv.1, 4–12d en Nv.2 y 5–21d en Nv.3)
  // schoolReq: nivel mínimo de Escuela (arquitecto) para cada nivel [null, Nv.1, Nv.2, Nv.3]
  const HQ_DEFS = [
    { id: 'wood_hq',   name: 'Tala',          short: 'Tala',  glyph: '🌲', color: '#92400E', dx: -235, dy: -125, role: 'Trae madera del bosque',
      recipe: '→ 8,5 Mad./día (+25% con bosque)', gatherBiomes: ['forest'], gatherRes: 'wood',
      schoolReq: [null, 0, 1, 2],
      workHours: [0, 24, 64, 120],
      costs: [null, { wood: 8 }, { wood: 12, tools: 1 }, { wood: 18, tools: 3, steel: 2 }] },
    { id: 'fish_hq',   name: 'Pesca',         short: 'Pesca', glyph: '🐟', color: '#0284C7', dx: 235,  dy: -125, role: 'Trae pescado (comida)',
      recipe: '→ 6,8 Com./día (+28% con lago/fiordo)', gatherBiomes: ['lake', 'fjord'], gatherRes: 'fish',
      schoolReq: [null, 0, 1, 2],
      workHours: [0, 24, 64, 120],
      costs: [null, { wood: 10 }, { wood: 12, tools: 1 }, { wood: 18, tools: 3, steel: 2 }] },
    { id: 'mine_hq',   name: 'Mina',          short: 'Mina',  glyph: '⛏', color: '#334155', dx: -78,  dy: -242, role: 'Extrae carbón y hierro',
      recipe: '→ 5,4 Carb. + 3,8 Hier./día (+35% veta)', gatherBiomes: ['coal', 'iron'], gatherRes: 'coal',
      schoolReq: [null, 0, 1, 3],
      workHours: [0, 32, 80, 144],
      costs: [null, { wood: 14 }, { wood: 16, tools: 2 }, { wood: 20, tools: 4, steel: 3 }] },
    { id: 'ranch_hq',  name: 'Ganadería',     short: 'Ganad.',glyph: '🐄', color: '#B91C1C', dx: -275, dy: 25,   role: 'Produce carne y piel',
      recipe: '→ 7,4 Com. + 4,4 Piel/día (+28% páramo)', gatherBiomes: ['hunt'], gatherRes: 'meat',
      schoolReq: [null, 0, 1, 3],
      workHours: [0, 32, 80, 144],
      costs: [null, { wood: 16 }, { wood: 16, tools: 2 }, { wood: 20, tools: 4, steel: 3 }] },
    { id: 'tailor_hq', name: 'Sastrería',     short: 'Sastr.',glyph: '🧥', color: '#7C3AED', dx: 275,  dy: 25,   role: 'Piel → Trajes de abrigo',
      recipe: '1 Piel → 1,5 Trajes (reparto por libres)',
      schoolReq: [null, 1, 2, 3],
      workHours: [0, 32, 80, 144],
      costs: [null, { wood: 14, pelt: 4 }, { wood: 16, tools: 2 }, { wood: 20, tools: 3, steel: 3 }] },
    { id: 'smithy_hq', name: 'Herrería',      short: 'Herr.', glyph: '⚒', color: '#EA580C', dx: -230, dy: 180,  role: 'Hierro+Carbón → Herr. y Acero',
      recipe: '1 Hier.+1 Carb. → Herr. · 2:2 → Acero',
      schoolReq: [null, 1, 2, 3],
      workHours: [0, 40, 96, 168],
      costs: [null, { wood: 18, coal: 6, iron: 5 }, { wood: 18, iron: 8, tools: 2 }, { wood: 22, tools: 4, steel: 4 }] },
    { id: 'tavern_hq', name: 'Taberna (Ocio)',short: 'Ocio',  glyph: '♪',  color: '#DB2777', dx: 230,  dy: 180,  role: 'Comida+Madera → Ocio',
      recipe: '1 Com.+1 Mad. → 6,2 Ocio (+6 moral)',
      schoolReq: [null, 1, 2, 3],
      workHours: [0, 32, 80, 144],
      costs: [null, { wood: 16 }, { wood: 18, tools: 2 }, { wood: 22, tools: 3, steel: 3 }] },
    { id: 'school_hq', name: 'Escuela',       short: 'Escuel.',glyph: '📚', color: '#2563EB', dx: -78,  dy: 248,  role: 'Eleva XP inicial y habilita arquitectos',
      recipe: 'XP inicial 3/6/10 · Amplía límite de sedes y campos',
      schoolReq: [null, 0, 0, 0],
      workHours: [0, 32, 80, 168],
      costs: [null, { wood: 14 }, { wood: 18, tools: 2 }, { wood: 22, tools: 3, steel: 2 }] },
    { id: 'export_hq', name: 'Comercio Exterior', short: 'Com.Ext', glyph: '⇄', color: '#059669', dx: 78, dy: 248, role: 'Exporta, importa y enlaza núcleos lejanos',
      recipe: 'Trueque (>60d) o 🪙 · caravanas auto entre núcleos',
      schoolReq: [null, 0, 1, 2],
      workHours: [0, 24, 72, 144],
      costs: [null, { wood: 12 }, { wood: 16, tools: 2 }, { wood: 20, tools: 3, steel: 3 }] },
    { id: 'scout_hq',  name: 'Exploradores',  short: 'Expl.', glyph: '🧭', color: '#0891B2', dx: 78,   dy: -242, role: 'Caza libre + revela mapa',
      recipe: '→ 4,8 Com. + 3,2 Piel/día · niebla 15%/d (más lento lejos)',
      schoolReq: [null, 0, 1, 2],
      workHours: [0, 24, 72, 144],
      costs: [null, { wood: 12 }, { wood: 16, tools: 2 }, { wood: 20, tools: 3, steel: 3 }] }
  ];
  const HQ_MAP = {};
  for (let i = 0; i < HQ_DEFS.length; i++) HQ_MAP[HQ_DEFS[i].id] = HQ_DEFS[i];

  // Mejoras de campos de explotación (sectores explorados adyacentes) — 0🪙 directas, obra por salarios
  const FIELD_UPGS = [
    null,
    { name: 'Acondicionado', bonus: 0.25, regen: 1.3,  extraDrop: 0, schoolReq: 0, workHours: 24, cost: { wood: 16 } },
    { name: 'Mecanizado',    bonus: 0.55, regen: 1.65, extraDrop: 1, schoolReq: 1, workHours: 56, cost: { wood: 22, coal: 6, tools: 2 } },
    { name: 'Intensivo',     bonus: 0.90, regen: 2.1,  extraDrop: 1, schoolReq: 2, workHours: 96, cost: { wood: 28, tools: 4, steel: 2 } }
  ];

  const SCHOOL_ARCH_INFO = [
    'Sin Escuela: básicas y Com.Ext. hasta Nv.1 · talleres bloqueados',
    'Arquitecto I: básicas/Com.Ext. Nv.2 · talleres Nv.1 · campos Nv.2',
    'Arquitecto II: Tala/Pesca/Com.Ext./Expl. Nv.3 · talleres Nv.2 · campos Nv.3',
    'Maestro Arquitecto: todas las sedes y campos hasta Nv.3'
  ];

  const PLAYER_UPGS = {
    bag:   [null, { label: 'Mochila I (13)',   cost: { wood: 12, pelt: 2 }, cap: 13 }, { label: 'Mochila II (19)',  cost: { pelt: 6, tools: 2 }, cap: 19 }, { label: 'Mochila III (26)', cost: { pelt: 10, steel: 2, clothes: 2 }, cap: 26 }],
    boots: [null, { label: 'Botas I (+20%)',   cost: { pelt: 4, wood: 6 },  sp: 260 }, { label: 'Botas II (+42%)',  cost: { pelt: 8, tools: 2 }, sp: 310 }, { label: 'Botas III (+68%)', cost: { clothes: 4, steel: 2 }, sp: 365 }],
    cart:  [null, { label: 'Trineo I (+10 · ½ peso)', cost: { wood: 18, pelt: 6, tools: 1 }, bonusCap: 10, slow: 0.12 }, { label: 'Carreta II (+22 · 0 peso)', cost: { wood: 28, tools: 3, steel: 2 }, bonusCap: 22, slow: 0 }],
    range: [null, { label: 'Almacén R490',     cost: { wood: 18, tools: 2 }, r: 490 }, { label: 'Almacén R620', cost: { wood: 26, steel: 2, tools: 3 }, r: 620 }]
  };

  const BIOME_DEFS = {
    valley: { name: 'Valle del Horno', bg: '#E3ECF5', accent: '#CBD5E1', primary: 'wood', hqLabel: 'Núcleo' },
    forest: { name: 'Bosque Boreal',   bg: '#DCE9E4', accent: '#94B8A8', primary: 'wood', hqLabel: 'Tala' },
    lake:   { name: 'Lago Helado',     bg: '#D6E9F5', accent: '#7DD3FC', primary: 'fish', hqLabel: 'Pesca' },
    coal:   { name: 'Garganta Negra',  bg: '#DCE1E8', accent: '#94A3B8', primary: 'coal', hqLabel: 'Mina' },
    iron:   { name: 'Risco Férreo',    bg: '#DFE3EA', accent: '#9CA3AF', primary: 'iron', hqLabel: 'Mina' },
    hunt:   { name: 'Páramo Silvestre',bg: '#EAE5DF', accent: '#CBB9A6', primary: 'meat', hqLabel: 'Ganadería' },
    fjord:  { name: 'Fiordo Blanco',   bg: '#D5E7F0', accent: '#67B8D6', primary: 'fish', hqLabel: 'Pesca' }
  };

  const HUB_NAMES = [
    'Valle del Horno', 'Puesto Norte', 'Fiordo Sur', 'Risco Blanco', 'Paso Férreo',
    'Aldea Boreal', 'Cima Ceniza', 'Puerto Escarcha', 'Hoyo Negro', 'Vega Bruma',
    'Bastión Hielo', 'Caleta Grava', 'Estación Alba', 'Fuerte Brasa', 'Colina Pino'
  ];

  const MILESTONES = [
    { id: 'house1',  label: 'Primera cabaña construida',       check: () => countTotalHouses() >= 1 },
    { id: 'pop10',   label: '10 habitantes en la red',         check: () => getTotalPop() >= 10 },
    { id: 'export1', label: 'Primera exportación exterior',    check: () => stats.exportsDone >= 1 },
    { id: 'steel1',  label: 'Primer lingote de acero forjado', check: () => stats.steelMade >= 1 },
    { id: 'scout1',  label: 'Primer sector revelado',          check: () => stats.sectorsRevealed >= 1 },
    { id: 'hub2',    label: 'Segundo asentamiento fundado',    check: () => hubs.length >= 2 },
    { id: 'trade1',  label: 'Primera conexión entre núcleos',  check: () => tradeRoutes.length >= 1 || hasAnyTouchingWarehouses() },
    { id: 'pop25',   label: '25 habitantes prosperando',       check: () => getTotalPop() >= 25 },
    { id: 'hub3',    label: 'Red de 3 núcleos invernales',     check: () => hubs.length >= 3 },
    { id: 'pop50',   label: '50 habitantes en el gran hielo',  check: () => getTotalPop() >= 50 },
    { id: 'day15',   label: '15 días sobrevividos',            check: () => day >= 15 }
  ];

  /* -------------------- Utilidades y guardado -------------------- */

  function hash2(seed, gx, gy) {
    let h = (seed ^ Math.imul(gx, 374761393) ^ Math.imul(gy, 668265263)) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
  }

  function makePrng(seed) {
    let a = (seed >>> 0) || 1;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function skey(gx, gy) {
    return `${gx},${gy}`;
  }

  function ringOf(gx, gy) {
    return Math.max(Math.abs(gx), Math.abs(gy));
  }

  function emptyStock() {
    const o = {};
    for (let i = 0; i < STOCK_KEYS.length; i++) o[STOCK_KEYS[i]] = 0;
    return o;
  }

  function rankName(xp) {
    if (xp >= 20) return 'Maestro';
    if (xp >= 10) return 'Oficial';
    return 'Aprendiz';
  }

  function rankColor(xp) {
    if (xp >= 20) return '#B45309';
    if (xp >= 10) return '#0369A1';
    return '#475569';
  }

  function workerXp(w, hqLvl) {
    const raw = Math.floor((w.deliveries || 0) / DELIVERIES_PER_XP);
    const cap = hqLvl > 0 ? (HQ_XP_CAPS[hqLvl] || MAX_XP) : MAX_XP;
    return Math.min(cap, Math.min(MAX_XP, raw));
  }

  function workerWage(xp) {
    return 5 + Math.max(0, Math.min(MAX_XP, xp)); // 5..30🪙/día (+1 por cada 5 entregas, máx +25)
  }

  function workerProdMult(xp) {
    return 1 + Math.max(0, Math.min(MAX_XP, xp)) * 0.07; // ×1.00 .. ×2.75
  }

  function formatCostHtml(cost, paid) {
    const parts = [];
    if (cost.coins > 0) {
      const rem = Math.max(0, Math.ceil(cost.coins - (paid && paid.coins || 0)));
      if (rem > 0) parts.push(`${rem}🪙`);
    }
    for (const k of Object.keys(cost)) {
      if (k === 'coins') continue;
      const rem = Math.max(0, Math.ceil(cost[k] - (paid && paid[k] || 0)));
      if (rem > 0) parts.push(`${rem} ${RES_INFO[k] ? RES_INFO[k].short : k}`);
    }
    return parts.length ? parts.join(' · ') : 'Listo';
  }

  function getSiteCrewCap(obj) {
    const nextLvl = Math.max(1, Math.min(3, ((obj && obj.level) || 0) + 1));
    return BUILD_CREW_CAPS[nextLvl] || 1;
  }

  function getSiteDailyCap(obj) {
    return getSiteCrewCap(obj) * 8;
  }

  function getSiteDayDone(obj, dayNum = day) {
    if (!obj || obj.workDay !== dayNum) return 0;
    return Math.max(0, obj.dayHoursDone || 0);
  }

  function getSiteDayRemaining(obj, dayNum = day) {
    return Math.max(0, getSiteDailyCap(obj) - getSiteDayDone(obj, dayNum));
  }

  function formatDaysCompact(val) {
    const r = Math.round(val * 10) / 10;
    return Math.abs(r - Math.round(r)) < 0.05 ? String(Math.round(r)) : r.toFixed(1).replace('.', ',');
  }

  function formatWorkDuration(workHours, nextLvl = 1) {
    const crew = BUILD_CREW_CAPS[Math.max(1, Math.min(3, nextLvl || 1))] || 1;
    const minD = workHours / (crew * 8);
    const maxD = workHours / 8;
    if (crew <= 1) return `${workHours}h (${formatDaysCompact(maxD)}d · 1 obr.)`;
    return `${workHours}h (${formatDaysCompact(minD)}–${formatDaysCompact(maxD)}d · máx. ${crew} obr.)`;
  }

  function getHubSchoolLevel(hub) {
    return (hub && hub.hqs && hub.hqs.school_hq && hub.hqs.school_hq.level) || 0;
  }

  function getHqSchoolReq(hqId, targetLvl) {
    const def = HQ_MAP[hqId];
    if (!def || !def.schoolReq) return 0;
    return def.schoolReq[Math.max(1, Math.min(3, targetLvl || 1))] || 0;
  }

  function isHqUnlockedBySchool(hub, hqId, targetLvl) {
    return getHubSchoolLevel(hub) >= getHqSchoolReq(hqId, targetLvl);
  }

  function sumBuf(buf) {
    if (!buf) return 0;
    let t = 0;
    for (const k of Object.keys(buf)) t += Math.max(0, Number(buf[k]) || 0);
    return t;
  }

  function getHubPendingOut(hub) {
    if (!hub || !hub.hqs) return 0;
    let t = 0;
    for (let i = 0; i < HQ_DEFS.length; i++) {
      const hq = hub.hqs[HQ_DEFS[i].id];
      if (hq && hq.outBuf) t += sumBuf(hq.outBuf);
    }
    return t;
  }

  function getFieldPostPos(sec) {
    return { x: sec.cx, y: sec.cy - (sec.hasSite && sec.hubId < 0 ? 78 : 0) };
  }

  function formatCostStatusHtml(cost, paid, hub, workHours = 0, nextLvl = 1, schoolReq = 0) {
    const chips = [];
    if (schoolReq > 0 && getHubSchoolLevel(hub) < schoolReq) {
      chips.push(`<span class="refugio-cost-chip is-lock">🔒 Escuela Nv.${schoolReq}</span>`);
    }
    if (cost && cost.coins > 0) {
      const rem = Math.max(0, Math.ceil(cost.coins - (paid && paid.coins || 0)));
      if (rem > 0) {
        const have = Math.floor(coins);
        const ok = have >= rem;
        chips.push(`<span class="refugio-cost-chip ${ok ? 'is-ok' : 'is-short'}">${have}/${rem}🪙</span>`);
      }
    }
    if (cost) {
      for (const k of Object.keys(cost)) {
        if (k === 'coins') continue;
        const rem = Math.max(0, Math.ceil(cost[k] - (paid && paid[k] || 0)));
        if (rem <= 0) continue;
        const have = countInBackpack(k) + (hub ? Math.floor(hub.stock[k] || 0) : 0);
        const ok = have >= rem;
        const lbl = RES_INFO[k] ? RES_INFO[k].short : k;
        chips.push(`<span class="refugio-cost-chip ${ok ? 'is-ok' : 'is-short'}">${have}/${rem} ${lbl}</span>`);
      }
    }
    if (workHours > 0) {
      chips.push(`<span class="refugio-cost-chip is-work">⏱ ${formatWorkDuration(workHours, nextLvl)}</span>`);
    }
    if (!chips.length) return '<span class="refugio-cost-chip is-ok">Listo</span>';
    return `<span class="refugio-cost-list tabular">${chips.join('')}</span>`;
  }

  function formatBuildBarHtml(obj, labelPrefix = 'Obra') {
    const req = Math.max(1, obj.workReq || 1);
    const done = Math.max(0, Math.min(req, obj.workDone || 0));
    const rem = Math.max(0, req - done);
    const pct = Math.round((done / req) * 100);
    const crew = getSiteCrewCap(obj);
    const dailyCap = crew * 8;
    const dayDone = Math.min(dailyCap, getSiteDayDone(obj));
    const quotaFull = rem > 0.01 && dayDone >= dailyCap - 0.01;
    const remMinDays = rem / dailyCap;
    const nf = Boolean(obj.noFunds) && !quotaFull;
    const cls = nf ? ' is-nofunds' : (quotaFull ? ' is-daydone' : '');
    const rightTxt = nf
      ? 'Sin fondos · pisa solar o exporta'
      : (quotaFull
        ? `Cupo hoy ${dailyCap}/${dailyCap}h · sigue mañana`
        : `Hoy ${Math.round(dayDone)}/${dailyCap}h · máx. ${crew} obr.`);
    return `
      <div class="refugio-build-wrap">
        <div class="refugio-build-label tabular${cls}">
          <span>🔨 ${labelPrefix}: ${done.toFixed(1)}/${req}h (${pct}%) · ~${formatDaysCompact(remMinDays)}d mín.</span>
          <span>${rightTxt}</span>
        </div>
        <div class="refugio-build-track"><div class="refugio-build-fill${cls}" style="width:${pct}%"></div></div>
      </div>
    `;
  }

  function drawRRect(c, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.arcTo(x + w, y, x + w, y + h, rad);
    c.arcTo(x + w, y + h, x, y + h, rad);
    c.arcTo(x, y + h, x, y, rad);
    c.arcTo(x, y, x + w, y, rad);
    c.closePath();
  }

  function drawResourceToken(c, kind, x, y, scale = 1) {
    const info = RES_INFO[kind] || RES_INFO.wood;
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    if (kind === 'wood') {
      drawRRect(c, -10, -4.5, 20, 9, 4);
      c.fillStyle = info.dark; c.fill();
      drawRRect(c, -10, -6, 20, 8, 4);
      c.fillStyle = info.color; c.fill();
      c.fillStyle = '#FDE68A';
      c.beginPath(); c.ellipse(7.5, -2, 2.3, 3.2, 0, 0, TWO_PI); c.fill();
    } else if (kind === 'coal' || kind === 'iron') {
      c.fillStyle = info.dark;
      c.beginPath(); c.moveTo(-8, 3); c.lineTo(-4, -6); c.lineTo(5, -5); c.lineTo(9, 2); c.lineTo(2, 6); c.closePath(); c.fill();
      c.fillStyle = info.color;
      c.beginPath(); c.moveTo(-6, 1); c.lineTo(-3, -5); c.lineTo(4, -4); c.lineTo(7, 0); c.lineTo(1, 3); c.closePath(); c.fill();
      c.fillStyle = info.light;
      c.fillRect(-2, -3.5, 4, 2);
    } else if (kind === 'fish') {
      c.fillStyle = info.dark;
      c.beginPath(); c.moveTo(-9, -1); c.lineTo(-13, -4); c.lineTo(-13, 3); c.closePath(); c.fill();
      c.fillStyle = info.color;
      c.beginPath(); c.ellipse(-1, -1, 8.5, 4.8, 0, 0, TWO_PI); c.fill();
      c.fillStyle = info.light;
      c.beginPath(); c.ellipse(0, -2.2, 5.5, 1.8, 0, 0, TWO_PI); c.fill();
    } else if (kind === 'meat' || kind === 'food') {
      c.fillStyle = info.dark;
      c.beginPath(); c.ellipse(0, 0.8, 8, 5.2, 0, 0, TWO_PI); c.fill();
      c.fillStyle = info.color;
      c.beginPath(); c.ellipse(0, -1, 8, 5.2, 0, 0, TWO_PI); c.fill();
      c.fillStyle = info.light;
      c.beginPath(); c.ellipse(-2, -2.2, 3.2, 1.6, 0, 0, TWO_PI); c.fill();
    } else {
      drawRRect(c, -8, -5, 16, 10, 3);
      c.fillStyle = info.dark; c.fill();
      drawRRect(c, -8, -6.5, 16, 9, 3);
      c.fillStyle = info.color; c.fill();
      c.fillStyle = info.light;
      c.fillRect(-5, -4, 10, 2.2);
    }
    c.restore();
  }

  function loadBest() {
    try {
      const raw = Storage.get(BEST_KEY, '');
      if (!raw) return { bestPop: 0, bestHubs: 1, bestDay: 1, bestRing: 0, bestCoins: 0 };
      const p = JSON.parse(raw);
      return {
        bestPop: Number(p && p.bestPop) || 0,
        bestHubs: Number(p && p.bestHubs) || 1,
        bestDay: Number(p && p.bestDay) || 1,
        bestRing: Number(p && p.bestRing) || 0,
        bestCoins: Number(p && p.bestCoins) || 0
      };
    } catch {
      return { bestPop: 0, bestHubs: 1, bestDay: 1, bestRing: 0, bestCoins: 0 };
    }
  }

  function saveBest(b) {
    Storage.set(BEST_KEY, JSON.stringify(b));
  }

  function hasSavedGame() {
    try {
      const raw = Storage.get(SAVE_KEY, '');
      if (!raw) return false;
      const p = JSON.parse(raw);
      return Boolean(p && Array.isArray(p.hubs) && p.hubs.length > 0);
    } catch {
      return false;
    }
  }

  /* -------------------- Estado principal -------------------- */

  let rootEl = null;
  let canvas = null;
  let ctx = null;
  let miniCanvas = null;
  let miniCtx = null;
  let apiRef = null;
  let unsubMute = null;
  let rafId = 0;
  let lastTs = 0;

  let vw = 960;
  let vh = 640;
  let camX = 0;
  let camY = 0;

  let best = loadBest();
  let phase = 'READY'; // READY | PLAYING | PAUSED | PANEL | GAME_OVER
  let panelTab = 'summary'; // summary | hqs | houses | expand | trade
  let panelHubId = 0;
  let pickingSite = false;
  let pickOriginHubId = 0;

  let worldSeed = 1337;
  let elapsed = 0;
  let day = 1;
  let dayTime = 2; // 0..24 horas (0..8 trabajo turno 0)
  let coins = 95;
  let gustTimer = 68;
  let gustActive = 0;
  let autosaveTimer = 10;
  let hudTimer = 0;
  let panelRefreshTimer = 0;
  let toastTimer = 0;
  let coinSfxCd = 0;

  let bagLvl = 0;
  let bootsLvl = 0;
  let cartLvl = 0;
  let rangeLvl = 0;

  let sectors = new Map(); // key "gx,gy" -> sector obj
  let hubs = [];
  let people = [];
  let expansionParties = []; // { id, fromHubId, toKey, gx, gy, tx, ty, x, y, colonists: [], supplies, speed }
  let tradeRoutes = []; // { id, aId, bId, x, y, dir, carrying, amount, timer, tripProfit }
  let groundItems = []; // items de nodos visibles cerca del jugador
  let flying = [];
  let particles = [];
  let floats = [];
  let snow = [];
  let milestonesDone = {};

  let stats = {
    exportsDone: 0,
    importsDone: 0,
    steelMade: 0,
    sectorsRevealed: 0,
    lastDayWages: 0,
    lastDaySales: 0,
    lastDayRent: 0,
    lastDayMaint: 0,
    lastDayExports: 0,
    lastDayImports: 0,
    lastDayTrade: 0,
    curDayWages: 0,
    curDaySales: 0,
    curDayRent: 0,
    curDayMaint: 0,
    curDayExports: 0,
    curDayImports: 0,
    curDayTrade: 0
  };

  let nextPersonId = 1;
  let nextPartyId = 1;
  let nextRouteId = 1;
  let nextItemId = 1;
  let nextShiftIdx = 0;

  const player = {
    x: 0, y: 40, vx: 0, vy: 0, angle: 0, bob: 0,
    stack: [], dropCd: 0, buildCd: 0, swayX: 0, swayY: 0,
    sledX: -24, sledY: 40, hammerFxCd: 0
  };

  const keys = { up: false, down: false, left: false, right: false };
  const joy = { active: false, id: null, ox: 0, oy: 0, cx: 0, cy: 0, dx: 0, dy: 0, maxR: 50 };
  let ui = {};
  const bound = {};

  function getBagCap() {
    const base = bagLvl === 0 ? 8 : PLAYER_UPGS.bag[bagLvl].cap;
    const sledBonus = cartLvl > 0 && PLAYER_UPGS.cart[cartLvl] ? PLAYER_UPGS.cart[cartLvl].bonusCap : 0;
    return base + sledBonus;
  }
  function getWeightSlowdown() {
    return cartLvl > 0 && PLAYER_UPGS.cart[cartLvl] ? PLAYER_UPGS.cart[cartLvl].slow : 0.24;
  }
  function getPlayerSpeed() {
    return bootsLvl === 0 ? 215 : PLAYER_UPGS.boots[bootsLvl].sp;
  }
  function getWarehouseRadius() {
    return WAREHOUSE_RADII[rangeLvl] || 380;
  }
  function getBaseTempC() {
    // Sube el frío progresivamente cada día (sin fin, con suavizado logarítmico tardío)
    const linear = Math.min(28, (day - 1) * 1.9);
    const late = Math.log1p(Math.max(0, day - 15)) * 7.5;
    const gustDrop = gustActive > 0 ? 11 : 0;
    return Math.round(-6 - linear - late - gustDrop);
  }
  function getHubTempC(hub) {
    return getBaseTempC() - hub.ring * 7;
  }
  function getHubMaxPop(hub) {
    let cap = hub.shelterCap;
    for (let i = 0; i < hub.houses.length; i++) {
      const lvl = hub.houses[i].level;
      if (lvl > 0) cap += HOUSE_LEVELS[lvl].cap;
    }
    return cap;
  }
  function getHubMaxPossiblePop(hub) {
    return hub.shelterCap + hub.houses.length * HOUSE_LEVELS[3].cap;
  }
  function getHubPeople(hubId) {
    const out = [];
    for (let i = 0; i < people.length; i++) if (people[i].hubId === hubId) out.push(people[i]);
    return out;
  }
  function getHubFreePeople(hubId) {
    let n = 0;
    for (let i = 0; i < people.length; i++) if (people[i].hubId === hubId && !people[i].hqId) n++;
    return n;
  }
  function getHubWorkersAt(hubId, hqId) {
    let n = 0;
    for (let i = 0; i < people.length; i++) if (people[i].hubId === hubId && people[i].hqId === hqId) n++;
    return n;
  }
  function getTotalPop() {
    let n = people.length;
    for (let i = 0; i < expansionParties.length; i++) n += expansionParties[i].colonists.length;
    return n;
  }
  function countTotalHouses() {
    let n = 0;
    for (let i = 0; i < hubs.length; i++) {
      for (let j = 0; j < hubs[i].houses.length; j++) if (hubs[i].houses[j].level > 0) n++;
    }
    return n;
  }
  function getNearestHub(x, y) {
    let bestH = hubs[0] || null;
    let bestD = Infinity;
    for (let i = 0; i < hubs.length; i++) {
      const h = hubs[i];
      const d = Math.hypot(x - h.cx, y - h.cy);
      if (d < bestD) { bestD = d; bestH = h; }
    }
    return { hub: bestH, dist: bestD };
  }
  function getWarehouseInRange(x, y) {
    const r = getWarehouseRadius();
    let bestH = null;
    let bestD = Infinity;
    for (let i = 0; i < hubs.length; i++) {
      const h = hubs[i];
      const d = Math.hypot(x - (h.cx + 115), y - (h.cy - 55));
      if (d <= r && d < bestD) { bestD = d; bestH = h; }
    }
    return bestH;
  }

  function showToast(msg) {
    if (!ui.toast) return;
    ui.toast.textContent = msg;
    ui.toast.classList.add('is-show');
    toastTimer = 3.2;
  }

  function spawnParticles(x, y, color, count, speed = 70, sz = 3.2) {
    if (REDUCED_MOTION) return;
    for (let i = 0; i < count; i++) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      const a = Math.random() * TWO_PI;
      const s = speed * (0.35 + Math.random() * 0.7);
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 12, color, sz, life: 0, maxLife: 0.35 + Math.random() * 0.25 });
    }
  }

  function spawnFloat(x, y, text, color = '#0F172A', sz = 13) {
    if (floats.length > 26) floats.shift();
    floats.push({ x, y, text, color, sz, life: 0, maxLife: 1.05 });
  }

  function launchFly(kind, sx, sy, tx, ty, isCoin = false, onDone = null) {
    if (flying.length >= MAX_FLYING) {
      if (onDone) onDone();
      return;
    }
    flying.push({ kind, isCoin, sx, sy, tx, ty, t: 0, dur: 0.24 + Math.random() * 0.08, h: 24 + Math.random() * 14, onDone });
  }

  /* -------------------- Mundo procedural infinito por sectores -------------------- */

  function getExpansionCost() {
    const scale = 1 + 0.35 * Math.max(0, hubs.length - 1);
    return {
      colonists: 3,
      coins: Math.round(65 * scale),
      wood: Math.round(24 * scale),
      coal: Math.round(10 * scale),
      food: Math.round(10 * scale),
      tools: Math.max(2, Math.round(2 * scale)),
      steel: Math.max(2, Math.round(2 * scale))
    };
  }

  function createSector(gx, gy, explored = false) {
    const key = skey(gx, gy);
    if (sectors.has(key)) return sectors.get(key);
    const r = ringOf(gx, gy);
    const cx = gx * SECTOR_SIZE;
    const cy = gy * SECTOR_SIZE;
    const rand = makePrng(hash2(worldSeed, gx, gy));

    let biome = 'forest';
    let hasSite = false;
    if (gx === 0 && gy === 0) { biome = 'valley'; explored = true; }
    else if (gx === -1 && gy === 0) { biome = 'forest'; explored = true; }
    else if (gx === 1 && gy === 0) { biome = 'lake'; explored = true; }
    else if (gx === 0 && gy === -1) { biome = 'coal'; }
    else if (gx === 0 && gy === 1) { biome = 'hunt'; }
    else {
      const pool = r === 1
        ? ['iron', 'fjord', 'coal', 'hunt']
        : ['forest', 'lake', 'coal', 'iron', 'hunt', 'fjord'];
      biome = pool[Math.floor(rand() * pool.length)];
      // Garantizar solares de expansión en diagonales del anillo 1 y ~52% fuera
      hasSite = (r === 1 && Math.abs(gx) === 1 && Math.abs(gy) === 1) || (r >= 2 && rand() < 0.54);
    }

    // Nodos de recolección (más alejados en anillo >= 1, nunca en plaza de un núcleo)
    const nodes = [];
    if (!(gx === 0 && gy === 0)) {
      const nodeCount = hasSite ? 4 : 6;
      const richness = 1 + r * 0.22;
      for (let i = 0; i < nodeCount; i++) {
        const ang = (i / nodeCount) * TWO_PI + rand() * 0.45;
        const dist = hasSite ? (240 + rand() * 85) : (105 + rand() * 195);
        const nx = cx + Math.cos(ang) * dist;
        const ny = cy + Math.sin(ang) * dist;
        let kind = 'wood';
        if (biome === 'forest') kind = 'wood';
        else if (biome === 'lake') kind = 'fish';
        else if (biome === 'coal') kind = i % 3 === 0 ? 'iron' : 'coal';
        else if (biome === 'iron') kind = i % 3 === 0 ? 'coal' : 'iron';
        else if (biome === 'hunt') kind = i % 2 === 0 ? 'meat' : 'pelt';
        else if (biome === 'fjord') kind = i % 2 === 0 ? 'fish' : 'pelt';
        nodes.push({
          id: `${key}_${i}`,
          kind,
          x: nx,
          y: ny,
          cd: 0,
          respawn: Math.max(2.6, 5.2 / richness),
          ready: true
        });
      }
    }

    // Coste de exploración manual (los Exploradores también lo revelan gratis con progreso 0..100)
    const fogCost = {
      coins: Math.round(18 + r * 22),
      wood: Math.round(6 + r * 6)
    };

    const sec = {
      key, gx, gy, ring: r, cx, cy,
      biome,
      explored,
      exploreProg: explored ? 100 : 0,
      fogCost,
      fogPaid: { coins: 0, wood: 0 },
      hasSite,
      hubId: -1,
      siteName: `${BIOME_DEFS[biome].name} (${gx >= 0 ? '+' : ''}${gx},${gy >= 0 ? '+' : ''}${gy})`,
      field: { level: 0, paid: {}, building: false, workDone: 0, workReq: 0, workDay: 0, dayHoursDone: 0, noFunds: false, hubId: -1 },
      nodes
    };
    sectors.set(key, sec);
    return sec;
  }

  function ensureFrontierAround(gx, gy) {
    const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
    for (let i = 0; i < dirs.length; i++) {
      createSector(gx + dirs[i][0], gy + dirs[i][1], false);
    }
  }

  function revealSector(sec, byScout = false) {
    if (!sec || sec.explored) return;
    sec.explored = true;
    sec.exploreProg = 100;
    stats.sectorsRevealed += 1;
    ensureFrontierAround(sec.gx, sec.gy);
    spawnParticles(sec.cx, sec.cy, '#38BDF8', 12, 95, 4);
    apiRef && apiRef.audio.play('upgrade');
    if (sec.ring > best.bestRing) {
      best.bestRing = sec.ring;
      saveBest(best);
    }
    const tag = sec.hasSite ? ' · ¡Solar para núcleo!' : '';
    showToast(`${byScout ? 'Exploradores revelan' : 'Sector abierto'}: ${BIOME_DEFS[sec.biome].name}${tag}`);
    checkMilestones();
  }

  function createPerson(hubId, pocket = 6, deliveries = 0) {
    const p = {
      id: nextPersonId++,
      hubId,
      shift: (nextShiftIdx++) % 3, // 0, 1, 2 escalonados (8h/8h/8h)
      hqId: null,
      houseIdx: -1, // -1 = Refugio comunitario (gratis)
      pocket,
      deliveries,
      clothesDays: 2, // días restantes de traje
      moral: 80,
      hungryDays: 0,
      unpaidRent: 0,
      lastWorkDay: -1,
      workQuarter: 0,
      lastShopDay: -1,
      lastOtDay: -1,
      carrying: null,
      homeFuelCarry: null,
      x: 0, y: 0, tx: 0, ty: 0,
      phaseState: 'idle', // work | build | study | overtime | shop | sleep | idle
      bob: Math.random() * TWO_PI
    };
    const hub = hubs[hubId];
    if (hub) {
      p.x = hub.cx - 125 + (Math.random() - 0.5) * 34;
      p.y = hub.cy - 25 + (Math.random() - 0.5) * 26;
      p.tx = p.x; p.ty = p.y;
    }
    people.push(p);
    return p;
  }

  function createHub(gx, gy, isMain = false, starterStock = null, customName = '') {
    const id = hubs.length;
    const sec = createSector(gx, gy, true);
    sec.explored = true;
    sec.exploreProg = 100;
    sec.hubId = id;
    sec.hasSite = false;
    ensureFrontierAround(gx, gy);

    const stock = emptyStock();
    if (starterStock) {
      for (const k of STOCK_KEYS) stock[k] = Number(starterStock[k]) || 0;
    }

    const houses = HOUSE_OFFSETS.map((off, idx) => ({
      idx,
      dx: off.dx,
      dy: off.dy,
      level: 0, // 0 = solar vacío, 1..3 = mejoras
      paid: {},
      building: false,
      workDone: 0,
      workReq: 0,
      workDay: 0,
      dayHoursDone: 0,
      noFunds: false,
      fuel: 0,
      cold: false
    }));

    const hqs = {};
    for (let i = 0; i < HQ_DEFS.length; i++) {
      const d = HQ_DEFS[i];
      hqs[d.id] = { id: d.id, level: 0, paid: {}, building: false, workDone: 0, workReq: 0, workDay: 0, dayHoursDone: 0, noFunds: false, prodAcc: 0, outBuf: {}, inBuf: {} };
    }

    const hub = {
      id,
      name: customName || HUB_NAMES[id % HUB_NAMES.length] + (id >= HUB_NAMES.length ? ` ${Math.floor(id / HUB_NAMES.length) + 1}` : ''),
      gx, gy,
      ring: ringOf(gx, gy),
      cx: gx * SECTOR_SIZE,
      cy: gy * SECTOR_SIZE,
      isMain,
      heat: isMain ? 88 : 85,
      frozen: false,
      shelterCap: isMain ? 10 : 6,
      allowOvertime: true,
      stock,
      houses,
      hqs,
      immigProg: 0,
      lastImmMsg: '',
      stokeCd: 0
    };
    hubs.push(hub);
    if (hubs.length > best.bestHubs) {
      best.bestHubs = hubs.length;
      saveBest(best);
    }
    return hub;
  }

  function depositToWarehouse(hub, kind, amount = 1) {
    if (!hub || amount <= 0) return;
    const info = RES_INFO[kind];
    if (info && info.toFood) {
      hub.stock.food = (hub.stock.food || 0) + amount * info.toFood;
    } else if (kind in hub.stock) {
      hub.stock[kind] = (hub.stock[kind] || 0) + amount;
    }
  }

  function countInBackpack(kind) {
    let n = 0;
    for (let i = 0; i < player.stack.length; i++) if (player.stack[i] === kind) n++;
    return n;
  }

  function takeFromBackpack(kind, count = 1) {
    let taken = 0;
    for (let i = player.stack.length - 1; i >= 0 && taken < count; i--) {
      if (player.stack[i] === kind) {
        player.stack.splice(i, 1);
        taken++;
      }
    }
    return taken;
  }

  // Verifica si un coste completo se puede pagar desde (mochila + almacén del hub)
  function canAffordCost(cost, paid, hubInRange) {
    if (!cost) return false;
    const needCoins = Math.max(0, Math.ceil((cost.coins || 0) - (paid && paid.coins || 0)));
    if (coins < needCoins) return false;
    for (const k of Object.keys(cost)) {
      if (k === 'coins') continue;
      const need = Math.max(0, Math.ceil(cost[k] - (paid && paid[k] || 0)));
      if (need <= 0) continue;
      const avail = countInBackpack(k) + (hubInRange ? Math.floor(hubInRange.stock[k] || 0) : 0);
      if (avail < need) return false;
    }
    return true;
  }

  function payFullCost(cost, paid, hubInRange, tx, ty) {
    if (!canAffordCost(cost, paid, hubInRange)) return false;
    const needCoins = Math.max(0, Math.ceil((cost.coins || 0) - (paid && paid.coins || 0)));
    coins -= needCoins;
    for (const k of Object.keys(cost)) {
      if (k === 'coins') continue;
      let need = Math.max(0, Math.ceil(cost[k] - (paid && paid[k] || 0)));
      if (need <= 0) continue;
      const fromBag = takeFromBackpack(k, need);
      need -= fromBag;
      if (fromBag > 0 && tx !== undefined) launchFly(k, player.x, player.y - 12, tx, ty, false);
      if (need > 0 && hubInRange) {
        hubInRange.stock[k] = Math.max(0, (hubInRange.stock[k] || 0) - need);
        if (tx !== undefined) launchFly(k, hubInRange.cx + 115, hubInRange.cy - 55, tx, ty, false);
      }
    }
    return true;
  }

  // Pago gradual al pisar una casilla de obra en el suelo (1 unidad/tick desde mochila o almacén en radio)
  function dripPayPad(cost, paid, hubInRange, tx, ty) {
    let progress = false;
    // 1. Monedas
    const remCoins = Math.max(0, (cost.coins || 0) - (paid.coins || 0));
    if (remCoins > 0 && coins >= 1) {
      const step = Math.min(remCoins, Math.min(coins, Math.max(1, Math.ceil(cost.coins / 14))));
      coins -= step;
      paid.coins = (paid.coins || 0) + step;
      launchFly('coin', player.x, player.y - 10, tx, ty, true);
      progress = true;
    }
    // 2. Materiales (primero mochila, luego almacén si está dentro del radio finito!)
    for (const k of Object.keys(cost)) {
      if (k === 'coins') continue;
      const rem = Math.max(0, cost[k] - (paid[k] || 0));
      if (rem <= 0) continue;
      if (takeFromBackpack(k, 1) > 0) {
        paid[k] = (paid[k] || 0) + 1;
        launchFly(k, player.x, player.y - 14, tx, ty, false);
        progress = true;
        break;
      } else if (hubInRange && (hubInRange.stock[k] || 0) >= 1) {
        hubInRange.stock[k] -= 1;
        paid[k] = (paid[k] || 0) + 1;
        launchFly(k, hubInRange.cx + 115, hubInRange.cy - 55, tx, ty, false);
        progress = true;
        break;
      }
    }
    if (progress && coinSfxCd <= 0) {
      coinSfxCd = 0.1;
      apiRef && apiRef.audio.play('coin');
    }
    // Comprobar si completado
    if (((cost.coins || 0) - (paid.coins || 0)) > 0.01) return false;
    for (const k of Object.keys(cost)) {
      if (k === 'coins') continue;
      if ((cost[k] - (paid[k] || 0)) > 0.01) return false;
    }
    return true;
  }

  /* -------------------- Contratación, casas y sedes -------------------- */

  function assignWorker(hubId, hqId) {
    const hub = hubs[hubId];
    if (!hub) return false;
    const hq = hub.hqs[hqId];
    if (!hq || hq.level <= 0) return false;
    const maxW = HQ_WORKER_CAPS[hq.level] || 0;
    if (getHubWorkersAt(hubId, hqId) >= maxW) return false;
    // Buscar colono libre (priorizar mayor XP si ya trabajó antes)
    let cand = null;
    for (let i = 0; i < people.length; i++) {
      const p = people[i];
      if (p.hubId === hubId && !p.hqId) {
        if (!cand || p.deliveries > cand.deliveries) cand = p;
      }
    }
    if (!cand) return false;
    cand.hqId = hqId;
    apiRef && apiRef.audio.play('click');
    return true;
  }

  function unassignWorker(hubId, hqId) {
    // Quitar el de menor XP primero
    let cand = null;
    for (let i = 0; i < people.length; i++) {
      const p = people[i];
      if (p.hubId === hubId && p.hqId === hqId) {
        if (!cand || p.deliveries < cand.deliveries) cand = p;
      }
    }
    if (!cand) return false;
    cand.hqId = null;
    apiRef && apiRef.audio.play('click');
    return true;
  }

  function completeHqBuild(hub, def, hq) {
    const nextLvl = Math.min(3, hq.level + 1);
    hq.level = nextLvl;
    hq.paid = {};
    hq.building = false;
    hq.workDone = 0;
    hq.workReq = 0;
    hq.workDay = 0;
    hq.dayHoursDone = 0;
    hq.noFunds = false;
    spawnParticles(hub.cx + def.dx, hub.cy + def.dy, def.color, 12, 85, 3.8);
    spawnFloat(hub.cx + def.dx, hub.cy + def.dy - 26, `${def.short} Nv.${nextLvl}`, def.color, 14);
    apiRef && apiRef.audio.play('upgrade');
    if (nextLvl === 1) assignWorker(hub.id, def.id);
    checkMilestones();
  }

  function completeHouseBuild(hub, house) {
    const nextLvl = Math.min(3, house.level + 1);
    const spec = HOUSE_LEVELS[nextLvl];
    house.level = nextLvl;
    house.paid = {};
    house.building = false;
    house.workDone = 0;
    house.workReq = 0;
    house.workDay = 0;
    house.dayHoursDone = 0;
    house.noFunds = false;
    spawnParticles(hub.cx + house.dx, hub.cy + house.dy, spec.color, 12, 80, 3.8);
    spawnFloat(hub.cx + house.dx, hub.cy + house.dy - 26, `${spec.name} (${spec.cap} pl.)`, spec.color, 14);
    apiRef && apiRef.audio.play('upgrade');
    checkMilestones();
  }

  function completeFieldBuild(hub, sec) {
    const f = sec.field;
    const nextLvl = Math.min(3, (f.level || 0) + 1);
    const spec = FIELD_UPGS[nextLvl];
    f.level = nextLvl;
    f.paid = {};
    f.building = false;
    f.workDone = 0;
    f.workReq = 0;
    f.workDay = 0;
    f.dayHoursDone = 0;
    f.noFunds = false;
    f.hubId = -1;
    const pos = getFieldPostPos(sec);
    spawnParticles(pos.x, pos.y, '#059669', 14, 90, 4.0);
    spawnFloat(pos.x, pos.y - 26, `${BIOME_DEFS[sec.biome].name} Nv.${nextLvl} (+${Math.round(spec.bonus * 100)}%)`, '#047857', 13);
    apiRef && apiRef.audio.play('upgrade');
    showToast(`Campo mejorado: ${sec.siteName} → ${spec.name} (+${Math.round(spec.bonus * 100)}%)`);
  }

  function findActiveBuildSites(hub, onlyWithQuota = false) {
    const list = [];
    for (let i = 0; i < hub.houses.length; i++) {
      const h = hub.houses[i];
      if (h.building && h.level < 3) {
        if (onlyWithQuota && getSiteDayRemaining(h) <= 0.01) continue;
        const spec = HOUSE_LEVELS[h.level + 1];
        list.push({
          kind: 'house', obj: h, idx: i,
          x: hub.cx + h.dx, y: hub.cy + h.dy,
          label: `${spec.name} Nv.${h.level + 1}`,
          pct: (h.workDone || 0) / Math.max(1, h.workReq || 1)
        });
      }
    }
    for (let i = 0; i < HQ_DEFS.length; i++) {
      const d = HQ_DEFS[i];
      const hq = hub.hqs[d.id];
      if (hq && hq.building && hq.level < 3) {
        if (onlyWithQuota && getSiteDayRemaining(hq) <= 0.01) continue;
        list.push({
          kind: 'hq', obj: hq, def: d,
          x: hub.cx + d.dx, y: hub.cy + d.dy,
          label: `${d.short} Nv.${hq.level + 1}`,
          pct: (hq.workDone || 0) / Math.max(1, hq.workReq || 1)
        });
      }
    }
    // Campos de explotación adyacentes en obra asignados a este núcleo
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) continue;
        const sec = sectors.get(skey(hub.gx + dx, hub.gy + dy));
        if (!sec || !sec.explored || !sec.field || !sec.field.building || sec.field.level >= 3) continue;
        if (sec.field.hubId >= 0 && sec.field.hubId !== hub.id) continue;
        if (onlyWithQuota && getSiteDayRemaining(sec.field) <= 0.01) continue;
        const vx = sec.cx - hub.cx;
        const vy = sec.cy - hub.cy;
        const len = Math.max(1, Math.hypot(vx, vy));
        const bx = hub.cx + (vx / len) * 308;
        const by = hub.cy + (vy / len) * 308;
        list.push({
          kind: 'field', obj: sec.field, sec,
          x: bx, y: by,
          label: `Campo ${BIOME_DEFS[sec.biome].hqLabel} Nv.${sec.field.level + 1}`,
          pct: (sec.field.workDone || 0) / Math.max(1, sec.field.workReq || 1)
        });
      }
    }
    // Priorizar la obra más avanzada para terminarla antes
    list.sort((a, b) => b.pct - a.pct);
    return list;
  }

  function advanceBuildSite(hub, site, hours, fxX, fxY, floatTag = '', countDaily = false) {
    if (!site || !site.obj.building || hours <= 0) return false;
    const obj = site.obj;
    let add = Math.min(hours, Math.max(0, (obj.workReq || 0) - (obj.workDone || 0)));
    if (countDaily) {
      if (obj.workDay !== day) {
        obj.workDay = day;
        obj.dayHoursDone = 0;
      }
      const dailyRem = Math.max(0, getSiteDailyCap(obj) - obj.dayHoursDone);
      add = Math.min(add, dailyRem);
      if (add <= 0.0001) return false;
      obj.dayHoursDone += add;
    }
    obj.workDone = Math.min(obj.workReq, (obj.workDone || 0) + add);
    if (floatTag && isNearCam(site.x, site.y)) {
      spawnFloat(fxX !== undefined ? fxX : site.x, (fxY !== undefined ? fxY : site.y) - 18, floatTag, '#1D4ED8', 11);
      spawnParticles(site.x, site.y, '#93C5FD', 3, 40, 2.2);
    }
    if (obj.workDone >= obj.workReq - 0.001) {
      if (site.kind === 'house') completeHouseBuild(hub, obj);
      else if (site.kind === 'field') completeFieldBuild(hub, site.sec);
      else completeHqBuild(hub, site.def, obj);
      return true;
    }
    return false;
  }

  function upgradeHq(hubId, hqId, bypassPad = false, instant = false) {
    const hub = hubs[hubId];
    if (!hub) return false;
    const hq = hub.hqs[hqId];
    const def = HQ_MAP[hqId];
    if (!hq || !def || hq.level >= 3 || hq.building) return false;
    const nextLvl = hq.level + 1;
    const reqSch = getHqSchoolReq(hqId, nextLvl);
    if (reqSch > 0 && getHubSchoolLevel(hub) < reqSch) {
      showToast(`🔒 ${def.name} Nv.${nextLvl} requiere Escuela Nv.${reqSch} (arquitecto)`);
      return false;
    }
    const cost = def.costs[nextLvl];
    if (!bypassPad) {
      const tx = hub.cx + def.dx;
      const ty = hub.cy + def.dy;
      if (!payFullCost(cost, hq.paid, hub, tx, ty)) return false;
    }
    const reqH = (def.workHours && def.workHours[nextLvl]) || 0;
    if (instant || reqH <= 0) {
      completeHqBuild(hub, def, hq);
      return true;
    }
    hq.paid = {};
    hq.building = true;
    hq.workDone = 0;
    hq.workReq = reqH;
    hq.workDay = day;
    hq.dayHoursDone = 0;
    hq.noFunds = false;
    const durTxt = formatWorkDuration(reqH, nextLvl);
    spawnFloat(hub.cx + def.dx, hub.cy + def.dy - 24, `Obra ${def.short} (${reqH}h)`, '#1D4ED8', 12);
    apiRef && apiRef.audio.play('click');
    showToast(`Obra abierta: ${def.name} Nv.${nextLvl} · ${durTxt}`);
    return true;
  }

  function upgradeField(hubId, secKey, bypassPad = false, instant = false) {
    const hub = hubs[hubId];
    const sec = sectors.get(secKey);
    if (!hub || !sec || !sec.explored || sec.biome === 'valley' || !sec.field) return false;
    if (Math.max(Math.abs(sec.gx - hub.gx), Math.abs(sec.gy - hub.gy)) > 1) return false;
    const f = sec.field;
    if (f.level >= 3 || f.building) return false;
    const nextLvl = f.level + 1;
    const spec = FIELD_UPGS[nextLvl];
    if (!spec) return false;
    if (spec.schoolReq > 0 && getHubSchoolLevel(hub) < spec.schoolReq) {
      showToast(`🔒 Campo Nv.${nextLvl} requiere Escuela Nv.${spec.schoolReq} (arquitecto)`);
      return false;
    }
    if (!bypassPad) {
      const pos = getFieldPostPos(sec);
      if (!payFullCost(spec.cost, f.paid, hub, pos.x, pos.y)) return false;
    }
    const reqH = spec.workHours || 24;
    if (instant || reqH <= 0) {
      completeFieldBuild(hub, sec);
      return true;
    }
    f.paid = {};
    f.building = true;
    f.workDone = 0;
    f.workReq = reqH;
    f.workDay = day;
    f.dayHoursDone = 0;
    f.noFunds = false;
    f.hubId = hub.id;
    const pos = getFieldPostPos(sec);
    spawnFloat(pos.x, pos.y - 24, `Campo Nv.${nextLvl} (${reqH}h)`, '#047857', 12);
    apiRef && apiRef.audio.play('click');
    showToast(`Inversión iniciada: ${sec.siteName} → ${spec.name} (${formatWorkDuration(reqH, nextLvl)})`);
    return true;
  }

  function upgradeHouse(hubId, hIdx, bypassPad = false, instant = false) {
    const hub = hubs[hubId];
    if (!hub) return false;
    const house = hub.houses[hIdx];
    if (!house || house.level >= 3 || house.building) return false;
    const nextLvl = house.level + 1;
    const spec = HOUSE_LEVELS[nextLvl];
    if (!bypassPad) {
      const tx = hub.cx + house.dx;
      const ty = hub.cy + house.dy;
      if (!payFullCost(spec.cost, house.paid, hub, tx, ty)) return false;
    }
    const reqH = spec.workHours || 0;
    if (instant || reqH <= 0) {
      completeHouseBuild(hub, house);
      return true;
    }
    house.paid = {};
    house.building = true;
    house.workDone = 0;
    house.workReq = reqH;
    house.workDay = day;
    house.dayHoursDone = 0;
    house.noFunds = false;
    const durTxt = formatWorkDuration(reqH, nextLvl);
    spawnFloat(hub.cx + house.dx, hub.cy + house.dy - 24, `Obra ${spec.name} (${reqH}h)`, '#1D4ED8', 12);
    apiRef && apiRef.audio.play('click');
    showToast(`Obra abierta: ${spec.name} Nv.${nextLvl} · ${durTxt}`);
    return true;
  }

  function countHouseTenants(hubId, hIdx) {
    let n = 0;
    for (let i = 0; i < people.length; i++) if (people[i].hubId === hubId && people[i].houseIdx === hIdx) n++;
    return n;
  }

  function countShelterTenants(hubId) {
    let n = 0;
    for (let i = 0; i < people.length; i++) if (people[i].hubId === hubId && people[i].houseIdx === -1) n++;
    return n;
  }

  /* -------------------- Grupos de expansión y comercio -------------------- */

  function getDiscoveredSites() {
    const out = [];
    for (const sec of sectors.values()) {
      if (!sec.explored || !sec.hasSite || sec.hubId >= 0) continue;
      const alreadyHeading = expansionParties.some((ep) => ep.toKey === sec.key);
      out.push({ sec, heading: alreadyHeading });
    }
    out.sort((a, b) => a.sec.ring - b.sec.ring || Math.hypot(a.sec.cx, a.sec.cy) - Math.hypot(b.sec.cx, b.sec.cy));
    return out;
  }

  function launchExpansionParty(fromHubId, targetKey) {
    const hub = hubs[fromHubId];
    const sec = sectors.get(targetKey);
    if (!hub || !sec || !sec.explored || !sec.hasSite || sec.hubId >= 0) return false;
    if (expansionParties.some((ep) => ep.toKey === targetKey)) return false;
    const cost = getExpansionCost();
    const freeList = people.filter((p) => p.hubId === fromHubId && !p.hqId);
    if (freeList.length < cost.colonists) return false;
    const matCost = { coins: cost.coins, wood: cost.wood, coal: cost.coal, food: cost.food, tools: cost.tools, steel: cost.steel };
    if (!canAffordCost(matCost, null, hub)) return false;
    payFullCost(matCost, null, hub, hub.cx - 125, hub.cy - 55);

    // Tomar los 3 colonos libres del núcleo origen
    const picked = freeList.slice(0, cost.colonists);
    const pickedIds = new Set(picked.map((p) => p.id));
    people = people.filter((p) => !pickedIds.has(p.id));

    expansionParties.push({
      id: nextPartyId++,
      fromHubId,
      toKey: targetKey,
      gx: sec.gx,
      gy: sec.gy,
      x: hub.cx - 125,
      y: hub.cy - 20,
      tx: sec.cx,
      ty: sec.cy,
      speed: 96,
      colonists: picked.map((p) => ({ pocket: Math.max(8, p.pocket), deliveries: p.deliveries, clothesDays: Math.max(2, p.clothesDays) }))
    });
    pickingSite = false;
    if (ui.pickBanner) ui.pickBanner.classList.remove('is-show');
    apiRef && apiRef.audio.play('upgrade');
    showToast(`Grupo de expansión enviado a ${BIOME_DEFS[sec.biome].name}`);
    return true;
  }

  const TRADE_SYNC_KEYS = ['food', 'coal', 'wood', 'iron', 'pelt', 'clothes', 'tools', 'steel', 'leisure', 'imports'];

  function areWarehousesTouching(hA, hB) {
    if (!hA || !hB || hA.id === hB.id) return false;
    const whR = getWarehouseRadius();
    const d = Math.hypot((hA.cx + 115) - (hB.cx + 115), (hA.cy - 55) - (hB.cy - 55));
    return d <= whR * 2 + 1;
  }

  function hasAnyTouchingWarehouses() {
    for (let i = 0; i < hubs.length; i++) {
      for (let j = i + 1; j < hubs.length; j++) {
        if (areWarehousesTouching(hubs[i], hubs[j])) return true;
      }
    }
    return false;
  }

  function getHubFreeCount(hubId) {
    let n = 0;
    for (let i = 0; i < people.length; i++) {
      if (people[i].hubId === hubId && !people[i].hqId) n++;
    }
    return n;
  }

  // Elige el combustible (madera o carbón) con mayor cantidad disponible en almacén
  function pickMostAbundantFuel(stock, minWood = 1, minCoal = 1) {
    if (!stock) return null;
    const wood = Number(stock.wood) || 0;
    const coal = Number(stock.coal) || 0;
    const okW = wood >= minWood;
    const okC = coal >= minCoal;
    if (!okW && !okC) return null;
    if (okW && okC) return coal > wood ? 'coal' : 'wood';
    return okC ? 'coal' : 'wood';
  }

  // Reparto instantáneo y automático entre almacenes cuyos radios se tocan (conservación exacta)
  function syncTouchingWarehouses() {
    if (hubs.length < 2) return;
    let linkedAny = false;
    for (let i = 0; i < hubs.length; i++) {
      for (let j = i + 1; j < hubs.length; j++) {
        const hA = hubs[i];
        const hB = hubs[j];
        if (!areWarehousesTouching(hA, hB)) continue;
        linkedAny = true;
        for (let k = 0; k < TRADE_SYNC_KEYS.length; k++) {
          const rk = TRADE_SYNC_KEYS[k];
          const a = Number(hA.stock[rk]) || 0;
          const b = Number(hB.stock[rk]) || 0;
          if (Math.abs(a - b) < 1.5) continue;
          const transfer = Number(((a - b) * 0.5).toFixed(2));
          if (Math.abs(transfer) < 0.05) continue;
          hA.stock[rk] = Number((a - transfer).toFixed(2));
          hB.stock[rk] = Number((b + transfer).toFixed(2));
        }
      }
    }
    if (linkedAny && !milestonesDone.trade1) checkMilestones();
  }

  // Mantiene automáticamente las caravanas de Comercio Exterior entre núcleos que NO se tocan
  function syncAutoCaravans() {
    // 1. Retirar rutas inválidas, que ya se toquen (pasan a instantáneo) o sin Comercio Exterior
    for (let i = tradeRoutes.length - 1; i >= 0; i--) {
      const r = tradeRoutes[i];
      const hA = hubs[r.aId];
      const hB = hubs[r.bId];
      const extSum = (hA && hA.hqs.export_hq ? hA.hqs.export_hq.level : 0) + (hB && hB.hqs.export_hq ? hB.hqs.export_hq.level : 0);
      if (!hA || !hB || hA.id === hB.id || areWarehousesTouching(hA, hB) || extSum <= 0) {
        if (r.amount > 0 && r.carrying) {
          const retHub = hubs[r.dir > 0 ? r.aId : r.bId] || hA || hB;
          if (retHub) retHub.stock[r.carrying] = Number(((retHub.stock[r.carrying] || 0) + r.amount).toFixed(2));
        }
        tradeRoutes.splice(i, 1);
      }
    }
    if (hubs.length < 2) return;
    // 2. Crear automáticamente caravana lenta para cada par no adyacente con al menos un Comercio Exterior
    let added = false;
    for (let i = 0; i < hubs.length; i++) {
      for (let j = i + 1; j < hubs.length; j++) {
        const hA = hubs[i];
        const hB = hubs[j];
        if (areWarehousesTouching(hA, hB)) continue;
        const extSum = (hA.hqs.export_hq ? hA.hqs.export_hq.level : 0) + (hB.hqs.export_hq ? hB.hqs.export_hq.level : 0);
        if (extSum <= 0) continue;
        const exists = tradeRoutes.some((r) => (r.aId === hA.id && r.bId === hB.id) || (r.aId === hB.id && r.bId === hA.id));
        if (exists) continue;
        tradeRoutes.push({
          id: nextRouteId++,
          aId: hA.id,
          bId: hB.id,
          x: hA.cx + 115,
          y: hA.cy - 55,
          dir: 1,
          carrying: null,
          amount: 0,
          lastProfit: 0
        });
        added = true;
      }
    }
    if (added) checkMilestones();
  }

  /* -------------------- Ciclo económico 8h / 8h / 8h -------------------- */

  function hasAdjacentExploredBiome(hub, biomes) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const s = sectors.get(skey(hub.gx + dx, hub.gy + dy));
        if (s && s.explored && biomes.includes(s.biome)) return true;
      }
    }
    return false;
  }

  function getAdjacentResourceSectors(hub) {
    const list = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) continue;
        const s = sectors.get(skey(hub.gx + dx, hub.gy + dy));
        if (s && s.explored && s.biome !== 'valley') list.push(s);
      }
    }
    return list;
  }

  // Bono de inversión en campos de explotación adyacentes (+25% / +55% / +90% principal, +40% secundarios)
  function getFieldProdBonus(hub, biomes) {
    if (!hub || !biomes || !biomes.length) return 0;
    const bonuses = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) continue;
        const s = sectors.get(skey(hub.gx + dx, hub.gy + dy));
        if (s && s.explored && biomes.includes(s.biome) && s.field && s.field.level > 0) {
          const spec = FIELD_UPGS[s.field.level];
          if (spec) bonuses.push(spec.bonus);
        }
      }
    }
    if (!bonuses.length) return 0;
    bonuses.sort((a, b) => b - a);
    let total = bonuses[0];
    for (let i = 1; i < bonuses.length; i++) total += bonuses[i] * 0.4;
    return Number(total.toFixed(3));
  }

  // Selecciona la tarea de reparto prioritaria para un desempleado (el horno se alimenta solo sin trabajo)
  function pickHaulTask(hub) {
    if (!hub || hub.frozen) return null;
    const st = hub.stock;
    const whX = hub.cx + 115;
    const whY = hub.cy - 55;
    const pop = getHubPeople(hub.id).length;

    // 1. Recoger materias primas/productos del muelle (outBuf) de una sede → Almacén Central
    let bestCollect = null;
    let bestScore = 0;
    const lowFood = (st.food || 0) < Math.max(8, pop * 1.4);
    const lowFuel = hub.heat < 62 && (st.coal || 0) < 2 && (st.wood || 0) < 10;
    for (let i = 0; i < HQ_DEFS.length; i++) {
      const d = HQ_DEFS[i];
      const hq = hub.hqs[d.id];
      if (!hq || !hq.outBuf) continue;
      const tot = sumBuf(hq.outBuf);
      const isUrgFood = lowFood && (hq.outBuf.food || 0) >= 0.75;
      const isUrgFuel = lowFuel && ((hq.outBuf.coal || 0) >= 0.75 || (hq.outBuf.wood || 0) >= 0.75);
      if (tot < 2.5 && !isUrgFood && !isUrgFuel) continue;
      let score = tot;
      if (isUrgFood) score += 24;
      if (isUrgFuel) score += 28;
      if (score > bestScore) {
        bestScore = score;
        const topRes = Object.keys(hq.outBuf).reduce((a, b) => ((hq.outBuf[b] || 0) > (hq.outBuf[a] || 0) ? b : a), 'wood');
        bestCollect = {
          kind: 'collect', urgent: tot >= 7 || isUrgFood || isUrgFuel,
          hqId: d.id, hq, def: d, res: topRes === 'food' ? (d.gatherRes || 'fish') : topRes,
          fromX: hub.cx + d.dx, fromY: hub.cy + d.dy,
          toX: whX, toY: whY
        };
      }
    }

    // 3. Surtir materias primas del Almacén Central → sedes transformadoras (inBuf)
    let bestSupply = null;
    let bestNeed = 0;
    for (const hqId of Object.keys(TRANSFORM_TARGETS)) {
      const hq = hub.hqs[hqId];
      if (!hq || hq.level <= 0) continue;
      if (getHubWorkersAt(hub.id, hqId) <= 0) continue;
      const targets = TRANSFORM_TARGETS[hqId];
      const def = HQ_MAP[hqId];
      for (const rk of Object.keys(targets)) {
        const tgt = targets[rk] * hq.level;
        const cur = (hq.inBuf && hq.inBuf[rk]) || 0;
        const need = tgt - cur;
        const keep = hqId === 'tavern_hq' ? (rk === 'food' ? Math.max(8, pop) : 10) : 0;
        const avail = Math.max(0, (st[rk] || 0) - keep);
        const urgEmpty = cur < 1 && avail >= 1;
        if ((urgEmpty || (cur < tgt * 0.5 && need >= 2 && avail >= 2))) {
          const prio = need + (cur < 1 ? 6 : 0);
          if (prio > bestNeed) {
            bestNeed = prio;
            bestSupply = {
              kind: 'supply', urgent: cur < 1 && avail >= 2,
              hqId, hq, def, res: rk,
              fromX: whX, fromY: whY,
              toX: hub.cx + def.dx, toY: hub.cy + def.dy
            };
          }
        }
      }
    }

    if (bestCollect && (bestCollect.urgent || !bestSupply || bestScore >= bestNeed)) return bestCollect;
    if (bestSupply) return bestSupply;
    return bestCollect;
  }

  function deliverHqOutToWarehouse(hub, hq, def, capUnits, byOwnWorker = false) {
    if (!hub || !hq || !hq.outBuf || !def || capUnits <= 0) return 0;
    const buf = hq.outBuf;
    const st = hub.stock;
    let rem = capUnits;
    let moved = 0;
    let firstKey = null;
    for (const k of Object.keys(buf)) {
      if (rem <= 0.05) break;
      const avail = Math.max(0, Number(buf[k]) || 0);
      if (avail <= 0.05) { delete buf[k]; continue; }
      const take = Math.min(avail, rem);
      buf[k] = Number((avail - take).toFixed(2));
      if (buf[k] <= 0.02) delete buf[k];
      st[k] = Number(((st[k] || 0) + take).toFixed(2));
      rem -= take;
      moved += take;
      if (!firstKey) firstKey = k;
    }
    if (moved > 0.05) {
      const flyKind = firstKey === 'food' ? (def.gatherRes || 'fish') : firstKey;
      const info = RES_INFO[firstKey];
      const tag = byOwnWorker
        ? `→ +${moved.toFixed(1)} ${info ? info.short : ''}`
        : `+${moved.toFixed(1)} ${info ? info.short : ''}`;
      emitDeliveryFx(hub, hub.cx + def.dx, hub.cy + def.dy, flyKind, tag, byOwnWorker ? '#0369A1' : '#0F766E');
    }
    return moved;
  }

  function shouldHqSelfDeliver(hub, hq, freeCntHint = -1) {
    if (!hub || !hq || !hq.outBuf) return false;
    const tot = sumBuf(hq.outBuf);
    if (tot < 1.5) return false;
    const lvl = Math.max(1, hq.level || 1);
    const maxCap = HQ_OUT_CAP_BASE * lvl;
    const selfThresh = Math.min(maxCap * 0.4, 8 * lvl);
    if (tot >= selfThresh) return true;
    const freeCnt = freeCntHint >= 0 ? freeCntHint : getHubFreeCount(hub.id);
    if (freeCnt === 0 && tot >= 4) return true;
    const pop = getHubPeople(hub.id).length;
    if ((hub.stock.food || 0) < Math.max(6, pop) && (hq.outBuf.food || 0) >= 2) return true;
    if (hub.heat < 55 && (hub.stock.wood || 0) < 4 && (hub.stock.coal || 0) < 2 &&
        ((hq.outBuf.wood || 0) >= 2 || (hq.outBuf.coal || 0) >= 1)) return true;
    return false;
  }

  function executeHaulTask(hub, task, capUnits, fxX, fxY) {
    if (!hub || !task || capUnits <= 0) return false;
    const st = hub.stock;
    const whX = hub.cx + 115;
    const whY = hub.cy - 55;
    if (task.kind === 'collect') {
      return deliverHqOutToWarehouse(hub, task.hq, task.def, capUnits, false) > 0.05;
    }
    if (task.kind === 'supply') {
      const targets = TRANSFORM_TARGETS[task.hqId];
      if (!targets) return false;
      task.hq.inBuf = task.hq.inBuf || {};
      const pop = getHubPeople(hub.id).length;
      let rem = capUnits;
      let moved = 0;
      let firstKey = null;
      for (const rk of Object.keys(targets)) {
        if (rem <= 0.05) break;
        const tgt = targets[rk] * task.hq.level;
        const cur = Number(task.hq.inBuf[rk]) || 0;
        const need = Math.max(0, tgt - cur);
        const keep = task.hqId === 'tavern_hq' ? (rk === 'food' ? Math.max(8, pop) : 10) : 0;
        const avail = Math.max(0, (st[rk] || 0) - keep);
        const take = Math.min(rem, need, avail);
        if (take < 0.25) continue;
        st[rk] = Number((st[rk] - take).toFixed(2));
        task.hq.inBuf[rk] = Number((cur + take).toFixed(2));
        rem -= take;
        moved += take;
        if (!firstKey) firstKey = rk;
      }
      if (moved > 0.05) {
        if (isNearCam(task.toX, task.toY, 240)) {
          launchFly(firstKey === 'food' ? 'fish' : firstKey, whX, whY, task.toX, task.toY - 6, false);
          spawnFloat(task.toX, task.toY - 22, `⬇ +${moved.toFixed(0)} ${RES_INFO[firstKey] ? RES_INFO[firstKey].short : ''}`, '#0F766E', 10);
        }
        return true;
      }
      return false;
    }
    return false;
  }

  function depositToHqOut(hub, hq, def, key, amt, fxX, fxY, flyKind, label, color) {
    if (amt <= 0) return false;
    hq.outBuf = hq.outBuf || {};
    const maxCap = HQ_OUT_CAP_BASE * Math.max(1, hq.level || 1);
    const curTot = sumBuf(hq.outBuf);
    const room = Math.max(0, maxCap - curTot);
    if (room < 0.1) return false;
    const add = Number(Math.min(amt, room).toFixed(2));
    hq.outBuf[key] = Number(((hq.outBuf[key] || 0) + add).toFixed(2));
    const qx = hub.cx + def.dx;
    const qy = hub.cy + def.dy;
    if (isNearCam(fxX, fxY, 240) || isNearCam(qx, qy, 220)) {
      launchFly(flyKind, fxX, fxY - 8, qx, qy - 6, false);
      if (label) spawnFloat(qx + (Math.random() - 0.5) * 18, qy - 24, label, color || '#0F172A', 10);
    }
    return true;
  }

  function findNearestFogSector(hub) {
    let bestS = null;
    let bestD = Infinity;
    for (const s of sectors.values()) {
      if (s.explored) continue;
      const d = Math.hypot(s.cx - hub.cx, s.cy - hub.cy);
      if (d < bestD) { bestD = d; bestS = s; }
    }
    return bestS;
  }

  function getScoutSectorDist(hub, sec) {
    if (!hub || !sec) return 1;
    return Math.max(1, Math.hypot(sec.gx - hub.gx, sec.gy - hub.gy));
  }

  function getScoutDayRate(hub, sec, mult = 1) {
    const dist = getScoutSectorDist(hub, sec);
    return (SCOUT_BASE_EXP_DAY * mult) / Math.pow(dist, SCOUT_DIST_EXP);
  }

  // Calcula la necesidad diaria real de un núcleo para fijar la reserva mínima de 2 meses (60 días)
  function getHubDailyNeeds(hub) {
    const needs = { wood: 0, coal: 0, iron: 0, pelt: 0, food: 0, clothes: 0, tools: 0, steel: 0, leisure: 0, imports: 0 };
    if (!hub) return needs;
    const hubPpl = getHubPeople(hub.id);
    const pop = Math.max(1, hubPpl.length);
    const tempC = getHubTempC(hub);
    const furnaceHeatDay = (0.72 + Math.abs(tempC + 6) * 0.036) * DAY_SEC;

    let houseMaintWood = 0;
    let houseMaintCoal = 0;
    for (let i = 0; i < hub.houses.length; i++) {
      const h = hub.houses[i];
      if (!h || h.level <= 0) continue;
      const spec = HOUSE_LEVELS[h.level];
      if (spec && spec.maintRes) {
        houseMaintWood += spec.maintRes.wood || 0;
        houseMaintCoal += spec.maintRes.coal || 0;
      }
    }

    let domCoal = 0;
    let domWood = 0;
    for (let i = 0; i < hubPpl.length; i++) {
      const p = hubPpl[i];
      if (p.houseIdx >= 0 && hub.houses[p.houseIdx] && hub.houses[p.houseIdx].level > 0) {
        const spec = HOUSE_LEVELS[hub.houses[p.houseIdx].level];
        const fuelScale = 1 - (spec ? spec.heatDisc : 0);
        domCoal += 0.45 * fuelScale;
        domWood += 1.0 * fuelScale;
      }
    }

    const mineW = getHubWorkersAt(hub.id, 'mine_hq');
    const tailorW = getHubWorkersAt(hub.id, 'tailor_hq');
    const smithyW = getHubWorkersAt(hub.id, 'smithy_hq');
    const tavernW = getHubWorkersAt(hub.id, 'tavern_hq');
    const hasCoal = mineW > 0 || (hub.stock.coal || 0) >= 12;

    needs.food = pop * 1.0 + tavernW * 1.2;
    needs.wood = houseMaintWood + (hasCoal ? (furnaceHeatDay * 0.45) / RES_INFO.wood.heat : (furnaceHeatDay / RES_INFO.wood.heat) + domWood) + tavernW * 1.2;
    needs.coal = houseMaintCoal + (hasCoal ? (furnaceHeatDay * 0.55) / RES_INFO.coal.heat + domCoal : 0) + smithyW * 1.5;
    needs.clothes = pop / 3;
    needs.pelt = tailorW > 0 ? (pop / 4.5) : 0;
    needs.iron = smithyW > 0 ? (smithyW * 1.5) : 0;
    needs.leisure = (tavernW > 0 || (hub.stock.leisure || 0) > 0) ? pop * 1.0 : 0;
    needs.imports = pop * 1.0;
    return needs;
  }

  function getExportReserve(hub, key, cachedNeeds = null) {
    if (!hub) return 0;
    if (key === 'tools' || key === 'steel') {
      let builtHqs = 0;
      for (let i = 0; i < HQ_DEFS.length; i++) {
        const q = hub.hqs[HQ_DEFS[i].id];
        if (q && q.level > 0) builtHqs++;
      }
      return key === 'tools' ? Math.max(4, Math.ceil(builtHqs * 0.6)) : Math.max(3, Math.ceil(builtHqs * 0.4));
    }
    const needs = cachedNeeds || getHubDailyNeeds(hub);
    const raw = Math.ceil((needs[key] || 0) * EXPORT_RESERVE_DAYS);
    if (key === 'wood') return Math.max(20, raw);
    return raw;
  }

  function getExportSurplus(hub, key, cachedNeeds = null) {
    if (!hub || !RES_INFO[key] || !(RES_INFO[key].expVal > 0)) return 0;
    const keep = getExportReserve(hub, key, cachedNeeds);
    return Math.max(0, Math.floor((hub.stock[key] || 0) - keep));
  }

  function getImportPrice(key) {
    if (key === 'imports') return IMPORT_WHOLESALE;
    const info = RES_INFO[key];
    return Math.max(2, Math.ceil(((info && info.expVal) || 2) * 1.25));
  }

  function getExternalImportNeeds(hub, cachedNeeds = null) {
    const out = [];
    if (!hub) return out;
    const needs = cachedNeeds || getHubDailyNeeds(hub);
    const pop = Math.max(1, getHubPeople(hub.id).length);
    const st = hub.stock;

    // 1. Escasez urgente de supervivencia (comida, carbón, madera)
    const foodNow = st.food || 0;
    const foodTgt = Math.max(8, Math.ceil(pop * 3.5));
    if (foodNow < Math.max(5, Math.ceil(pop * 2))) {
      out.push({ key: 'food', qty: Math.max(1, Math.ceil(foodTgt - foodNow)), urgent: true });
    }
    const coalNow = st.coal || 0;
    if (needs.coal > 0.2) {
      const coalTgt = Math.max(6, Math.ceil(needs.coal * 2.5));
      if (coalNow < Math.max(3, Math.ceil(needs.coal * 1.2))) {
        out.push({ key: 'coal', qty: Math.max(1, Math.ceil(coalTgt - coalNow)), urgent: true });
      }
    }
    const woodNow = st.wood || 0;
    const woodTgt = Math.max(10, Math.ceil(Math.max(2, needs.wood) * 2.2));
    if (woodNow < 7) {
      out.push({ key: 'wood', qty: Math.max(1, Math.ceil(woodTgt - woodNow)), urgent: true });
    }

    // 2. Abrigo, insumos de talleres activos y herramientas básicas sin herrería
    const cloNow = st.clothes || 0;
    const cloTgt = Math.max(3, Math.ceil(pop * 0.8));
    if (cloNow < Math.max(2, Math.ceil(pop * 0.45))) {
      out.push({ key: 'clothes', qty: Math.max(1, Math.ceil(cloTgt - cloNow)), urgent: false });
    }
    if (getHubWorkersAt(hub.id, 'smithy_hq') > 0 && (st.iron || 0) < 4) {
      out.push({ key: 'iron', qty: Math.max(1, Math.ceil(6 - (st.iron || 0))), urgent: false });
    }
    if (getHubWorkersAt(hub.id, 'tailor_hq') > 0 && (st.pelt || 0) < 4) {
      out.push({ key: 'pelt', qty: Math.max(1, Math.ceil(6 - (st.pelt || 0))), urgent: false });
    }
    const hasSmithy = hub.hqs.smithy_hq && hub.hqs.smithy_hq.level > 0;
    if (!hasSmithy && (st.tools || 0) < 2) {
      out.push({ key: 'tools', qty: Math.max(1, Math.ceil(2 - (st.tools || 0))), urgent: false });
    }

    // 3. Importados de lujo (3🪙 → venta 5🪙, +8 moral)
    const impCap = Math.max(4, Math.ceil(pop * 1.4));
    const impNeed = Math.max(0, Math.floor(impCap - (st.imports || 0)));
    if (impNeed > 0) {
      out.push({ key: 'imports', qty: impNeed, urgent: false });
    }
    return out;
  }

  function consumeSurplusForBarter(hub, targetCoins, cachedNeeds = null, excludeKey = null) {
    if (!hub || targetCoins <= 0) return { value: 0, units: 0 };
    const needs = cachedNeeds || getHubDailyNeeds(hub);
    let rawVal = 0;
    let units = 0;
    for (let i = 0; i < EXPORT_ORDER.length && Math.round(rawVal) < targetCoins; i++) {
      const k = EXPORT_ORDER[i];
      if (k === excludeKey) continue;
      const avail = getExportSurplus(hub, k, needs);
      if (avail <= 0) continue;
      const ev = RES_INFO[k].expVal;
      if (!(ev > 0)) continue;
      const rem = Math.max(0, targetCoins - rawVal);
      const take = Math.min(avail, Math.max(1, Math.ceil(rem / ev)));
      if (take <= 0) continue;
      hub.stock[k] -= take;
      rawVal += take * ev;
      units += take;
    }
    const value = units > 0 ? Math.max(1, Math.round(rawVal)) : 0;
    return { value, units };
  }

  function getGatherTarget(hub, hqId, personId) {
    const def = HQ_MAP[hqId];
    const spread = ((personId % 5) - 2) * 26;
    if (def && def.gatherBiomes) {
      let bestSec = null;
      let bestD = Infinity;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (dx === 0 && dy === 0) continue;
          const s = sectors.get(skey(hub.gx + dx, hub.gy + dy));
          if (s && s.explored && def.gatherBiomes.includes(s.biome)) {
            const d = Math.hypot(s.cx - hub.cx, s.cy - hub.cy);
            if (d < bestD) { bestD = d; bestSec = s; }
          }
        }
      }
      if (bestSec) {
        const vx = bestSec.cx - hub.cx;
        const vy = bestSec.cy - hub.cy;
        const len = Math.max(1, Math.hypot(vx, vy));
        // Caminar hasta el borde del bioma adyacente (295 px) para que se vea ir y volver
        const px = -vy / len;
        const py = vx / len;
        return { x: hub.cx + (vx / len) * 295 + px * spread, y: hub.cy + (vy / len) * 295 + py * spread };
      }
    }
    if (def) {
      const len = Math.max(1, Math.hypot(def.dx, def.dy));
      return { x: hub.cx + (def.dx / len) * 275 + spread * 0.5, y: hub.cy + (def.dy / len) * 275 };
    }
    return { x: hub.cx, y: hub.cy };
  }

  function getHubSchoolTargetXp(hub) {
    const sch = hub && hub.hqs && hub.hqs.school_hq;
    if (!sch || sch.level <= 0) return 0;
    if (getHubWorkersAt(hub.id, 'school_hq') <= 0) return 0;
    return SCHOOL_XP_CAPS[sch.level] || 0;
  }

  function emitDeliveryFx(hub, sx, sy, kind, label, color) {
    const whX = hub.cx + 115;
    const whY = hub.cy - 55;
    if (isNearCam(sx, sy, 260) || isNearCam(whX, whY, 220)) {
      launchFly(kind, sx, sy - 8, whX, whY, kind === 'coin');
      if (label) spawnFloat(whX + (Math.random() - 0.5) * 24, whY - 22, label, color || '#0F172A', 10.5);
    }
  }

  // Cuarto de turno (cada 2h dentro de las 8h de trabajo → 4 entregas visibles por día)
  function runWorkerQuarter(p, hub) {
    if (!p.hqId || hub.frozen) return;
    const hq = hub.hqs[p.hqId];
    if (!hq || hq.level <= 0) { p.hqId = null; return; }

    const q = 0.25;
    const xp = workerXp(p, hq.level);
    const wage = workerWage(xp) * q;
    const moralMult = p.moral >= 60 ? 1 : (p.moral >= 30 ? 0.8 : 0.6);
    const coldMult = p.clothesDays <= 0 && getHubTempC(hub) <= -18 ? 0.78 : 1;
    const mult = workerProdMult(xp) * moralMult * coldMult;
    const ringRich = 1 + hub.ring * 0.22;
    const st = hub.stock;
    const def = HQ_MAP[p.hqId];
    const fxX = p.x || (hub.cx + def.dx);
    const fxY = p.y || (hub.cy + def.dy);

    let didDeliver = false;
    hq.outBuf = hq.outBuf || {};
    hq.inBuf = hq.inBuf || {};
    const ib = hq.inBuf;

    // Si nadie recoge el muelle (outBuf), el propio trabajador de la sede lo lleva al Almacén Central
    if (shouldHqSelfDeliver(hub, hq)) {
      const cap = Math.max(HAUL_CAP_PER_TICK, Math.ceil(10 * mult));
      if (deliverHqOutToWarehouse(hub, hq, def, cap, true) > 0.05) {
        didDeliver = true;
      }
    }

    if (didDeliver) {
      // Turno dedicado a transportar la producción propia al almacén
    } else if (p.hqId === 'wood_hq') {
      const baseB = hasAdjacentExploredBiome(hub, ['forest']) ? 1.25 : 1;
      const fieldB = 1 + getFieldProdBonus(hub, ['forest']);
      const amt = Number((8.5 * mult * ringRich * baseB * fieldB * q).toFixed(2));
      didDeliver = depositToHqOut(hub, hq, def, 'wood', amt, fxX, fxY, 'wood', `+${amt.toFixed(1)} Mad.`, '#92400E');
    } else if (p.hqId === 'fish_hq') {
      const baseB = hasAdjacentExploredBiome(hub, ['lake', 'fjord']) ? 1.28 : 1;
      const fieldB = 1 + getFieldProdBonus(hub, ['lake', 'fjord']);
      const amt = Number((6.8 * mult * ringRich * baseB * fieldB * q).toFixed(2));
      didDeliver = depositToHqOut(hub, hq, def, 'food', amt, fxX, fxY, 'fish', `+${amt.toFixed(1)} Com.`, '#0284C7');
    } else if (p.hqId === 'mine_hq') {
      const baseB = hasAdjacentExploredBiome(hub, ['coal', 'iron']) ? 1.35 : 0.85;
      const fieldB = 1 + getFieldProdBonus(hub, ['coal', 'iron']);
      const cAmt = Number((5.4 * mult * ringRich * baseB * fieldB * q).toFixed(2));
      const iAmt = Number((3.8 * mult * ringRich * baseB * fieldB * q).toFixed(2));
      const d1 = depositToHqOut(hub, hq, def, 'coal', cAmt, fxX, fxY, 'coal', `+${cAmt.toFixed(1)} Carb. +${iAmt.toFixed(1)} Hier.`, '#334155');
      const d2 = depositToHqOut(hub, hq, def, 'iron', iAmt, fxX, fxY, 'iron', '', '#334155');
      didDeliver = d1 || d2;
    } else if (p.hqId === 'ranch_hq') {
      const baseB = hasAdjacentExploredBiome(hub, ['hunt']) ? 1.28 : 1;
      const fieldB = 1 + getFieldProdBonus(hub, ['hunt']);
      const fAmt = Number((7.4 * mult * baseB * fieldB * q).toFixed(2));
      const pAmt = Number((4.4 * mult * baseB * fieldB * q).toFixed(2));
      const d1 = depositToHqOut(hub, hq, def, 'food', fAmt, fxX, fxY, 'meat', `+${fAmt.toFixed(1)} Com. +${pAmt.toFixed(1)} Piel`, '#B91C1C');
      const d2 = depositToHqOut(hub, hq, def, 'pelt', pAmt, fxX, fxY, 'pelt', '', '#B91C1C');
      didDeliver = d1 || d2;
    } else if (p.hqId === 'tailor_hq') {
      const want = Math.min(ib.pelt || 0, 4.2 * mult * q);
      if (want >= 0.1) {
        const made = Number((want * 1.5).toFixed(2));
        if (depositToHqOut(hub, hq, def, 'clothes', made, fxX, fxY, 'clothes', `+${made.toFixed(1)} Traj.`, '#7C3AED')) {
          ib.pelt = Math.max(0, Number(((ib.pelt || 0) - want).toFixed(2)));
          didDeliver = true;
        }
      }
    } else if (p.hqId === 'smithy_hq') {
      // Acumular capacidad fraccional entre cuartos; consume hierro+carbón repartidos a inBuf
      hq.prodAcc = (hq.prodAcc || 0) + 3.8 * mult * q;
      let madeTools = 0;
      let madeSteel = 0;
      const curIron = ib.iron || 0;
      const curCoal = ib.coal || 0;
      let uIron = curIron;
      let uCoal = curCoal;
      const makeSteelFirst = st.tools > st.steel * 1.6 + 3;
      if (makeSteelFirst && hq.prodAcc >= 1 && uIron >= 2 && uCoal >= 2) {
        const cnt = Math.min(Math.floor(hq.prodAcc), Math.floor(Math.min(uIron, uCoal) / 2));
        if (cnt >= 1 && depositToHqOut(hub, hq, def, 'steel', cnt, fxX, fxY, 'steel', '', '#0F766E')) {
          uIron -= cnt * 2;
          uCoal -= cnt * 2;
          stats.steelMade += cnt;
          hq.prodAcc -= cnt;
          madeSteel += cnt;
          didDeliver = true;
        }
      }
      if (hq.prodAcc >= 1 && uIron >= 1 && uCoal >= 1) {
        const cnt = Math.min(Math.floor(hq.prodAcc), Math.floor(Math.min(uIron, uCoal)));
        if (cnt >= 1 && depositToHqOut(hub, hq, def, 'tools', cnt, fxX, fxY, 'tools', '', '#EA580C')) {
          uIron -= cnt;
          uCoal -= cnt;
          hq.prodAcc -= cnt;
          madeTools += cnt;
          didDeliver = true;
        }
      }
      if (uIron >= 2 && uCoal >= 2 && st.tools >= 3 && madeSteel === 0 && hq.prodAcc >= 0.5) {
        if (depositToHqOut(hub, hq, def, 'steel', 1, fxX, fxY, 'steel', '', '#0F766E')) {
          uIron -= 2; uCoal -= 2; stats.steelMade += 1;
          hq.prodAcc = Math.max(0, hq.prodAcc - 0.5);
          madeSteel += 1;
          didDeliver = true;
        }
      }
      ib.iron = Math.max(0, Number(uIron.toFixed(2)));
      ib.coal = Math.max(0, Number(uCoal.toFixed(2)));
      if (hq.prodAcc > 6) hq.prodAcc = 6;
      if (madeSteel > 0 || madeTools > 0) {
        const tag = `${madeTools ? `+${madeTools} Herr. ` : ''}${madeSteel ? `+${madeSteel} Acer.` : ''}`.trim();
        if (isNearCam(hub.cx + def.dx, hub.cy + def.dy, 220)) {
          spawnFloat(hub.cx + def.dx, hub.cy + def.dy - 24, tag, madeSteel ? '#0F766E' : '#EA580C', 10.5);
        }
      }
    } else if (p.hqId === 'tavern_hq') {
      const batch = Math.min(2.4 * mult * q, ib.food || 0, ib.wood || 0);
      if (batch >= 0.1) {
        const made = Number((batch * 6.2).toFixed(2));
        if (depositToHqOut(hub, hq, def, 'leisure', made, fxX, fxY, 'leisure', `+${made.toFixed(1)} Ocio`, '#DB2777')) {
          ib.food = Math.max(0, Number(((ib.food || 0) - batch).toFixed(2)));
          ib.wood = Math.max(0, Number(((ib.wood || 0) - batch).toFixed(2)));
          didDeliver = true;
        }
      }
    } else if (p.hqId === 'school_hq') {
      // Forma colonos libres hasta SCHOOL_XP_CAPS[hq.level] (no produce bienes vendibles)
      const targetXp = SCHOOL_XP_CAPS[hq.level] || 0;
      const targetDeliv = targetXp * DELIVERIES_PER_XP;
      const maxStudents = 3 * hq.level;
      const gainDeliv = Math.max(2, Math.ceil(3.5 * mult));
      let trained = 0;
      let leveled = 0;
      for (let i = 0; i < people.length && trained < maxStudents; i++) {
        const stP = people[i];
        if (stP.hubId !== hub.id || stP.hqId || stP.deliveries >= targetDeliv) continue;
        const beforeXp = Math.floor(stP.deliveries / DELIVERIES_PER_XP);
        stP.deliveries = Math.min(targetDeliv, stP.deliveries + gainDeliv);
        const afterXp = Math.floor(stP.deliveries / DELIVERIES_PER_XP);
        if (afterXp > beforeXp) leveled++;
        trained++;
      }
      if (leveled > 0 && isNearCam(hub.cx + def.dx, hub.cy + def.dy)) {
        spawnFloat(hub.cx + def.dx, hub.cy + def.dy - 24, `📚 +${leveled} XP`, '#2563EB', 11);
      }
      // El maestro siempre cobra su salario diario aunque la clase ya esté formada (sumidero sano)
      didDeliver = true;
    } else if (p.hqId === 'export_hq') {
      // Sede unificada de Comercio Exterior: exporta excedentes (>60d) y negocia necesidades por trueque o 🪙
      let budget = Math.max(1, Math.ceil(18 * mult * q));
      let rawSurplusVal = 0;
      let soldQty = 0;
      const needs = getHubDailyNeeds(hub);
      for (let i = 0; i < EXPORT_ORDER.length && budget > 0; i++) {
        const k = EXPORT_ORDER[i];
        const surplus = getExportSurplus(hub, k, needs);
        if (surplus <= 0) continue;
        const sell = Math.min(surplus, budget);
        if (sell <= 0) continue;
        st[k] -= sell;
        budget -= sell;
        soldQty += sell;
        rawSurplusVal += sell * RES_INFO[k].expVal;
      }
      const surplusCoins = soldQty > 0 ? Math.max(1, Math.round(rawSurplusVal)) : 0;

      // Negociar importaciones necesarias: primero con crédito de trueque, luego con monedas
      let barterLeft = surplusCoins;
      let barterUsed = 0;
      let coinsSpent = 0;
      let importedVal = 0;
      let importedUnits = 0;
      let lastImpKey = null;
      let impCap = Math.max(1, Math.ceil(10 * mult * q));
      const impNeeds = getExternalImportNeeds(hub, needs);
      for (let i = 0; i < impNeeds.length && impCap > 0; i++) {
        const req = impNeeds[i];
        const unitPrice = getImportPrice(req.key);
        const want = Math.min(req.qty, impCap);
        const coinFloor = req.urgent ? 4 : 18;
        const availCoins = Math.max(0, Math.floor((coins - coinsSpent) - coinFloor));
        const maxBuy = Math.min(want, Math.floor((barterLeft + availCoins) / unitPrice));
        if (maxBuy <= 0) continue;
        const cost = maxBuy * unitPrice;
        const fromBarter = Math.min(barterLeft, cost);
        const fromCoins = cost - fromBarter;
        barterLeft -= fromBarter;
        barterUsed += fromBarter;
        coinsSpent += fromCoins;
        importedVal += cost;
        importedUnits += maxBuy;
        impCap -= maxBuy;
        st[req.key] = (st[req.key] || 0) + maxBuy;
        lastImpKey = req.key;
      }

      // Liquidación exacta en tesorería y libro diario (barterLeft - coinsSpent === surplusCoins - importedVal)
      coins += barterLeft - coinsSpent;
      if (surplusCoins > 0) {
        stats.exportsDone += 1;
        stats.curDayExports += surplusCoins;
      }
      if (importedUnits > 0) {
        stats.importsDone += importedUnits;
        stats.curDayImports += importedVal;
      }

      const hqX = hub.cx + def.dx;
      const hqY = hub.cy + def.dy;
      if (barterUsed > 0) {
        if (isNearCam(hqX, hqY)) {
          if (barterLeft > 0) launchFly('coin', hqX, hqY - 10, hub.cx + 115, hub.cy - 55, true);
          const lbl = barterLeft > 0
            ? `⇄ Trueque +${importedUnits} · +${barterLeft}🪙`
            : `⇄ Trueque +${importedUnits}`;
          spawnFloat(hqX, hqY - 22, lbl, '#059669', 11.2);
        }
        didDeliver = true;
      } else if (surplusCoins > 0) {
        if (isNearCam(hqX, hqY)) {
          launchFly('coin', hqX, hqY - 10, hub.cx + 115, hub.cy - 55, true);
          spawnFloat(hqX, hqY - 20, `+${surplusCoins}🪙 exp.`, '#059669', 11.5);
        }
        didDeliver = true;
      } else if (importedUnits > 0) {
        const tag = lastImpKey && RES_INFO[lastImpKey] ? RES_INFO[lastImpKey].short : 'Imp.';
        emitDeliveryFx(hub, fxX, fxY, lastImpKey || 'imports', `+${importedUnits} ${tag}`, '#CA8A04');
        didDeliver = true;
      }
    } else if (p.hqId === 'scout_hq') {
      // Caza regular (comida y pieles al muelle) + exploración pausada escalada por distancia al núcleo
      const fAmt = Number((4.8 * mult * q).toFixed(2));
      const pAmt = Number((3.2 * mult * q).toFixed(2));
      const d1 = depositToHqOut(hub, hq, def, 'food', fAmt, fxX, fxY, 'meat', `+${fAmt.toFixed(1)} Caza`, '#0891B2');
      const d2 = depositToHqOut(hub, hq, def, 'pelt', pAmt, fxX, fxY, 'pelt', '', '#0891B2');
      const fog = findNearestFogSector(hub);
      if (fog) {
        const expStep = getScoutDayRate(hub, fog, mult) * q;
        fog.exploreProg = Math.min(100, fog.exploreProg + expStep);
        if (fog.exploreProg >= 100) revealSector(fog, true);
      }
      didDeliver = d1 || d2 || Boolean(fog);
    }

    if (didDeliver) {
      p.deliveries += 0.75; // 4 × 0.75 = 3 entregas por turno de 8h (+1 XP cada 5 entregas)
      const pay = Math.min(wage, Math.max(0, coins));
      coins -= pay;
      p.pocket += pay;
      stats.curDayWages += pay;
      if (pay + 0.01 < wage) {
        p.moral = Math.max(10, p.moral - 2);
      }
      checkMilestones();
    }
  }

  function tryUpgradeHousingFor(p, hub) {
    if (!p.hqId) return;
    const hq = hub.hqs[p.hqId];
    const wage = workerWage(workerXp(p, hq ? hq.level : 1));
    const curRent = p.houseIdx >= 0 && hub.houses[p.houseIdx].level > 0
      ? HOUSE_LEVELS[hub.houses[p.houseIdx].level].rent : 0;

    let bestIdx = p.houseIdx;
    let bestRent = curRent;
    for (let i = 0; i < hub.houses.length; i++) {
      const h = hub.houses[i];
      if (h.level <= 0) continue;
      const spec = HOUSE_LEVELS[h.level];
      if (spec.rent <= bestRent) continue;
      // Puede pagarla si su sueldo cubre comida + calor + alquiler (con colchón o ahorro)
      const reqIncome = PRICES.food + PRICES.heat + spec.rent;
      if (wage >= reqIncome && p.pocket >= spec.rent) {
        if (countHouseTenants(hub.id, i) < spec.cap) {
          bestIdx = i;
          bestRent = spec.rent;
        }
      }
    }
    if (bestIdx !== p.houseIdx) {
      p.houseIdx = bestIdx;
      p.unpaidRent = 0;
    }
  }

  function runPersonConsumption(p, hub) {
    const st = hub.stock;
    tryUpgradeHousingFor(p, hub);

    let satisfied = 0;
    let totalChecks = 1; // comida siempre

    // 1. COMIDA (3🪙/día)
    if (st.food >= 1) {
      if (p.pocket >= PRICES.food) {
        st.food -= 1;
        p.pocket -= PRICES.food;
        coins += PRICES.food;
        stats.curDaySales += PRICES.food;
        p.hungryDays = 0;
        satisfied++;
      } else if (coins >= 2) {
        // Ración de emergencia en el refugio para evitar espiral de muerte injusta
        st.food -= 1;
        p.hungryDays = 0;
        p.moral = Math.max(15, p.moral - 4);
      } else {
        p.hungryDays += 1;
      }
    } else {
      p.hungryDays += 1;
    }

    // 2. VIVIENDA (alquiler) y 3. CALOR DOMÉSTICO (Refugio es gratis!)
    if (p.houseIdx >= 0) {
      const h = hub.houses[p.houseIdx];
      const spec = h && h.level > 0 ? HOUSE_LEVELS[h.level] : null;
      if (!spec) {
        p.houseIdx = -1;
      } else {
        totalChecks += 2;
        // Alquiler
        if (p.pocket >= spec.rent) {
          p.pocket -= spec.rent;
          coins += spec.rent;
          stats.curDayRent += spec.rent;
          p.unpaidRent = 0;
          satisfied++;
        } else {
          p.unpaidRent += 1;
          if (p.unpaidRent >= 2 && countShelterTenants(hub.id) < hub.shelterCap) {
            p.houseIdx = -1;
            p.unpaidRent = 0;
          }
        }
        // Calor doméstico: el inquilino compra combustible (el más abundante) y lo lleva a su casa
        const fuelScale = 1 - spec.heatDisc;
        const coalNeed = 0.45 * fuelScale;
        const woodNeed = 1.0 * fuelScale;
        const buyFuel = p.pocket >= PRICES.heat ? pickMostAbundantFuel(st, woodNeed, coalNeed) : null;
        if (buyFuel) {
          const needAmt = buyFuel === 'coal' ? coalNeed : woodNeed;
          st[buyFuel] = Math.max(0, Number(((st[buyFuel] || 0) - needAmt).toFixed(2)));
          p.pocket -= PRICES.heat;
          coins += PRICES.heat;
          stats.curDaySales += PRICES.heat;
          p.homeFuelCarry = { kind: buyFuel, amt: 1.0, houseIdx: p.houseIdx };
          h.cold = false;
          satisfied++;
        } else if ((h.fuel || 0) >= 0.5) {
          h.cold = false;
          satisfied += 0.5;
        } else {
          h.cold = true;
        }
      }
    }

    // 4. TRAJES (9🪙 cada 3 días ≈ 3🪙/día)
    p.clothesDays = Math.max(0, p.clothesDays - 1);
    if (p.clothesDays <= 0) {
      if (getHubTempC(hub) <= -14) totalChecks++;
      if (st.clothes >= 1 && p.pocket >= PRICES.clothes) {
        st.clothes -= 1;
        p.pocket -= PRICES.clothes;
        coins += PRICES.clothes;
        stats.curDaySales += PRICES.clothes;
        p.clothesDays = 3;
        satisfied++;
      }
    } else {
      satisfied += 0.35;
    }

    // 5. OCIO (3🪙/día)
    if (st.leisure >= 1 && p.pocket >= PRICES.leisure) {
      st.leisure -= 1;
      p.pocket -= PRICES.leisure;
      coins += PRICES.leisure;
      stats.curDaySales += PRICES.leisure;
      p.moral = Math.min(100, p.moral + 6);
    }

    // 6. ARTÍCULOS IMPORTADOS (5🪙/día — veteranos con ahorro)
    if (st.imports >= 1 && p.pocket >= PRICES.imports + 2) {
      st.imports -= 1;
      p.pocket -= PRICES.imports;
      coins += PRICES.imports;
      stats.curDaySales += PRICES.imports;
      p.moral = Math.min(100, p.moral + 8);
    }

    // Ajuste de moral diaria (Refugio tiene techo de moral 78% por hacinamiento suave)
    const ratio = satisfied / Math.max(1, totalChecks);
    const maxMoral = p.houseIdx === -1 ? 78 : (hub.houses[p.houseIdx].level === 3 ? 100 : 92);
    if (p.hungryDays > 0) p.moral = Math.max(5, p.moral - 14);
    else if (ratio >= 0.85) p.moral = Math.min(maxMoral, p.moral + 4);
    else p.moral = Math.max(15, p.moral - 4);
  }

  function onNewDay() {
    day += 1;
    // Mantenimiento diario en monedas y consumo del combustible llevado por los inquilinos
    for (let i = 0; i < hubs.length; i++) {
      const hub = hubs[i];
      for (let j = 0; j < hub.houses.length; j++) {
        const h = hub.houses[j];
        if (h.level <= 0) continue;
        const spec = HOUSE_LEVELS[h.level];
        const payM = Math.min(coins, spec.maintCoins);
        coins -= payM;
        stats.curDayMaint += payM;
        const ten = countHouseTenants(hub.id, j);
        if (ten > 0) {
          const burn = Number((ten * 0.85).toFixed(2));
          h.fuel = Math.max(0, Number(((h.fuel || 0) - burn).toFixed(2)));
          const inTransit = people.some((pp) => pp.hubId === hub.id && pp.homeFuelCarry && pp.homeFuelCarry.houseIdx === j);
          h.cold = h.fuel <= 0.01 && !inTransit;
        } else {
          h.cold = false;
        }
      }
    }

    // Cerrar libro diario (incluyendo mantenimiento de la noche)
    stats.lastDayWages = Math.round(stats.curDayWages);
    stats.lastDaySales = Math.round(stats.curDaySales);
    stats.lastDayRent = Math.round(stats.curDayRent);
    stats.lastDayMaint = Math.round(stats.curDayMaint);
    stats.lastDayExports = Math.round(stats.curDayExports);
    stats.lastDayImports = Math.round(stats.curDayImports);
    stats.lastDayTrade = Math.round(stats.curDayTrade);
    stats.curDayWages = 0;
    stats.curDaySales = 0;
    stats.curDayRent = 0;
    stats.curDayMaint = 0;
    stats.curDayExports = 0;
    stats.curDayImports = 0;
    stats.curDayTrade = 0;

    // Inmigración al Refugio comunitario si el pueblo está bien surtido
    for (let i = 0; i < hubs.length; i++) {
      const hub = hubs[i];
      const shelterUsed = countShelterTenants(hub.id);
      const popNow = getHubPeople(hub.id).length;
      const maxPop = getHubMaxPop(hub);
      if (!hub.frozen && hub.heat >= 45 && shelterUsed < hub.shelterCap && popNow < maxPop && hub.stock.food >= 3) {
        // Calidad del surtido (cuantas más categorías cubiertas, más rápido llegan inmigrantes)
        let score = 0.55;
        if (hub.stock.food >= popNow + 4) score += 0.25;
        if (hub.stock.coal >= 4 || hub.stock.wood >= 10) score += 0.15;
        if (hub.stock.clothes >= 2) score += 0.25;
        if (hub.stock.leisure >= 2) score += 0.2;
        if (hub.stock.imports >= 1) score += 0.3;
        hub.immigProg += score;
        while (hub.immigProg >= 1 && countShelterTenants(hub.id) < hub.shelterCap && getHubPeople(hub.id).length < maxPop) {
          hub.immigProg -= 1;
          const schoolXp = getHubSchoolTargetXp(hub);
          const startDeliv = schoolXp * DELIVERIES_PER_XP;
          createPerson(hub.id, 6, startDeliv);
          if (isNearCam(hub.cx - 125, hub.cy - 55)) {
            spawnFloat(
              hub.cx - 125,
              hub.cy - 82,
              schoolXp > 0 ? `+1 inmigrante (XP ${schoolXp})` : '+1 inmigrante',
              '#1D4ED8',
              13
            );
          }
        }
      }
    }

    // Abandono si alguien lleva 3+ días hambriento (solo si quedan > 2 en el núcleo principal)
    for (let i = people.length - 1; i >= 0; i--) {
      const p = people[i];
      if (p.hungryDays >= 3 && people.length > 2) {
        people.splice(i, 1);
        showToast('Un habitante abandonó el pueblo por falta de comida');
      }
    }

    // Récords
    const tp = getTotalPop();
    if (tp > best.bestPop) best.bestPop = tp;
    if (day > best.bestDay) best.bestDay = day;
    if (Math.floor(coins) > best.bestCoins) best.bestCoins = Math.floor(coins);
    saveBest(best);
    checkMilestones();
    persistSave();
  }

  function checkMilestones() {
    for (let i = 0; i < MILESTONES.length; i++) {
      const m = MILESTONES[i];
      if (milestonesDone[m.id]) continue;
      if (m.check()) {
        milestonesDone[m.id] = true;
        showToast(`★ Hito: ${m.label}`);
      }
    }
  }

  function isNearCam(x, y, pad = 220) {
    return Math.abs(x - camX) <= vw * 0.5 + pad && Math.abs(y - camY) <= vh * 0.5 + pad;
  }

  /* -------------------- Serialización (guardado automático) -------------------- */

  function persistSave() {
    if (phase === 'GAME_OVER' || !hubs.length) return;
    try {
      const secArr = [];
      for (const s of sectors.values()) {
        const fl = s.field && (s.field.level > 0 || s.field.building || sumBuf(s.field.paid) > 0);
        if (s.explored || s.exploreProg > 0 || (s.fogPaid.coins || 0) > 0 || (s.fogPaid.wood || 0) > 0 || fl) {
          const entry = { gx: s.gx, gy: s.gy, ex: s.explored, pr: Number(s.exploreProg.toFixed(1)), fp: s.fogPaid, hid: s.hubId };
          if (fl) {
            entry.fd = {
              l: s.field.level, p: s.field.paid, b: Boolean(s.field.building),
              wd: Number((s.field.workDone || 0).toFixed(2)), wr: Number(s.field.workReq || 0),
              dk: Number(s.field.workDay || 0), dd: Number((s.field.dayHoursDone || 0).toFixed(2)),
              bh: typeof s.field.hubId === 'number' ? s.field.hubId : -1
            };
          }
          secArr.push(entry);
        }
      }
      const payload = {
        v: 2,
        worldSeed, elapsed: Math.floor(elapsed), day, dayTime: Number(dayTime.toFixed(2)),
        coins: Math.floor(coins),
        bagLvl, bootsLvl, cartLvl, rangeLvl,
        px: Math.round(player.x), py: Math.round(player.y),
        pStack: player.stack.slice(0, 60),
        hubs: hubs.map((h) => ({
          id: h.id, name: h.name, gx: h.gx, gy: h.gy, isMain: h.isMain,
          heat: Number(h.heat.toFixed(1)), frozen: h.frozen, shelterCap: h.shelterCap,
          allowOvertime: h.allowOvertime !== false,
          stock: h.stock,
          houses: h.houses.map((x) => ({
            level: x.level, paid: x.paid,
            building: Boolean(x.building), workDone: Number((x.workDone || 0).toFixed(2)), workReq: Number(x.workReq || 0),
            dKey: Number(x.workDay || 0), dDone: Number((x.dayHoursDone || 0).toFixed(2)),
            fl: Number((x.fuel || 0).toFixed(2)), cold: Boolean(x.cold)
          })),
          hqs: Object.fromEntries(Object.keys(h.hqs).map((k) => [k, {
            level: h.hqs[k].level, paid: h.hqs[k].paid,
            building: Boolean(h.hqs[k].building), workDone: Number((h.hqs[k].workDone || 0).toFixed(2)), workReq: Number(h.hqs[k].workReq || 0),
            dKey: Number(h.hqs[k].workDay || 0), dDone: Number((h.hqs[k].dayHoursDone || 0).toFixed(2)),
            prodAcc: Number((h.hqs[k].prodAcc || 0).toFixed(2)),
            ob: h.hqs[k].outBuf || {}, ib: h.hqs[k].inBuf || {}
          }])),
          immigProg: Number(h.immigProg.toFixed(2))
        })),
        people: people.map((p) => ({
          hubId: p.hubId, shift: p.shift, hqId: p.hqId, houseIdx: p.houseIdx,
          pocket: Number(p.pocket.toFixed(2)), deliveries: Number((p.deliveries || 0).toFixed(2)), clothesDays: p.clothesDays,
          moral: Math.round(p.moral), hungryDays: p.hungryDays,
          lastWorkDay: p.lastWorkDay, workQuarter: p.workQuarter || 0,
          lastShopDay: p.lastShopDay, lastOtDay: typeof p.lastOtDay === 'number' ? p.lastOtDay : -1
        })),
        parties: expansionParties,
        routes: tradeRoutes.map((r) => ({ aId: r.aId, bId: r.bId, x: Math.round(r.x), y: Math.round(r.y), dir: r.dir, carrying: r.carrying, amount: r.amount, lastProfit: r.lastProfit })),
        sectors: secArr,
        stats,
        milestonesDone
      };
      Storage.set(SAVE_KEY, JSON.stringify(payload));
    } catch {
      // Ignorar cuota llena
    }
  }

  function loadSavedRun() {
    try {
      const raw = Storage.get(SAVE_KEY, '');
      if (!raw) return false;
      const p = JSON.parse(raw);
      if (!p || p.v !== 2 || !Array.isArray(p.hubs) || !p.hubs.length) return false;

      worldSeed = Number(p.worldSeed) || 1337;
      elapsed = Number(p.elapsed) || 0;
      day = Number(p.day) || 1;
      dayTime = Number(p.dayTime) || 2;
      coins = Number(p.coins) || 95;
      bagLvl = Math.max(0, Math.min(3, Number(p.bagLvl) || 0));
      bootsLvl = Math.max(0, Math.min(3, Number(p.bootsLvl) || 0));
      cartLvl = Math.max(0, Math.min(2, Number(p.cartLvl) || 0));
      rangeLvl = Math.max(0, Math.min(2, Number(p.rangeLvl) || 0));

      sectors = new Map();
      hubs = [];
      people = [];
      expansionParties = [];
      tradeRoutes = [];
      groundItems = [];
      flying = [];
      particles = [];
      floats = [];
      nextPersonId = 1;
      nextPartyId = 1;
      nextRouteId = 1;
      milestonesDone = p.milestonesDone || {};
      stats = Object.assign({
        exportsDone: 0, importsDone: 0, steelMade: 0, sectorsRevealed: 0,
        lastDayWages: 0, lastDaySales: 0, lastDayRent: 0, lastDayMaint: 0, lastDayExports: 0, lastDayImports: 0, lastDayTrade: 0,
        curDayWages: 0, curDaySales: 0, curDayRent: 0, curDayMaint: 0, curDayExports: 0, curDayImports: 0, curDayTrade: 0
      }, p.stats || {});

      // Reconstruir núcleos (compatible con guardados v2 previos sin school_hq/building/allowOvertime)
      for (let i = 0; i < p.hubs.length; i++) {
        const hd = p.hubs[i];
        const h = createHub(hd.gx, hd.gy, Boolean(hd.isMain), hd.stock, hd.name);
        h.heat = Math.max(0, Math.min(100, Number(hd.heat) || 60));
        h.frozen = Boolean(hd.frozen);
        h.allowOvertime = hd.allowOvertime !== false;
        h.immigProg = Number(hd.immigProg) || 0;
        if (Array.isArray(hd.houses)) {
          for (let j = 0; j < Math.min(h.houses.length, hd.houses.length); j++) {
            const x = hd.houses[j];
            h.houses[j].level = Math.max(0, Math.min(3, Number(x.level) || 0));
            h.houses[j].paid = x.paid || {};
            h.houses[j].building = Boolean(x.building) && h.houses[j].level < 3;
            h.houses[j].workReq = Number(x.workReq) || (h.houses[j].building ? HOUSE_LEVELS[h.houses[j].level + 1].workHours : 0);
            h.houses[j].workDone = Math.max(0, Math.min(h.houses[j].workReq, Number(x.workDone) || 0));
            h.houses[j].workDay = Number(x.dKey) || day;
            h.houses[j].dayHoursDone = Math.max(0, Number(x.dDone) || 0);
            h.houses[j].fuel = typeof x.fl === 'number' ? Math.max(0, Number(x.fl)) : null;
            h.houses[j].cold = Boolean(x.cold);
            h.houses[j].noFunds = false;
          }
        }
        if (hd.hqs) {
          for (const k of Object.keys(h.hqs)) {
            if (hd.hqs[k]) {
              const qd = hd.hqs[k];
              h.hqs[k].level = Math.max(0, Math.min(3, Number(qd.level) || 0));
              h.hqs[k].paid = qd.paid || {};
              h.hqs[k].building = Boolean(qd.building) && h.hqs[k].level < 3;
              h.hqs[k].workReq = Number(qd.workReq) || (h.hqs[k].building && HQ_MAP[k] ? HQ_MAP[k].workHours[h.hqs[k].level + 1] : 0);
              h.hqs[k].workDone = Math.max(0, Math.min(h.hqs[k].workReq, Number(qd.workDone) || 0));
              h.hqs[k].workDay = Number(qd.dKey) || day;
              h.hqs[k].dayHoursDone = Math.max(0, Number(qd.dDone) || 0);
              h.hqs[k].prodAcc = Number(qd.prodAcc) || 0;
              h.hqs[k].outBuf = qd.ob && typeof qd.ob === 'object' ? Object.assign({}, qd.ob) : {};
              h.hqs[k].inBuf = qd.ib && typeof qd.ib === 'object' ? Object.assign({}, qd.ib) : {};
              h.hqs[k].noFunds = false;
            }
          }
          // Migración retrocompatible: fusionar antiguas import_hq y trade_hq en export_hq (Comercio Exterior)
          const refundBag = (bag) => {
            if (!bag || typeof bag !== 'object') return;
            for (const rk of Object.keys(bag)) {
              const amt = Number(bag[rk]) || 0;
              if (amt > 0 && Object.prototype.hasOwnProperty.call(h.stock, rk)) {
                h.stock[rk] += amt;
              }
            }
          };
          const legacyIds = ['import_hq', 'trade_hq'];
          for (let li = 0; li < legacyIds.length; li++) {
            const lq = hd.hqs[legacyIds[li]];
            if (!lq || !h.hqs.export_hq) continue;
            const eq = h.hqs.export_hq;
            const lLvl = Math.max(0, Math.min(3, Number(lq.level) || 0));
            if (lLvl > eq.level) {
              eq.level = lLvl;
              if (eq.level >= 3) {
                eq.building = false;
                eq.workReq = 0;
                eq.workDone = 0;
              }
            }
            refundBag(lq.paid);
            refundBag(lq.ob);
            refundBag(lq.ib);
          }
        }
      }

      // Reconstruir sectores explorados/parciales (y mejoras de campos)
      if (Array.isArray(p.sectors)) {
        for (let i = 0; i < p.sectors.length; i++) {
          const sd = p.sectors[i];
          const s = createSector(sd.gx, sd.gy, Boolean(sd.ex));
          s.explored = Boolean(sd.ex);
          s.exploreProg = s.explored ? 100 : (Number(sd.pr) || 0);
          s.fogPaid = sd.fp || { coins: 0, wood: 0 };
          if (sd.hid >= 0) { s.hubId = sd.hid; s.hasSite = false; }
          if (sd.fd && s.field) {
            const fd = sd.fd;
            s.field.level = Math.max(0, Math.min(3, Number(fd.l) || 0));
            s.field.paid = fd.p || {};
            s.field.building = Boolean(fd.b) && s.field.level < 3;
            const nextSpec = FIELD_UPGS[s.field.level + 1];
            s.field.workReq = Number(fd.wr) || (s.field.building && nextSpec ? nextSpec.workHours : 0);
            s.field.workDone = Math.max(0, Math.min(s.field.workReq, Number(fd.wd) || 0));
            s.field.workDay = Number(fd.dk) || day;
            s.field.dayHoursDone = Math.max(0, Number(fd.dd) || 0);
            s.field.hubId = typeof fd.bh === 'number' ? fd.bh : 0;
            s.field.noFunds = false;
          }
          if (s.explored) ensureFrontierAround(s.gx, s.gy);
        }
      }

      // Reconstruir habitantes
      if (Array.isArray(p.people)) {
        for (let i = 0; i < p.people.length; i++) {
          const pd = p.people[i];
          const hId = Math.max(0, Math.min(hubs.length - 1, Number(pd.hubId) || 0));
          const per = createPerson(hId, Number(pd.pocket) || 6, Number(pd.deliveries) || 0);
          per.shift = (Number(pd.shift) || 0) % 3;
          const rawHqId = (pd.hqId === 'import_hq' || pd.hqId === 'trade_hq') ? 'export_hq' : pd.hqId;
          const targetHqObj = rawHqId ? hubs[hId].hqs[rawHqId] : null;
          if (targetHqObj && targetHqObj.level > 0) {
            const assignedNow = getHubWorkersAt(hId, rawHqId);
            per.hqId = assignedNow < targetHqObj.level ? rawHqId : null;
          } else {
            per.hqId = null;
          }
          per.houseIdx = typeof pd.houseIdx === 'number' && pd.houseIdx >= -1 && pd.houseIdx < 3 ? pd.houseIdx : -1;
          per.clothesDays = Number(pd.clothesDays) || 1;
          per.moral = Number(pd.moral) || 75;
          per.hungryDays = Number(pd.hungryDays) || 0;
          per.lastWorkDay = typeof pd.lastWorkDay === 'number' ? pd.lastWorkDay : -1;
          per.workQuarter = typeof pd.workQuarter === 'number'
            ? pd.workQuarter
            : (per.lastWorkDay >= day ? 4 : 0);
          per.lastShopDay = typeof pd.lastShopDay === 'number' ? pd.lastShopDay : -1;
          per.lastOtDay = typeof pd.lastOtDay === 'number' ? pd.lastOtDay : -1;
        }
      }

      // Inicializar reserva doméstica en guardados previos que no tenían campo fuel
      for (let i = 0; i < hubs.length; i++) {
        const hb = hubs[i];
        for (let j = 0; j < hb.houses.length; j++) {
          const hs = hb.houses[j];
          if (hs.fuel === null || hs.fuel === undefined) {
            const ten = hs.level > 0 ? countHouseTenants(hb.id, j) : 0;
            hs.fuel = !hs.cold ? ten : 0;
          }
        }
      }

      if (Array.isArray(p.parties)) expansionParties = p.parties.map((ep) => Object.assign({ id: nextPartyId++, speed: 96 }, ep));
      if (Array.isArray(p.routes)) tradeRoutes = p.routes.map((r) => Object.assign({ id: nextRouteId++ }, r));
      syncAutoCaravans();

      player.x = Number(p.px) || 0;
      player.y = Number(p.py) || 40;
      player.sledX = player.x - 24;
      player.sledY = player.y;
      player.stack = Array.isArray(p.pStack) ? p.pStack.filter((k) => Boolean(RES_INFO[k])) : [];
      camX = player.x;
      camY = player.y;
      panelHubId = 0;
      return true;
    } catch {
      return false;
    }
  }

  function resetRun() {
    worldSeed = ((Date.now() ^ Math.floor(Math.random() * 0xfffffff)) >>> 0) || 1337;
    elapsed = 0;
    day = 1;
    dayTime = 1.5;
    coins = 95;
    gustTimer = 72;
    gustActive = 0;
    autosaveTimer = 10;
    bagLvl = 0;
    bootsLvl = 0;
    cartLvl = 0;
    rangeLvl = 0;
    pickingSite = false;
    panelHubId = 0;
    panelTab = 'summary';

    sectors = new Map();
    hubs = [];
    people = [];
    expansionParties = [];
    tradeRoutes = [];
    groundItems = [];
    flying = [];
    particles = [];
    floats = [];
    milestonesDone = {};
    nextPersonId = 1;
    nextPartyId = 1;
    nextRouteId = 1;
    nextShiftIdx = 0;

    stats = {
      exportsDone: 0, importsDone: 0, steelMade: 0, sectorsRevealed: 0,
      lastDayWages: 0, lastDaySales: 0, lastDayRent: 0, lastDayMaint: 0, lastDayExports: 0, lastDayImports: 0, lastDayTrade: 0,
      curDayWages: 0, curDaySales: 0, curDayRent: 0, curDayMaint: 0, curDayExports: 0, curDayImports: 0, curDayTrade: 0
    };

    // Núcleo 1 (centro) con stock inicial cómodo para sostener los primeros 3 días de obra
    createHub(0, 0, true, { wood: 20, coal: 6, iron: 0, pelt: 2, food: 18, clothes: 2, tools: 0, steel: 0, leisure: 2, imports: 0 });
    // Bosque (-1,0) y Lago (+1,0) ya explorados pero alejados; Norte/Sur en niebla
    createSector(-1, 0, true);
    createSector(1, 0, true);
    ensureFrontierAround(-1, 0);
    ensureFrontierAround(1, 0);

    // 4 habitantes iniciales en el Refugio Comunitario (10 plazas gratis)
    for (let i = 0; i < 4; i++) createPerson(0, 7, 0);

    player.x = 0;
    player.y = 44;
    player.sledX = -24;
    player.sledY = 44;
    player.vx = 0;
    player.vy = 0;
    player.stack = [];
    player.dropCd = 0;
    player.buildCd = 0;
    player.hammerFxCd = 0;
    camX = player.x;
    camY = player.y;
  }

  function initSnow() {
    snow = [];
    for (let i = 0; i < 34; i++) {
      snow.push({
        x: Math.random(),
        y: Math.random(),
        r: 1.2 + Math.random() * 1.9,
        sp: 0.045 + Math.random() * 0.075,
        wx: -0.02 + Math.random() * 0.014,
        a: 0.35 + Math.random() * 0.42
      });
    }
  }

  /* -------------------- Update (60 FPS, culling + simulación agregada) -------------------- */

  function update(dt) {
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0 && ui.toast) ui.toast.classList.remove('is-show');
    }
    if (coinSfxCd > 0) coinSfxCd -= dt;

    // Nieve sutil incluso en menú
    const gustMul = gustActive > 0 ? 2.1 : 1;
    for (let i = 0; i < snow.length; i++) {
      const s = snow[i];
      s.y += s.sp * gustMul * dt;
      s.x += s.wx * gustMul * dt;
      if (s.y > 1) { s.y -= 1; s.x = Math.random(); }
      if (s.x < 0) s.x += 1;
      if (s.x > 1) s.x -= 1;
    }

    if (phase !== 'PLAYING') return;

    elapsed += dt;
    dayTime += (24 / DAY_SEC) * dt;
    if (dayTime >= 24) {
      dayTime -= 24;
      onNewDay();
    }

    // Ráfagas de ventisca (aumentan con los días)
    if (gustActive > 0) {
      gustActive = Math.max(0, gustActive - dt);
    } else {
      gustTimer -= dt;
      if (gustTimer <= 0) {
        gustActive = Math.min(18, 9 + day * 0.35);
        gustTimer = Math.max(38, 76 - day * 1.4);
        showToast('¡Ventisca! Aumenta el consumo de calor');
      }
    }

    // 1. Movimiento del jugador (WASD/flechas o joystick virtual táctil)
    let ix = 0;
    let iy = 0;
    if (keys.left) ix -= 1;
    if (keys.right) ix += 1;
    if (keys.up) iy -= 1;
    if (keys.down) iy += 1;
    if (joy.active && (Math.abs(joy.dx) > 0.06 || Math.abs(joy.dy) > 0.06)) {
      ix = joy.dx;
      iy = joy.dy;
    }
    const ilen = Math.hypot(ix, iy);
    if (ilen > 1) { ix /= ilen; iy /= ilen; }
    const cap = getBagCap();
    const loadRatio = player.stack.length / Math.max(1, cap);
    const sp = getPlayerSpeed() * (1 - getWeightSlowdown() * loadRatio);
    player.vx = ix * sp;
    player.vy = iy * sp;
    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // Limitar suavemente a los sectores existentes (explorados + borde inmediato)
    if (ilen > 0.05) {
      player.angle = Math.atan2(player.vy, player.vx);
      player.bob += dt * (9 + 4 * ilen);
    }
    player.swayX += (-player.vx * 0.015 - player.swayX) * Math.min(1, dt * 8);
    player.swayY += (-player.vy * 0.015 - player.swayY) * Math.min(1, dt * 8);

    // Física suave del trineo / carreta remolcado detrás del jugador
    const sdX = player.sledX - player.x;
    const sdY = player.sledY - player.y;
    const sdLen = Math.hypot(sdX, sdY);
    const wantDist = cartLvl >= 2 ? 28 : 24;
    if (sdLen > 0.5) {
      const targetSx = player.x + (sdX / sdLen) * wantDist;
      const targetSy = player.y + (sdY / sdLen) * wantDist;
      player.sledX += (targetSx - player.sledX) * Math.min(1, dt * 11);
      player.sledY += (targetSy - player.sledY) * Math.min(1, dt * 11);
    } else {
      player.sledX = player.x - Math.cos(player.angle) * wantDist;
      player.sledY = player.y - Math.sin(player.angle) * wantDist;
    }

    // Cámara suave siguiendo al jugador
    camX += (player.x - camX) * Math.min(1, dt * 7.5);
    camY += (player.y - camY) * Math.min(1, dt * 7.5);

    // 2. Recolección manual de nodos en sectores explorados cercanos al jugador
    const pgx = Math.round(player.x / SECTOR_SIZE);
    const pgy = Math.round(player.y / SECTOR_SIZE);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const sec = sectors.get(skey(pgx + dx, pgy + dy));
        if (!sec || !sec.explored) continue;
        const fSpec = sec.field && sec.field.level > 0 ? FIELD_UPGS[sec.field.level] : null;
        const regenMul = fSpec ? fSpec.regen : 1;
        const extraDrop = fSpec ? fSpec.extraDrop : 0;
        for (let i = 0; i < sec.nodes.length; i++) {
          const n = sec.nodes[i];
          if (!n.ready) {
            n.cd -= dt * regenMul;
            if (n.cd <= 0) n.ready = true;
          } else if (player.stack.length < cap && Math.hypot(player.x - n.x, player.y - n.y) < 42) {
            n.ready = false;
            n.cd = n.respawn;
            const kind = n.kind;
            const takeCnt = Math.min(1 + extraDrop, cap - player.stack.length);
            for (let tc = 0; tc < takeCnt; tc++) {
              launchFly(kind, n.x, n.y - 6, player.x, player.y - 14 - player.stack.length * 3, false);
              player.stack.push(kind);
            }
            spawnParticles(n.x, n.y, RES_INFO[kind].light, 4, 55, 2.8);
            apiRef && apiRef.audio.play('pickup');
          }
        }
      }
    }

    // 3. Entrega manual a Horno / Almacén / Muelle de exportación y pisado de casillas de obra
    player.dropCd = Math.max(0, player.dropCd - dt);
    player.buildCd = Math.max(0, player.buildCd - dt);
    const nearInfo = getNearestHub(player.x, player.y);
    const nearHub = nearInfo.hub;

    if (nearHub && nearInfo.dist < 420 && player.stack.length > 0 && player.dropCd <= 0) {
      // Horno del núcleo: acepta madera y carbón (+calor y +moneda pequeña)
      const fDist = Math.hypot(player.x - nearHub.cx, player.y - (nearHub.cy - 70));
      if (fDist < 68) {
        const idx = player.stack.findIndex((k) => k === 'coal' || k === 'wood');
        if (idx >= 0) {
          const k = player.stack.splice(idx, 1)[0];
          const gainH = RES_INFO[k].heat;
          nearHub.heat = Math.min(100, nearHub.heat + gainH);
          if (nearHub.frozen && nearHub.heat >= 22) {
            nearHub.frozen = false;
            showToast(`${nearHub.name} reencendido`);
          }
          const tip = k === 'coal' ? 3 : 1;
          coins += tip;
          launchFly(k, player.x, player.y - 16, nearHub.cx, nearHub.cy - 76, false);
          spawnFloat(nearHub.cx, nearHub.cy - 102, `+${gainH}% 🔥`, '#EA580C', 12);
          apiRef && apiRef.audio.play('drop');
          player.dropCd = 0.085;
        }
      }
      // Almacén Central: deposita cualquier recurso de la mochila (+ pequeña prima manual para evitar bloqueo)
      const wDist = Math.hypot(player.x - (nearHub.cx + 115), player.y - (nearHub.cy - 55));
      if (wDist < 66 && player.dropCd <= 0 && player.stack.length > 0) {
        const k = player.stack.pop();
        depositToWarehouse(nearHub, k, 1);
        launchFly(k, player.x, player.y - 16, nearHub.cx + 115, nearHub.cy - 60, false);
        apiRef && apiRef.audio.play('drop');
        player.dropCd = 0.075;
      }
    }

    // Casillas de obra en el suelo (casas, sedes y balizas de niebla)
    // Si una obra ya tiene sus materiales (building === true), el líder puede avanzar horas manualmente (0🪙)
    player.hammerFxCd = Math.max(0, (player.hammerFxCd || 0) - dt);
    let manualBuilding = false;
    if (nearHub && nearInfo.dist < 420) {
      for (let i = 0; i < nearHub.houses.length && !manualBuilding; i++) {
        const h = nearHub.houses[i];
        if (!h.building || h.level >= 3) continue;
        const hx = nearHub.cx + h.dx;
        const hy = nearHub.cy + h.dy;
        if (Math.hypot(player.x - hx, player.y - hy) < 40) {
          manualBuilding = true;
          const site = { kind: 'house', obj: h, idx: i, x: hx, y: hy };
          const fx = player.hammerFxCd <= 0 ? '🔨' : '';
          if (fx) {
            player.hammerFxCd = 0.45;
            apiRef && apiRef.audio.play('click');
          }
          advanceBuildSite(nearHub, site, dt * PLAYER_BUILD_RATE, hx, hy, fx, false);
        }
      }
      for (let i = 0; i < HQ_DEFS.length && !manualBuilding; i++) {
        const d = HQ_DEFS[i];
        const hq = nearHub.hqs[d.id];
        if (!hq || !hq.building || hq.level >= 3) continue;
        const qx = nearHub.cx + d.dx;
        const qy = nearHub.cy + d.dy;
        if (Math.hypot(player.x - qx, player.y - qy) < 38) {
          manualBuilding = true;
          const site = { kind: 'hq', obj: hq, def: d, x: qx, y: qy };
          const fx = player.hammerFxCd <= 0 ? '🔨' : '';
          if (fx) {
            player.hammerFxCd = 0.45;
            apiRef && apiRef.audio.play('click');
          }
          advanceBuildSite(nearHub, site, dt * PLAYER_BUILD_RATE, qx, qy, fx, false);
        }
      }
    }

    player.lockToastCd = Math.max(0, (player.lockToastCd || 0) - dt);
    // Ayuda manual del líder en puestos de campo en obra (gratis, 0🪙)
    if (!manualBuilding) {
      for (let dx = -1; dx <= 1 && !manualBuilding; dx++) {
        for (let dy = -1; dy <= 1 && !manualBuilding; dy++) {
          const sec = sectors.get(skey(pgx + dx, pgy + dy));
          if (!sec || !sec.explored || !sec.field || !sec.field.building) continue;
          const pos = getFieldPostPos(sec);
          if (Math.hypot(player.x - pos.x, player.y - pos.y) < 42) {
            manualBuilding = true;
            const ownerHub = hubs[sec.field.hubId] || nearHub || hubs[0];
            const site = { kind: 'field', obj: sec.field, sec, x: pos.x, y: pos.y };
            const fx = player.hammerFxCd <= 0 ? '🔨' : '';
            if (fx) { player.hammerFxCd = 0.45; apiRef && apiRef.audio.play('click'); }
            advanceBuildSite(ownerHub, site, dt * PLAYER_BUILD_RATE, pos.x, pos.y, fx, false);
          }
        }
      }
    }

    // Reparto manual gratuito cuando el líder pasa junto a una sede activa (vacía muelle / surte taller)
    if (nearHub && nearInfo.dist < 420 && player.dropCd <= 0) {
      for (let i = 0; i < HQ_DEFS.length; i++) {
        const d = HQ_DEFS[i];
        const hq = nearHub.hqs[d.id];
        if (!hq || hq.level <= 0) continue;
        const qx = nearHub.cx + d.dx;
        const qy = nearHub.cy + d.dy;
        if (Math.hypot(player.x - qx, player.y - qy) < 44) {
          if (sumBuf(hq.outBuf) >= 0.5) {
            executeHaulTask(nearHub, { kind: 'collect', hqId: d.id, hq, def: d, fromX: qx, fromY: qy, toX: nearHub.cx + 115, toY: nearHub.cy - 55 }, 12, player.x, player.y);
            player.dropCd = 0.25;
            break;
          }
          if (TRANSFORM_TARGETS[d.id]) {
            if (executeHaulTask(nearHub, { kind: 'supply', hqId: d.id, hq, def: d, fromX: nearHub.cx + 115, fromY: nearHub.cy - 55, toX: qx, toY: qy }, 8, player.x, player.y)) {
              player.dropCd = 0.25;
              break;
            }
          }
        }
      }
    }

    if (!manualBuilding && player.buildCd <= 0) {
      // A) Obras al pisar dentro del núcleo: cobran SOLO desde la bolsa del jugador (nunca vacían el almacén al pasar)
      if (nearHub && nearInfo.dist < 420) {
        let hitPad = false;
        // Solares de casas
        for (let i = 0; i < nearHub.houses.length && !hitPad; i++) {
          const h = nearHub.houses[i];
          if (h.level >= 3 || h.building) continue;
          const hx = nearHub.cx + h.dx;
          const hy = nearHub.cy + h.dy;
          if (Math.hypot(player.x - hx, player.y - hy) < 38) {
            hitPad = true;
            const spec = HOUSE_LEVELS[h.level + 1];
            if (dripPayPad(spec.cost, h.paid, null, hx, hy)) {
              upgradeHouse(nearHub.id, i, true);
            }
            player.buildCd = 0.09;
          }
        }
        // Solares de sedes (comprobar nivel de Escuela / arquitecto; solo cobra de la bolsa al pasar)
        for (let i = 0; i < HQ_DEFS.length && !hitPad; i++) {
          const d = HQ_DEFS[i];
          const hq = nearHub.hqs[d.id];
          if (!hq || hq.level >= 3 || hq.building) continue;
          const qx = nearHub.cx + d.dx;
          const qy = nearHub.cy + d.dy;
          if (Math.hypot(player.x - qx, player.y - qy) < 36) {
            hitPad = true;
            const nextLvl = hq.level + 1;
            const reqSch = getHqSchoolReq(d.id, nextLvl);
            if (reqSch > 0 && getHubSchoolLevel(nearHub) < reqSch) {
              if (player.lockToastCd <= 0) {
                showToast(`🔒 ${d.name} Nv.${nextLvl} requiere Escuela Nv.${reqSch} (arquitecto)`);
                player.lockToastCd = 2.6;
              }
            } else {
              const cost = d.costs[nextLvl];
              if (dripPayPad(cost, hq.paid, null, qx, qy)) {
                upgradeHq(nearHub.id, d.id, true);
              }
            }
            player.buildCd = 0.09;
          }
        }
      }

      // B) Balizas de sectores en niebla (materiales solo desde la bolsa al pisar)
      if (player.buildCd <= 0) {
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            const sec = sectors.get(skey(pgx + dx, pgy + dy));
            if (!sec || sec.explored) continue;
            // Posición de la baliza en el borde mirando al origen
            const dirX = sec.cx === 0 ? 0 : (sec.cx > 0 ? -1 : 1);
            const dirY = sec.cy === 0 ? 0 : (sec.cy > 0 ? -1 : 1);
            const bx = sec.cx + dirX * (SECTOR_SIZE * 0.34);
            const by = sec.cy + dirY * (SECTOR_SIZE * 0.34);
            if (Math.hypot(player.x - bx, player.y - by) < 46) {
              if (dripPayPad(sec.fogCost, sec.fogPaid, null, bx, by)) {
                revealSector(sec, false);
              }
              player.buildCd = 0.095;
            }
          }
        }
      }
    }

    // Contar desempleados por núcleo (construcción + reparto de materias primas)
    const hubFreeCounts = new Array(hubs.length).fill(0);
    for (let i = 0; i < people.length; i++) {
      const pp = people[i];
      if (!pp.hqId && pp.hubId >= 0 && pp.hubId < hubs.length) hubFreeCounts[pp.hubId]++;
    }

    // 4. Calor y auto-alimentación de hornos (0 trabajo: toma automáticamente el combustible más abundante)
    for (let i = 0; i < hubs.length; i++) {
      const hub = hubs[i];
      const tempC = getHubTempC(hub);
      const coldHouses = hub.houses.reduce((acc, h) => acc + (h.level > 0 && h.cold ? 1 : 0), 0);
      const baseDrain = (0.72 + Math.abs(tempC + 6) * 0.036) * (gustActive > 0 ? 1.45 : 1) * (1 + coldHouses * 0.14);
      hub.heat = Math.max(0, hub.heat - baseDrain * dt);

      hub.stokeCd = Math.max(0, hub.stokeCd - dt);
      if (hub.heat < 82 && hub.stokeCd <= 0) {
        const fuel = pickMostAbundantFuel(hub.stock);
        if (fuel) {
          hub.stock[fuel] = Math.max(0, Number(((hub.stock[fuel] || 0) - 1).toFixed(2)));
          hub.heat = Math.min(100, hub.heat + RES_INFO[fuel].heat);
          hub.stokeCd = fuel === 'coal' ? 1.5 : 1.1;
          if (hub.frozen && hub.heat >= 22) hub.frozen = false;
          if (isNearCam(hub.cx, hub.cy - 70)) launchFly(fuel, hub.cx + 115, hub.cy - 55, hub.cx, hub.cy - 72, false);
        }
      }

      if (hub.heat <= 0) {
        if (hub.isMain) {
          triggerGameOver();
          return;
        } else if (!hub.frozen) {
          hub.frozen = true;
          showToast(`¡Alerta! ${hub.name} se ha congelado`);
        }
      }
    }

    // 5. Ciclo diario 8h Trabajo (4 entregas/2h) / 8h Consumo / 8h Sueño + Reparto + Obras + Horas Extra
    for (let i = 0; i < people.length; i++) {
      const p = people[i];
      const hub = hubs[p.hubId];
      if (!hub) continue;
      const localH = (dayTime + p.shift * 8) % 24;
      const cycleDay = day + (dayTime + p.shift * 8 >= 24 ? 1 : 0);
      const activeSites = !hub.frozen ? findActiveBuildSites(hub, true) : [];
      const topSite = activeSites.length ? activeSites[0] : null;
      const haulTask = !hub.frozen ? pickHaulTask(hub) : null;
      const sub = (localH % 2) / 2; // 0..1 dentro de cada bloque de 2h
      p.carrying = null;

      if (localH < 8) {
        if (p.lastWorkDay !== cycleDay) {
          p.lastWorkDay = cycleDay;
          p.workQuarter = 0;
        }

        if (p.hqId && HQ_MAP[p.hqId]) {
          p.phaseState = 'work';
          while (p.workQuarter < WORK_TICKS.length && localH >= WORK_TICKS[p.workQuarter]) {
            p.workQuarter++;
            runWorkerQuarter(p, hub);
          }
          const def = HQ_MAP[p.hqId];
          const hqObj = hub.hqs[p.hqId];
          if (hqObj && shouldHqSelfDeliver(hub, hqObj, hubFreeCounts[p.hubId])) {
            // El trabajador lleva personalmente su muelle al Almacén Central si nadie lo recoge
            const topRes = Object.keys(hqObj.outBuf || {}).reduce((a, b) => ((hqObj.outBuf[b] || 0) > (hqObj.outBuf[a] || 0) ? b : a), def.gatherRes || 'wood');
            if (sub < 0.35) {
              p.tx = hub.cx + def.dx + ((p.id % 3) - 1) * 10;
              p.ty = hub.cy + def.dy + 14;
            } else {
              p.tx = hub.cx + 115 + ((p.id % 3) - 1) * 10;
              p.ty = hub.cy - 45;
              p.carrying = topRes === 'food' ? (def.gatherRes || 'fish') : topRes;
            }
          } else if (p.hqId === 'scout_hq') {
            const a = (p.id * 1.7 + elapsed * 0.25) % TWO_PI;
            p.tx = hub.cx + Math.cos(a) * 320;
            p.ty = hub.cy + Math.sin(a) * 320;
            if (sub > 0.65) p.carrying = 'meat';
          } else if (def.gatherBiomes) {
            // Ida al bioma adyacente y vuelta al muelle de su sede (los desempleados lo reparten al Almacén)
            if (sub < 0.56) {
              const gt = getGatherTarget(hub, p.hqId, p.id);
              p.tx = gt.x;
              p.ty = gt.y;
            } else {
              p.tx = hub.cx + def.dx + ((p.id % 3) - 1) * 10;
              p.ty = hub.cy + def.dy + 14;
              p.carrying = def.gatherRes || 'wood';
            }
          } else {
            const wobble = Math.sin(elapsed * 1.4 + p.id) * 16;
            p.tx = hub.cx + def.dx + wobble;
            p.ty = hub.cy + def.dy + 16;
          }
        } else if (haulTask || topSite) {
          // Todos los desempleados realizan reparto de materias primas y construcción (5🪙/8h = 1.25🪙 cada 2h)
          const preferHaul = Boolean(haulTask && (haulTask.urgent || !topSite));
          if (preferHaul) {
            p.phaseState = 'haul';
            if (sub < 0.48) {
              p.tx = haulTask.fromX + ((p.id % 3) - 1) * 10;
              p.ty = haulTask.fromY + 12;
            } else {
              p.tx = haulTask.toX + ((p.id % 3) - 1) * 10;
              p.ty = haulTask.toY + 10;
              p.carrying = haulTask.res || 'wood';
            }
          } else if (topSite) {
            p.phaseState = 'build';
            p.tx = topSite.x + ((p.id % 3) - 1) * 14;
            p.ty = topSite.y + 14;
          }
          while (p.workQuarter < WORK_TICKS.length && localH >= WORK_TICKS[p.workQuarter]) {
            p.workQuarter++;
            const curHaul = pickHaulTask(hub);
            const curSites = findActiveBuildSites(hub, true);
            const curSite = curSites[0] || null;
            const doHaulNow = Boolean(curHaul && (curHaul.urgent || !curSite));
            if (doHaulNow) {
              const tickWage = Number((BUILDER_DAY_WAGE * 0.25).toFixed(2));
              const canPay = coins >= tickWage;
              const moved = executeHaulTask(hub, curHaul, canPay ? HAUL_CAP_PER_TICK : HAUL_CAP_PER_TICK * 0.5, p.x, p.y);
              if (moved) {
                const pay = Math.min(tickWage, Math.max(0, coins));
                coins -= pay;
                p.pocket += pay;
                stats.curDayWages += pay;
                p.deliveries += 0.75;
                if (!canPay) p.moral = Math.max(15, p.moral - 1);
              }
            } else if (curSite) {
              const remTotal = Math.max(0, (curSite.obj.workReq || 0) - (curSite.obj.workDone || 0));
              const dayRem = getSiteDayRemaining(curSite.obj);
              const actualH = Math.min(2, remTotal, dayRem);
              if (actualH <= 0.01) break;
              const tickWage = Number((BUILDER_DAY_WAGE * (actualH / 8)).toFixed(2));
              if (coins >= tickWage) {
                coins -= tickWage;
                p.pocket += tickWage;
                stats.curDayWages += tickWage;
                p.deliveries += 0.75 * (actualH / 2);
                curSite.obj.noFunds = false;
                advanceBuildSite(hub, curSite, actualH, p.x, p.y, `+${formatDaysCompact(actualH)}h 🔨`, true);
              } else {
                curSite.obj.noFunds = true;
              }
            } else {
              break;
            }
          }
        } else {
          // Sin reparto ni obra pendiente: si hay Escuela con maestro, camina a clase
          const schTargetXp = getHubSchoolTargetXp(hub);
          const schDef = HQ_MAP.school_hq;
          if (schTargetXp > 0 && schDef && p.deliveries < schTargetXp * DELIVERIES_PER_XP) {
            p.phaseState = 'study';
            const a = p.id * 1.9;
            p.tx = hub.cx + schDef.dx + Math.cos(a) * 18;
            p.ty = hub.cy + schDef.dy + 14 + Math.sin(a) * 8;
          } else {
            p.phaseState = 'idle';
            const a = p.id * 2.1;
            p.tx = hub.cx - 80 + Math.cos(a) * 36;
            p.ty = hub.cy - 20 + Math.sin(a) * 26;
          }
        }
      } else if (localH < 16) {
        if (p.lastShopDay !== cycleDay && localH >= 10.5) {
          p.lastShopDay = cycleDay;
          runPersonConsumption(p, hub);
        }
        // Entrega del combustible comprado por el inquilino al llegar a su vivienda (o antes de las 13.2h)
        if (p.homeFuelCarry) {
          const fc = p.homeFuelCarry;
          const th = hub.houses[fc.houseIdx];
          if (!th || th.level <= 0) {
            p.homeFuelCarry = null;
          } else {
            const hx = hub.cx + th.dx;
            const hy = hub.cy + th.dy;
            const arrived = Math.hypot(hx - p.x, hy - p.y) <= 22 || localH >= 13.2;
            if (arrived) {
              const sp = HOUSE_LEVELS[th.level];
              const maxF = sp ? sp.cap * 3 : 12;
              th.fuel = Math.min(maxF, Number(((th.fuel || 0) + fc.amt).toFixed(2)));
              th.cold = false;
              if (isNearCam(hx, hy, 240)) {
                launchFly(fc.kind, p.x, p.y - 6, hx, hy - 8, false);
              }
              p.homeFuelCarry = null;
            }
          }
        }
        // Horas extra (4h): si NO hay desempleados y allowOvertime está activo (cubre reparto urgente y obra)
        const otTarget = (haulTask && haulTask.urgent) ? haulTask : (topSite || haulTask);
        const doOt = Boolean(p.hqId && otTarget && hub.allowOvertime !== false && hubFreeCounts[p.hubId] === 0 && localH >= 14.0);
        if (doOt) {
          p.phaseState = 'overtime';
          if (otTarget === topSite) {
            p.tx = topSite.x + ((p.id % 3) - 1) * 14;
            p.ty = topSite.y + 14;
          } else {
            p.tx = sub < 0.5 ? otTarget.fromX : otTarget.toX;
            p.ty = (sub < 0.5 ? otTarget.fromY : otTarget.toY) + 10;
            if (sub >= 0.5) p.carrying = otTarget.res || 'wood';
          }
          if (p.lastOtDay !== cycleDay && localH >= 15.0) {
            const hq = hub.hqs[p.hqId];
            const xp = workerXp(p, hq ? hq.level : 1);
            const fullOtWage = Math.max(2, workerWage(xp) * 0.5 * OVERTIME_MULT);
            if (otTarget === topSite) {
              const remTotal = Math.max(0, (topSite.obj.workReq || 0) - (topSite.obj.workDone || 0));
              const dayRem = getSiteDayRemaining(topSite.obj);
              const actualH = Math.min(4, remTotal, dayRem);
              if (actualH > 0.01) {
                const otWage = Number((fullOtWage * (actualH / 4)).toFixed(2));
                if (coins >= otWage) {
                  p.lastOtDay = cycleDay;
                  coins -= otWage;
                  p.pocket += otWage;
                  stats.curDayWages += otWage;
                  p.moral = Math.max(15, p.moral - OVERTIME_MORAL_COST * (actualH / 4));
                  p.deliveries += 1.5 * (actualH / 4);
                  topSite.obj.noFunds = false;
                  advanceBuildSite(hub, topSite, actualH, p.x, p.y, `+${formatDaysCompact(actualH)}h extra`, true);
                } else {
                  topSite.obj.noFunds = true;
                }
              }
            } else {
              const otWage = Number(fullOtWage.toFixed(2));
              if (coins >= otWage && executeHaulTask(hub, otTarget, HAUL_CAP_PER_TICK * 2, p.x, p.y)) {
                p.lastOtDay = cycleDay;
                coins -= otWage;
                p.pocket += otWage;
                stats.curDayWages += otWage;
                p.moral = Math.max(15, p.moral - OVERTIME_MORAL_COST);
                p.deliveries += 1.5;
              }
            }
          }
        } else if (p.homeFuelCarry && hub.houses[p.homeFuelCarry.houseIdx] && hub.houses[p.homeFuelCarry.houseIdx].level > 0) {
          // El inquilino vuelve a su vivienda cargando el combustible recién comprado
          const th = hub.houses[p.homeFuelCarry.houseIdx];
          p.phaseState = 'shop';
          p.tx = hub.cx + th.dx;
          p.ty = hub.cy + th.dy;
          p.carrying = p.homeFuelCarry.kind;
        } else {
          p.phaseState = 'shop';
          const a = p.id * 1.3;
          p.tx = hub.cx + 115 + Math.cos(a) * 30;
          p.ty = hub.cy - 22 + Math.sin(a) * 22;
        }
      } else {
        if (p.homeFuelCarry) {
          const th = hub.houses[p.homeFuelCarry.houseIdx];
          if (th && th.level > 0) {
            const sp = HOUSE_LEVELS[th.level];
            th.fuel = Math.min(sp ? sp.cap * 3 : 12, Number(((th.fuel || 0) + p.homeFuelCarry.amt).toFixed(2)));
            th.cold = false;
          }
          p.homeFuelCarry = null;
        }
        const keepOtVis = Boolean(p.hqId && (topSite || (haulTask && haulTask.urgent)) && hub.allowOvertime !== false && hubFreeCounts[p.hubId] === 0 && localH < 17.5);
        if (keepOtVis) {
          p.phaseState = 'overtime';
          const visT = topSite || haulTask;
          p.tx = (visT.x !== undefined ? visT.x : visT.toX) + ((p.id % 3) - 1) * 14;
          p.ty = (visT.y !== undefined ? visT.y : visT.toY) + 14;
        } else {
          p.phaseState = 'sleep';
          if (p.houseIdx >= 0 && hub.houses[p.houseIdx].level > 0) {
            const h = hub.houses[p.houseIdx];
            p.tx = hub.cx + h.dx;
            p.ty = hub.cy + h.dy;
          } else {
            p.tx = hub.cx - 125;
            p.ty = hub.cy - 55;
          }
        }
      }

      // Solo interpolamos posición fina si el núcleo está cerca de cámara (ahorro de CPU en móvil)
      if (isNearCam(hub.cx, hub.cy, 520)) {
        const dx = p.tx - p.x;
        const dy = p.ty - p.y;
        const d = Math.hypot(dx, dy);
        if (d > 2) {
          const isGather = p.hqId && HQ_MAP[p.hqId] && HQ_MAP[p.hqId].gatherBiomes && p.phaseState === 'work';
          const baseSp = p.hqId === 'scout_hq' ? 125 : isGather ? 132 : 96;
          const step = Math.min(d, baseSp * dt);
          p.x += (dx / d) * step;
          p.y += (dy / d) * step;
          p.bob += dt * 7.8;
        }
      } else {
        p.x = p.tx;
        p.y = p.ty;
      }
    }

    // 6. Grupos de expansión en camino
    for (let i = expansionParties.length - 1; i >= 0; i--) {
      const ep = expansionParties[i];
      const dx = ep.tx - ep.x;
      const dy = ep.ty - ep.y;
      const d = Math.hypot(dx, dy);
      if (d <= ep.speed * dt + 8) {
        // ¡LLEGARON! Fundar nuevo núcleo
        const newHub = createHub(ep.gx, ep.gy, false, {
          wood: 14, coal: 8, food: 10, pelt: 2, iron: 0, clothes: 2, tools: 1, steel: 0, leisure: 2, imports: 0
        });
        for (let c = 0; c < ep.colonists.length; c++) {
          const cd = ep.colonists[c];
          const per = createPerson(newHub.id, cd.pocket, cd.deliveries);
          per.clothesDays = cd.clothesDays;
        }
        expansionParties.splice(i, 1);
        spawnParticles(newHub.cx, newHub.cy, '#10B981', 18, 120, 4.5);
        apiRef && apiRef.audio.play('victory');
        showToast(`¡Nuevo núcleo fundado: ${newHub.name}!`);
        checkMilestones();
        persistSave();
      } else {
        ep.x += (dx / d) * ep.speed * dt;
        ep.y += (dy / d) * ep.speed * dt;
      }
    }

    // 7. Comercio automático entre núcleos: almacenes que se tocan (instantáneo) o Comercio Exterior (caravana más lenta)
    syncTouchingWarehouses();
    syncAutoCaravans();
    for (let i = 0; i < tradeRoutes.length; i++) {
      const r = tradeRoutes[i];
      const fromH = hubs[r.dir > 0 ? r.aId : r.bId];
      const toH = hubs[r.dir > 0 ? r.bId : r.aId];
      if (!fromH || !toH) continue;
      const lvlSum = Math.max(1, (fromH.hqs.export_hq ? fromH.hqs.export_hq.level : 0) + (toH.hqs.export_hq ? toH.hqs.export_hq.level : 0));
      const tx = toH.cx + 115;
      const ty = toH.cy - 55;
      const dx = tx - r.x;
      const dy = ty - r.y;
      const d = Math.hypot(dx, dy);
      const cSpeed = 58 + lvlSum * 12; // Más lento que el enlace instantáneo de almacenes en contacto
      if (d <= cSpeed * dt + 8) {
        if (r.amount > 0 && r.carrying) {
          toH.stock[r.carrying] = Number(((toH.stock[r.carrying] || 0) + r.amount).toFixed(2));
          const distBonus = Math.min(0.55, 0.25 + Math.hypot(toH.gx - fromH.gx, toH.gy - fromH.gy) * 0.1);
          const baseVal = RES_INFO[r.carrying].expVal || 2.5;
          const profit = Math.max(3, Math.round(r.amount * baseVal * distBonus));
          coins += profit;
          r.lastProfit = profit;
          stats.curDayTrade += profit;
          if (isNearCam(tx, ty)) spawnFloat(tx, ty - 28, `+${profit}🪙 envío`, '#059669', 11.5);
        }
        r.dir *= -1;
        const src = toH;
        const dst = fromH;
        let pickK = null;
        let pickScore = 0;
        const tradeKeys = ['food', 'coal', 'wood', 'iron', 'pelt', 'clothes', 'tools', 'steel'];
        for (let k = 0; k < tradeKeys.length; k++) {
          const key = tradeKeys[k];
          const diff = (src.stock[key] || 0) - (dst.stock[key] || 0);
          if (diff >= 4 && (src.stock[key] || 0) >= 6 && diff > pickScore) {
            pickScore = diff;
            pickK = key;
          }
        }
        if (pickK) {
          const cap = 6 + lvlSum * 3;
          const qty = Math.min(cap, Math.max(1, Math.floor((src.stock[pickK] - dst.stock[pickK]) * 0.45)));
          src.stock[pickK] = Number((src.stock[pickK] - qty).toFixed(2));
          r.carrying = pickK;
          r.amount = qty;
        } else {
          r.carrying = null;
          r.amount = 0;
        }
      } else {
        r.x += (dx / d) * cSpeed * dt;
        r.y += (dy / d) * cSpeed * dt;
      }
    }

    // 8. Objetos voladores, partículas y textos flotantes
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i];
      f.t += dt / f.dur;
      if (f.t >= 1) {
        if (f.onDone) f.onDone();
        flying.splice(i, 1);
      }
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      if (pt.life >= pt.maxLife) particles.splice(i, 1);
    }
    for (let i = floats.length - 1; i >= 0; i--) {
      const fl = floats[i];
      fl.life += dt;
      fl.y -= 26 * dt;
      if (fl.life >= fl.maxLife) floats.splice(i, 1);
    }

    // HUD y guardado automático
    hudTimer -= dt;
    if (hudTimer <= 0) {
      hudTimer = 0.22;
      syncHUD();
    }
    autosaveTimer -= dt;
    if (autosaveTimer <= 0) {
      autosaveTimer = 10;
      persistSave();
    }
  }

  function triggerGameOver() {
    phase = 'GAME_OVER';
    const tp = getTotalPop();
    if (tp > best.bestPop) best.bestPop = tp;
    if (day > best.bestDay) best.bestDay = day;
    if (hubs.length > best.bestHubs) best.bestHubs = hubs.length;
    if (Math.floor(coins) > best.bestCoins) best.bestCoins = Math.floor(coins);
    saveBest(best);
    Storage.remove(SAVE_KEY);
    apiRef && apiRef.audio.play('death');
    if (ui.endDesc) {
      ui.endDesc.textContent = `El Horno Central se apagó el día ${day}. Alcanzaste ${tp} habitantes en ${hubs.length} núcleo${hubs.length > 1 ? 's' : ''}.`;
    }
    if (ui.endDay) ui.endDay.textContent = `Día ${day}`;
    if (ui.endPop) ui.endPop.textContent = String(tp);
    if (ui.endHubs) ui.endHubs.textContent = String(hubs.length);
    if (ui.endBest) ui.endBest.textContent = `Día ${best.bestDay} · ${best.bestPop} hab.`;
    setPhase('GAME_OVER');
  }

  /* -------------------- Acciones manuales desde panel -------------------- */
  function manualExportSurplus(hubId) {
    const hub = hubs[hubId];
    if (!hub) return 0;
    let earned = 0;
    let soldCount = 0;
    const needs = getHubDailyNeeds(hub);
    for (let i = 0; i < EXPORT_ORDER.length; i++) {
      const k = EXPORT_ORDER[i];
      const avail = getExportSurplus(hub, k, needs);
      if (avail > 0) {
        const qty = Math.min(avail, 24);
        hub.stock[k] -= qty;
        earned += qty * RES_INFO[k].expVal;
        soldCount += qty;
      }
    }
    earned = soldCount > 0 ? Math.max(1, Math.round(earned)) : 0;
    if (soldCount <= 0) {
      // Permitir vender también carga de la mochila si el jugador está cerca del núcleo
      if (player.stack.length > 0 && Math.hypot(player.x - hub.cx, player.y - hub.cy) < 420) {
        let bagVal = 0;
        while (player.stack.length > 0) {
          const k = player.stack.pop();
          bagVal += Math.max(1, RES_INFO[k].expVal || 2);
          soldCount++;
        }
        earned = Math.max(1, Math.round(bagVal));
      }
    }
    if (soldCount > 0) {
      coins += earned;
      stats.curDayExports += earned;
      stats.exportsDone += 1;
      spawnFloat(hub.cx + 115, hub.cy - 92, `+${earned}🪙 exp.`, '#B45309', 13);
      apiRef && apiRef.audio.play('score');
      showToast(`Excedente exportado: +${earned}🪙 (${soldCount} uds.)`);
      checkMilestones();
      persistSave();
    } else {
      showToast(`Sin excedentes sobre reserva de 2 meses (${EXPORT_RESERVE_DAYS}d)`);
    }
    return earned;
  }

  function manualImportResource(hubId, kind, qty = 2) {
    const hub = hubs[hubId];
    if (!hub || !RES_INFO[kind] || !Object.prototype.hasOwnProperty.call(hub.stock, kind)) return 0;
    const count = Math.max(1, Math.floor(Number(qty) || 1));
    const unitPrice = getImportPrice(kind);
    const totalCost = unitPrice * count;
    const needs = getHubDailyNeeds(hub);

    // Comprobar capacidad total (excedentes exportables distintos de `kind` + monedas) sin mutar stock
    let availRawSurplus = 0;
    for (let i = 0; i < EXPORT_ORDER.length; i++) {
      const k = EXPORT_ORDER[i];
      if (k === kind) continue;
      const surp = getExportSurplus(hub, k, needs);
      if (surp > 0) availRawSurplus += surp * RES_INFO[k].expVal;
    }
    const maxBarterCoins = availRawSurplus > 0 ? Math.max(1, Math.round(availRawSurplus)) : 0;
    if (maxBarterCoins + Math.floor(coins) < totalCost) {
      showToast(`Necesitas ${totalCost}🪙 (tienes ${Math.floor(coins)}🪙 + ≈${maxBarterCoins}🪙 en excedentes)`);
      return 0;
    }

    const barter = consumeSurplusForBarter(hub, totalCost, needs, kind);
    const barterUsed = Math.min(barter.value, totalCost);
    const barterChange = Math.max(0, barter.value - totalCost);
    const coinsPaid = Math.max(0, totalCost - barter.value);

    // Liquidación exacta: coins += barterChange - coinsPaid === barter.value - totalCost
    coins += barterChange - coinsPaid;
    hub.stock[kind] = (hub.stock[kind] || 0) + count;
    if (barter.value > 0) {
      stats.exportsDone += 1;
      stats.curDayExports += barter.value;
    }
    stats.importsDone += count;
    stats.curDayImports += totalCost;

    const info = RES_INFO[kind];
    const detail = barter.value > 0
      ? (coinsPaid > 0
        ? `trueque ${barterUsed}🪙 + ${coinsPaid}🪙`
        : (barterChange > 0 ? `trueque (${barter.units} uds., +${barterChange}🪙 vuelta)` : `trueque (${barter.units} uds.)`))
      : `${coinsPaid}🪙`;
    spawnFloat(hub.cx + 78, hub.cy + 215, `+${count} ${info.short}`, '#CA8A04', 12.5);
    apiRef && apiRef.audio.play('score');
    showToast(`Importado +${count} ${info.label} · ${detail}`);
    checkMilestones();
    persistSave();
    return count;
  }

  function manualStokeFromWarehouse(hubId) {
    const hub = hubs[hubId];
    if (!hub) return false;
    if (hub.heat >= 98) {
      showToast('El horno ya está al máximo');
      return false;
    }
    const fuel = pickMostAbundantFuel(hub.stock);
    if (fuel) {
      hub.stock[fuel] = Math.max(0, Number(((hub.stock[fuel] || 0) - 1).toFixed(2)));
      hub.heat = Math.min(100, hub.heat + RES_INFO[fuel].heat);
      if (hub.frozen && hub.heat >= 22) hub.frozen = false;
      apiRef && apiRef.audio.play('drop');
      showToast(`Horno alimentado con ${RES_INFO[fuel].label.toLowerCase()} (${Math.round(hub.heat)}%)`);
      persistSave();
      return true;
    }
    showToast('Sin carbón ni madera en almacén');
    return false;
  }

  function loadBackpackFromWarehouse(hubId, kind, maxTake = 4) {
    const hub = hubs[hubId];
    if (!hub || !RES_INFO[kind] || !RES_INFO[kind].carry) return 0;
    const cap = getBagCap();
    const space = cap - player.stack.length;
    if (space <= 0) {
      showToast('Mochila llena');
      return 0;
    }
    const avail = Math.floor(hub.stock[kind] || 0);
    const qty = Math.min(space, avail, maxTake);
    if (qty <= 0) {
      showToast(`Sin ${RES_INFO[kind].label.toLowerCase()} en almacén`);
      return 0;
    }
    hub.stock[kind] -= qty;
    for (let i = 0; i < qty; i++) player.stack.push(kind);
    apiRef && apiRef.audio.play('pickup');
    showToast(`Cargado +${qty} ${RES_INFO[kind].short} a la mochila`);
    return qty;
  }

  function buyPlayerUpgrade(type) {
    const hub = hubs[panelHubId] || hubs[0];
    const cur = type === 'bag' ? bagLvl : type === 'boots' ? bootsLvl : type === 'cart' ? cartLvl : rangeLvl;
    const list = PLAYER_UPGS[type];
    if (!list || cur + 1 >= list.length) return false;
    const spec = list[cur + 1];
    if (!canAffordCost(spec.cost, null, hub)) {
      showToast('Faltan materiales en este núcleo');
      return false;
    }
    payFullCost(spec.cost, null, hub, hub.cx + 115, hub.cy - 55);
    if (type === 'bag') bagLvl++;
    else if (type === 'boots') bootsLvl++;
    else if (type === 'cart') cartLvl++;
    else if (type === 'range') rangeLvl++;
    apiRef && apiRef.audio.play('upgrade');
    showToast(`Mejora adquirida: ${spec.label}`);
    persistSave();
    return true;
  }

  function fastTravelToHub(hubId) {
    const h = hubs[hubId];
    if (!h) return;
    player.x = h.cx;
    player.y = h.cy + 34;
    player.sledX = player.x - 24;
    player.sledY = player.y;
    camX = player.x;
    camY = player.y;
    panelHubId = h.id;
    showToast(`Viaje a ${h.name}`);
  }

  /* -------------------- Renderizado Canvas 2D -------------------- */
  function drawCostProgressArc(cx, cy, r, cost, paid, color) {
    let total = 0;
    let done = 0;
    for (const k in cost) {
      const need = Number(cost[k]) || 0;
      if (need <= 0) continue;
      const w = k === 'coins' ? 1 : 3;
      total += need * w;
      done += Math.min(need, Number(paid && paid[k]) || 0) * w;
    }
    const pct = total > 0 ? Math.max(0, Math.min(1, done / total)) : 0;
    if (pct > 0.01) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI * 0.5, -Math.PI * 0.5 + TWO_PI * pct);
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    return pct;
  }

  function formatCompactCost(cost, paid) {
    const parts = [];
    for (const k in cost) {
      const rem = Math.max(0, Math.ceil((cost[k] || 0) - ((paid && paid[k]) || 0)));
      if (rem <= 0) continue;
      if (k === 'coins') parts.push(`${rem}🪙`);
      else parts.push(`${rem}${RES_INFO[k] ? RES_INFO[k].short.slice(0, 3) : k}`);
    }
    return parts.slice(0, 3).join(' ');
  }

  function drawNode(n) {
    const x = n.x;
    const y = n.y;
    if (!isNearCam(x, y, 60)) return;
    if (!n.ready) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
      ctx.beginPath();
      ctx.ellipse(x, y + 6, 12, 6, 0, 0, TWO_PI);
      ctx.fill();
      const ratio = Math.max(0, Math.min(1, 1 - n.cd / Math.max(0.1, n.respawn)));
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, 8, -Math.PI * 0.5, -Math.PI * 0.5 + TWO_PI * ratio);
      ctx.stroke();
      return;
    }
    ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
    ctx.beginPath();
    ctx.ellipse(x, y + 10, 15, 7, 0, 0, TWO_PI);
    ctx.fill();
    if (n.kind === 'wood') {
      ctx.fillStyle = '#6B3410';
      ctx.fillRect(x - 3.5, y - 2, 7, 12);
      ctx.fillStyle = '#1E5B45';
      ctx.beginPath();
      ctx.moveTo(x, y - 24);
      ctx.lineTo(x - 14, y + 1);
      ctx.lineTo(x + 14, y + 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2B7A5E';
      ctx.beginPath();
      ctx.moveTo(x, y - 30);
      ctx.lineTo(x - 10, y - 10);
      ctx.lineTo(x + 10, y - 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.moveTo(x, y - 30);
      ctx.lineTo(x - 4.5, y - 21);
      ctx.lineTo(x + 4.5, y - 21);
      ctx.closePath();
      ctx.fill();
    } else if (n.kind === 'fish') {
      ctx.fillStyle = '#0369A1';
      ctx.beginPath();
      ctx.ellipse(x, y + 2, 14, 9, 0, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#BAE6FD';
      ctx.lineWidth = 2;
      ctx.stroke();
      drawResourceToken(ctx, 'fish', x, y - 2, 0.9);
    } else if (n.kind === 'coal' || n.kind === 'iron') {
      ctx.fillStyle = n.kind === 'coal' ? '#1E293B' : '#475569';
      ctx.beginPath();
      ctx.moveTo(x - 14, y + 7);
      ctx.lineTo(x - 9, y - 9);
      ctx.lineTo(x + 4, y - 13);
      ctx.lineTo(x + 14, y - 2);
      ctx.lineTo(x + 11, y + 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = n.kind === 'coal' ? '#475569' : '#CBD5E1';
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 6);
      ctx.lineTo(x + 4, y - 10);
      ctx.lineTo(x + 8, y - 1);
      ctx.closePath();
      ctx.fill();
    } else {
      // meat / pelt camp marker
      ctx.fillStyle = '#92400E';
      ctx.beginPath();
      ctx.arc(x, y + 1, 11, 0, TWO_PI);
      ctx.fill();
      drawResourceToken(ctx, n.kind, x, y - 3, 0.95);
    }
  }

  function drawSiteWorkBar(sx, sy, obj) {
    if (!obj || !obj.building) return;
    const req = Math.max(1, obj.workReq || 1);
    const done = Math.max(0, Math.min(req, obj.workDone || 0));
    const rem = Math.max(0, req - done);
    const pct = done / req;
    const dailyCap = getSiteDailyCap(obj);
    const quotaFull = rem > 0.01 && getSiteDayRemaining(obj) <= 0.01;
    const nf = Boolean(obj.noFunds) && !quotaFull;
    const remDays = Math.max(1, Math.ceil(rem / dailyCap));
    const w = 54;
    drawRRect(ctx, sx - w * 0.5, sy, w, 6, 3);
    ctx.fillStyle = '#CBD5E1';
    ctx.fill();
    if (pct > 0.01) {
      drawRRect(ctx, sx - w * 0.5, sy, Math.max(4, w * pct), 6, 3);
      ctx.fillStyle = nf ? '#DC2626' : (quotaFull ? '#0D9488' : '#2563EB');
      ctx.fill();
    }
    ctx.fillStyle = nf ? '#B91C1C' : (quotaFull ? '#0F766E' : '#1D4ED8');
    ctx.font = '800 7.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    const lbl = nf
      ? '⚠ Sin 🪙'
      : (quotaFull ? `✓ ${Math.floor(done)}/${req}h (mañana)` : `🔨 ${Math.floor(done)}/${req}h (~${remDays}d)`);
    ctx.fillText(lbl, sx, sy + 14);
  }

  function drawSector(sec) {
    const half = SECTOR_SIZE * 0.5;
    const sx = sec.cx - half;
    const sy = sec.cy - half;
    if (!isNearCam(sec.cx, sec.cy, half + 120)) return;
    const b = BIOME_DEFS[sec.biome] || BIOME_DEFS.valley;

    if (sec.explored) {
      ctx.fillStyle = b.bg;
      ctx.fillRect(sx, sy, SECTOR_SIZE, SECTOR_SIZE);
      // Sutil textura de relieve/nieve sin ruido costoso
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.055)';
      ctx.lineWidth = 1;
      ctx.strokeRect(sx + 0.5, sy + 0.5, SECTOR_SIZE - 1, SECTOR_SIZE - 1);

      // Mancha decorativa del bioma
      if (sec.biome === 'lake' || sec.biome === 'fjord') {
        ctx.fillStyle = 'rgba(125, 211, 252, 0.36)';
        ctx.beginPath();
        ctx.ellipse(sec.cx, sec.cy, 210, 145, 0.2, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (sec.biome === 'coal' || sec.biome === 'iron') {
        ctx.fillStyle = 'rgba(100, 116, 139, 0.14)';
        ctx.beginPath();
        ctx.ellipse(sec.cx, sec.cy, 200, 150, -0.3, 0, TWO_PI);
        ctx.fill();
      }

      // Etiqueta discreta del sector si no tiene núcleo
      if (sec.hubId < 0) {
        const fl = sec.field ? sec.field.level : 0;
        const stars = fl > 0 ? ` · ${'★'.repeat(fl)} +${Math.round(FIELD_UPGS[fl].bonus * 100)}%` : '';
        ctx.fillStyle = fl > 0 ? '#065F46' : 'rgba(30, 41, 59, 0.42)';
        ctx.font = '700 12px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(b.name.toUpperCase() + (sec.ring > 0 ? ` · ANILLO ${sec.ring}` : '') + stars, sec.cx, sy + 26);
      }

      // Nodos de recursos
      for (let i = 0; i < sec.nodes.length; i++) {
        drawNode(sec.nodes[i]);
      }

      // Puesto de campo de explotación (si está mejorado o en obra)
      if (sec.biome !== 'valley' && sec.hubId < 0 && sec.field && (sec.field.level > 0 || sec.field.building)) {
        const pos = getFieldPostPos(sec);
        const f = sec.field;
        ctx.fillStyle = f.building ? 'rgba(239, 246, 255, 0.92)' : 'rgba(236, 253, 245, 0.9)';
        drawRRect(ctx, pos.x - 36, pos.y - 16, 72, 28, 7);
        ctx.fill();
        ctx.strokeStyle = f.building ? '#2563EB' : '#059669';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = f.building ? '#1D4ED8' : '#065F46';
        ctx.font = '800 8.5px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          f.building ? `🔨 CAMPO Nv.${f.level + 1}` : `${'★'.repeat(f.level)} +${Math.round(FIELD_UPGS[f.level].bonus * 100)}% ${b.hqLabel}`,
          pos.x,
          pos.y + 1
        );
        if (f.building) drawSiteWorkBar(pos.x, pos.y + 16, f);
      }

      // Solar descubierta apta para fundar un nuevo núcleo
      if (sec.hasSite && sec.hubId < 0) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.5);
        const r = pickingSite ? 44 + pulse * 8 : 34;
        ctx.fillStyle = pickingSite ? 'rgba(16, 185, 129, 0.28)' : 'rgba(16, 185, 129, 0.14)';
        ctx.beginPath();
        ctx.arc(sec.cx, sec.cy, r, 0, TWO_PI);
        ctx.fill();
        ctx.save();
        ctx.setLineDash([7, 5]);
        ctx.strokeStyle = '#059669';
        ctx.lineWidth = pickingSite ? 3.5 : 2.2;
        ctx.beginPath();
        ctx.arc(sec.cx, sec.cy, 34, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#065F46';
        ctx.font = '800 11px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pickingSite ? 'TOCA PARA FUNDAR' : 'SOLAR DE NÚCLEO', sec.cx, sec.cy - 4);
        ctx.font = '600 10px system-ui, -apple-system, sans-serif';
        ctx.fillText('Envía grupo de expansión', sec.cx, sec.cy + 11);
      }
    } else {
      // Sector en niebla
      ctx.fillStyle = '#C2D0DF';
      ctx.fillRect(sx, sy, SECTOR_SIZE, SECTOR_SIZE);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.45)';
      ctx.beginPath();
      ctx.arc(sec.cx - 90, sec.cy - 60, 140, 0, TWO_PI);
      ctx.arc(sec.cx + 100, sec.cy + 70, 155, 0, TWO_PI);
      ctx.fill();
      ctx.save();
      ctx.setLineDash([10, 8]);
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(sx + 2, sy + 2, SECTOR_SIZE - 4, SECTOR_SIZE - 4);
      ctx.restore();

      // Baliza de exploración en el borde mirando al origen
      const dirX = sec.cx === 0 ? 0 : (sec.cx > 0 ? -1 : 1);
      const dirY = sec.cy === 0 ? 0 : (sec.cy > 0 ? -1 : 1);
      const bx = sec.cx + dirX * (SECTOR_SIZE * 0.34);
      const by = sec.cy + dirY * (SECTOR_SIZE * 0.34);
      if (isNearCam(bx, by, 100)) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.beginPath();
        ctx.arc(bx, by, 34, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = sec.exploreProg > 0 ? '#38BDF8' : '#F59E0B';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        drawCostProgressArc(bx, by, 38, sec.fogCost, sec.fogPaid, '#10B981');
        if (sec.exploreProg > 0) {
          ctx.beginPath();
          ctx.arc(bx, by, 43, -Math.PI * 0.5, -Math.PI * 0.5 + TWO_PI * (sec.exploreProg / 100));
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 3;
          ctx.stroke();
        }

        ctx.fillStyle = '#F8FAFC';
        ctx.font = '800 10px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('EXPLORAR', bx, by - 7);
        ctx.fillStyle = '#FDE68A';
        ctx.font = '700 10px system-ui, -apple-system, sans-serif';
        ctx.fillText(formatCompactCost(sec.fogCost, sec.fogPaid), bx, by + 6);
        ctx.fillStyle = sec.exploreProg > 0 ? '#7DD3FC' : '#FDBA74';
        ctx.font = '700 8.5px system-ui, -apple-system, sans-serif';
        ctx.fillText(
          sec.exploreProg > 0 ? `Expl. ${Math.floor(sec.exploreProg)}%` : 'Solo bolsa',
          bx,
          by + 19
        );
      }
    }
  }

  function drawHub(hub) {
    const cx = hub.cx;
    const cy = hub.cy;
    if (!isNearCam(cx, cy, 460)) return;

    const whX = cx + 115;
    const whY = cy - 55;
    const whR = getWarehouseRadius();

    // Halo de radio finito del Almacén Central
    ctx.save();
    ctx.setLineDash([8, 7]);
    ctx.strokeStyle = 'rgba(2, 132, 199, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(whX, whY, whR, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();

    // Plaza central nevada apisonada
    ctx.fillStyle = 'rgba(203, 213, 225, 0.55)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 8, 215, 148, 0, 0, TWO_PI);
    ctx.fill();

    // Caminos al Horno, Refugio y Almacén
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 125, cy - 55);
    ctx.lineTo(cx, cy - 70);
    ctx.lineTo(whX, whY);
    ctx.moveTo(cx, cy - 70);
    ctx.lineTo(cx, cy + 125);
    ctx.stroke();

    // 1. HORNO CENTRAL (cx, cy - 70)
    const fx = cx;
    const fy = cy - 70;
    const heatRatio = Math.max(0, Math.min(1, hub.heat / 100));
    if (!hub.frozen && heatRatio > 0.05) {
      const g = ctx.createRadialGradient(fx, fy, 10, fx, fy, 74 + heatRatio * 42);
      g.addColorStop(0, `rgba(251, 146, 60, ${0.26 + heatRatio * 0.22})`);
      g.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fx, fy, 74 + heatRatio * 42, 0, TWO_PI);
      ctx.fill();
    }
    // Zona de descarga
    ctx.strokeStyle = hub.frozen ? 'rgba(56, 189, 248, 0.6)' : 'rgba(234, 88, 12, 0.5)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(fx, fy, 46, 0, TWO_PI);
    ctx.stroke();

    // Base de piedra
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(fx, fy, 26, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(fx, fy, 18, 0, TWO_PI);
    ctx.fill();

    if (!hub.frozen && heatRatio > 0.04) {
      const flicker = Math.sin(elapsed * 14 + hub.id) * 2.5;
      const fr = Math.max(5, 8 + heatRatio * 10 + flicker * 0.5);
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.arc(fx, fy - 2, fr, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(fx, fy - 3, fr * 0.55, 0, TWO_PI);
      ctx.fill();
    } else {
      ctx.fillStyle = '#7DD3FC';
      ctx.beginPath();
      ctx.arc(fx, fy, 9, 0, TWO_PI);
      ctx.fill();
    }
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(hub.frozen ? 'CONGELADO' : `HORNO ${Math.round(hub.heat)}%`, fx, fy - 34);

    // Barra pequeña de calor del núcleo
    drawRRect(ctx, fx - 28, fy + 29, 56, 6, 3);
    ctx.fillStyle = '#CBD5E1';
    ctx.fill();
    const bw = Math.max(0, 56 * heatRatio);
    if (bw > 0) {
      drawRRect(ctx, fx - 28, fy + 29, bw, 6, 3);
      ctx.fillStyle = hub.heat < 25 ? '#DC2626' : hub.heat < 50 ? '#D97706' : '#F97316';
      ctx.fill();
    }

    // 2. REFUGIO COMUNITARIO (cx - 125, cy - 55) — GRATIS
    const rx = cx - 125;
    const ry = cy - 55;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
    drawRRect(ctx, rx - 34, ry - 18, 68, 42, 7);
    ctx.fill();
    ctx.fillStyle = '#78350F';
    drawRRect(ctx, rx - 34, ry - 22, 68, 38, 7);
    ctx.fill();
    ctx.fillStyle = '#B45309';
    drawRRect(ctx, rx - 30, ry - 18, 60, 15, 5);
    ctx.fill();
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(rx - 18, ry + 1, 9, 8);
    ctx.fillRect(rx + 9, ry + 1, 9, 8);
    ctx.fillStyle = '#451A03';
    ctx.fillRect(rx - 4, ry, 8, 16);
    const shUsed = countShelterTenants(hub.id);
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 9.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`REFUGIO ${shUsed}/${hub.shelterCap}`, rx, ry - 28);
    ctx.fillStyle = '#047857';
    ctx.font = '700 8.5px system-ui, -apple-system, sans-serif';
    ctx.fillText('GRATIS · 0🪙', rx, ry + 28);

    // 3. ALMACÉN CENTRAL (whX, whY)
    ctx.strokeStyle = 'rgba(2, 132, 199, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(whX, whY, 44, 0, TWO_PI);
    ctx.stroke();

    ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
    drawRRect(ctx, whX - 31, whY - 17, 62, 40, 7);
    ctx.fill();
    ctx.fillStyle = '#1E3A5F';
    drawRRect(ctx, whX - 31, whY - 21, 62, 38, 7);
    ctx.fill();
    ctx.fillStyle = '#0284C7';
    drawRRect(ctx, whX - 27, whY - 17, 54, 15, 5);
    ctx.fill();
    // Cajas apiladas simbólicas
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(whX - 19, whY + 2, 11, 10);
    ctx.fillStyle = '#10B981';
    ctx.fillRect(whX - 5, whY + 2, 11, 10);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(whX + 9, whY + 2, 10, 10);
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 9.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ALMACÉN CENTRAL', whX, whY - 27);
    ctx.fillStyle = '#0369A1';
    ctx.font = '700 8.5px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Radio ${whR}px`, whX, whY + 28);

    // Nombre del núcleo
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 13px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    const popNow = getHubPeople(hub.id).length;
    const popCap = getHubMaxPop(hub);
    ctx.fillText(`${hub.name} (${popNow}/${popCap})`, cx, cy + 46);

    // (drawSiteWorkBar hoisted above drawSector so campos y núcleo la comparten)

    // 4. 3 SOLARES DE VIVIENDA
    for (let i = 0; i < hub.houses.length; i++) {
      const h = hub.houses[i];
      const hx = cx + h.dx;
      const hy = cy + h.dy;
      if (h.level === 0) {
        const spec = HOUSE_LEVELS[1];
        ctx.fillStyle = h.building ? 'rgba(239, 246, 255, 0.9)' : 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.arc(hx, hy, 28, 0, TWO_PI);
        ctx.fill();
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = h.building ? (h.noFunds ? '#DC2626' : '#2563EB') : '#92400E';
        ctx.lineWidth = h.building ? 2.6 : 2;
        ctx.stroke();
        ctx.restore();
        if (!h.building) {
          drawCostProgressArc(hx, hy, 31, spec.cost, h.paid, '#D97706');
        } else {
          const pct = (h.workDone || 0) / Math.max(1, h.workReq || 1);
          ctx.beginPath();
          ctx.arc(hx, hy, 31, -Math.PI * 0.5, -Math.PI * 0.5 + TWO_PI * pct);
          ctx.strokeStyle = h.noFunds ? '#DC2626' : '#2563EB';
          ctx.lineWidth = 4;
          ctx.stroke();
        }
        ctx.fillStyle = h.building ? '#1D4ED8' : '#78350F';
        ctx.font = '800 9px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(h.building ? '🔨 EN OBRA' : '🏠 CABAÑA', hx, hy - 4);
        ctx.font = '700 8.5px system-ui, -apple-system, sans-serif';
        ctx.fillText(
          h.building ? `${Math.floor(h.workDone || 0)}/${h.workReq}h` : `${formatCompactCost(spec.cost, h.paid)} · ${formatDaysCompact(spec.workHours / 8)}d`,
          hx,
          hy + 8
        );
        drawSiteWorkBar(hx, hy + 32, h);
      } else {
        const spec = HOUSE_LEVELS[h.level];
        const ten = countHouseTenants(hub.id, i);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
        drawRRect(ctx, hx - 25, hy - 14, 50, 34, 6);
        ctx.fill();
        ctx.fillStyle = '#F8FAFC';
        drawRRect(ctx, hx - 25, hy - 18, 50, 32, 6);
        ctx.fill();
        ctx.fillStyle = spec.color;
        ctx.beginPath();
        ctx.moveTo(hx - 29, hy - 6);
        ctx.lineTo(hx, hy - 26);
        ctx.lineTo(hx + 29, hy - 6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = h.cold ? '#7DD3FC' : '#FDE047';
        ctx.fillRect(hx - 14, hy - 2, 8, 8);
        ctx.fillRect(hx + 6, hy - 2, 8, 8);
        if (h.building) {
          const pct = (h.workDone || 0) / Math.max(1, h.workReq || 1);
          ctx.beginPath();
          ctx.arc(hx, hy, 32, -Math.PI * 0.5, -Math.PI * 0.5 + TWO_PI * pct);
          ctx.strokeStyle = h.noFunds ? '#DC2626' : '#2563EB';
          ctx.lineWidth = 4;
          ctx.stroke();
        } else if (h.level < 3) {
          const next = HOUSE_LEVELS[h.level + 1];
          drawCostProgressArc(hx, hy, 32, next.cost, h.paid, '#0284C7');
        }
        ctx.fillStyle = '#0F172A';
        ctx.font = '800 9px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${spec.name} Nv.${h.level} (${ten}/${spec.cap})`, hx, hy + 26);
        if (h.building) {
          drawSiteWorkBar(hx, hy + 30, h);
        } else {
          ctx.fillStyle = h.cold ? '#DC2626' : '#475569';
          ctx.font = '700 8px system-ui, -apple-system, sans-serif';
          ctx.fillText(h.cold ? '❄ Sin combustible' : `Alq. ${spec.rent}🪙 · 🔥${(h.fuel || 0).toFixed(1)}`, hx, hy + 36);
        }
      }
    }

    // 5. 10 SEDES DE TRABAJO (incluida Escuela y Comercio Exterior)
    for (let i = 0; i < HQ_DEFS.length; i++) {
      const d = HQ_DEFS[i];
      const hq = hub.hqs[d.id];
      const qx = cx + d.dx;
      const qy = cy + d.dy;
      if (!isNearCam(qx, qy, 70)) continue;
      if (hq.level === 0) {
        const cost = d.costs[1];
        const reqH = d.workHours[1];
        const reqSch = getHqSchoolReq(d.id, 1);
        const locked = reqSch > 0 && getHubSchoolLevel(hub) < reqSch;
        ctx.fillStyle = hq.building ? 'rgba(239, 246, 255, 0.92)' : (locked ? 'rgba(226, 232, 240, 0.7)' : 'rgba(255, 255, 255, 0.72)');
        ctx.beginPath();
        ctx.arc(qx, qy, 24, 0, TWO_PI);
        ctx.fill();
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = hq.building ? (hq.noFunds ? '#DC2626' : '#2563EB') : (locked ? '#94A3B8' : d.color);
        ctx.lineWidth = hq.building ? 2.5 : 1.8;
        ctx.stroke();
        ctx.restore();
        if (!hq.building) {
          if (!locked) drawCostProgressArc(qx, qy, 27, cost, hq.paid, d.color);
        } else {
          const pct = (hq.workDone || 0) / Math.max(1, hq.workReq || 1);
          ctx.beginPath();
          ctx.arc(qx, qy, 27, -Math.PI * 0.5, -Math.PI * 0.5 + TWO_PI * pct);
          ctx.strokeStyle = hq.noFunds ? '#DC2626' : '#2563EB';
          ctx.lineWidth = 4;
          ctx.stroke();
        }
        ctx.fillStyle = locked ? '#64748B' : '#0F172A';
        ctx.font = '700 12px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(hq.building ? '🔨' : (locked ? '🔒' : d.glyph), qx, qy - 1);
        ctx.font = '800 8.5px system-ui, -apple-system, sans-serif';
        ctx.fillText(d.short, qx, qy + 10);
        if (hq.building) {
          drawSiteWorkBar(qx, qy + 28, hq);
        } else if (locked) {
          ctx.fillStyle = '#B45309';
          ctx.font = '800 7.5px system-ui, -apple-system, sans-serif';
          ctx.fillText(`Esc. Nv.${reqSch}`, qx, qy + 34);
        } else {
          ctx.fillStyle = '#475569';
          ctx.font = '700 7.5px system-ui, -apple-system, sans-serif';
          ctx.fillText(`${formatCompactCost(cost, hq.paid)} · ${formatDaysCompact(reqH / 8)}d`, qx, qy + 34);
        }
      } else {
        const wCount = getHubWorkersAt(hub.id, d.id);
        const wCap = HQ_WORKER_CAPS[hq.level];
        ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
        drawRRect(ctx, qx - 22, qy - 14, 44, 32, 6);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        drawRRect(ctx, qx - 22, qy - 18, 44, 32, 6);
        ctx.fill();
        ctx.strokeStyle = d.color;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = d.color;
        drawRRect(ctx, qx - 22, qy - 18, 44, 10, 4);
        ctx.fill();

        if (hq.building) {
          const pct = (hq.workDone || 0) / Math.max(1, hq.workReq || 1);
          ctx.beginPath();
          ctx.arc(qx, qy, 29, -Math.PI * 0.5, -Math.PI * 0.5 + TWO_PI * pct);
          ctx.strokeStyle = hq.noFunds ? '#DC2626' : '#2563EB';
          ctx.lineWidth = 4;
          ctx.stroke();
        } else if (hq.level < 3 && isHqUnlockedBySchool(hub, d.id, hq.level + 1)) {
          drawCostProgressArc(qx, qy, 29, d.costs[hq.level + 1], hq.paid, d.color);
        }

        // Pips de nivel
        for (let lv = 0; lv < hq.level; lv++) {
          ctx.fillStyle = '#FEF3C7';
          ctx.fillRect(qx - 10 + lv * 8, qy - 15, 5, 4);
        }

        ctx.fillStyle = '#0F172A';
        ctx.font = '700 13px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(d.glyph, qx, qy + 7);

        // Insignia de muelle pendiente de reparto por desempleados
        const outTot = Math.floor(sumBuf(hq.outBuf));
        if (outTot >= 1) {
          drawRRect(ctx, qx + 8, qy - 26, 22, 11, 4);
          ctx.fillStyle = outTot >= 14 ? '#DC2626' : '#0F766E';
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 7px system-ui, -apple-system, sans-serif';
          ctx.fillText(`📦${outTot}`, qx + 19, qy - 18);
        }

        ctx.fillStyle = '#0F172A';
        ctx.font = '800 8.5px system-ui, -apple-system, sans-serif';
        ctx.fillText(`${d.short} ${wCount}/${wCap}`, qx, qy + 24);
        if (hq.building) {
          drawSiteWorkBar(qx, qy + 28, hq);
        } else {
          ctx.fillStyle = '#64748B';
          ctx.font = '700 7.5px system-ui, -apple-system, sans-serif';
          ctx.fillText(
            d.id === 'school_hq' ? `Arq. Nv.${hq.level} · XP ${SCHOOL_XP_CAPS[hq.level]}` : `XP≤${HQ_XP_CAPS[hq.level]}`,
            qx,
            qy + 33
          );
        }
      }
    }
  }

  function drawTradeAndParties() {
    // Enlaces instantáneos entre almacenes cuyos radios se tocan
    for (let i = 0; i < hubs.length; i++) {
      for (let j = i + 1; j < hubs.length; j++) {
        const hA = hubs[i];
        const hB = hubs[j];
        if (!areWarehousesTouching(hA, hB)) continue;
        ctx.save();
        ctx.strokeStyle = 'rgba(2, 132, 199, 0.36)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(hA.cx + 115, hA.cy - 55);
        ctx.lineTo(hB.cx + 115, hB.cy - 55);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Caravanas automáticas de Comercio Exterior entre núcleos lejanos
    for (let i = 0; i < tradeRoutes.length; i++) {
      const r = tradeRoutes[i];
      const hA = hubs[r.aId];
      const hB = hubs[r.bId];
      if (!hA || !hB) continue;
      ctx.save();
      ctx.setLineDash([8, 8]);
      ctx.strokeStyle = 'rgba(5, 150, 105, 0.38)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(hA.cx + 115, hA.cy - 55);
      ctx.lineTo(hB.cx + 115, hB.cy - 55);
      ctx.stroke();
      ctx.restore();

      if (isNearCam(r.x, r.y, 40)) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
        ctx.beginPath();
        ctx.ellipse(r.x, r.y + 8, 12, 5, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#059669';
        drawRRect(ctx, r.x - 10, r.y - 6, 20, 12, 4);
        ctx.fill();
        if (r.carrying && RES_INFO[r.carrying]) {
          drawResourceToken(ctx, r.carrying, r.x, r.y - 9, 0.72);
        }
      }
    }

    // Grupos de expansión en marcha
    for (let i = 0; i < expansionParties.length; i++) {
      const ep = expansionParties[i];
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = 'rgba(5, 150, 105, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ep.x, ep.y);
      ctx.lineTo(ep.tx, ep.ty);
      ctx.stroke();
      ctx.restore();

      if (isNearCam(ep.x, ep.y, 60)) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
        ctx.beginPath();
        ctx.ellipse(ep.x, ep.y + 9, 18, 7, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#047857';
        drawRRect(ctx, ep.x - 14, ep.y - 7, 28, 14, 5);
        ctx.fill();
        ctx.fillStyle = '#FEF3C7';
        ctx.fillRect(ep.x - 8, ep.y - 4, 16, 6);
        // Banderín
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ep.x, ep.y - 7);
        ctx.lineTo(ep.x, ep.y - 24);
        ctx.stroke();
        ctx.fillStyle = '#10B981';
        ctx.beginPath();
        ctx.moveTo(ep.x, ep.y - 24);
        ctx.lineTo(ep.x + 12, ep.y - 20);
        ctx.lineTo(ep.x, ep.y - 16);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#065F46';
        ctx.font = '800 9px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`EXPEDICIÓN (${ep.colonists.length})`, ep.x, ep.y + 21);
      }
    }
  }

  function drawPeople() {
    let drawn = 0;
    for (let i = 0; i < people.length && drawn < MAX_DRAWN_AGENTS; i++) {
      const p = people[i];
      if (!isNearCam(p.x, p.y, 48)) continue;
      drawn++;
      const hub = hubs[p.hubId];
      const hqLvl = p.hqId && hub && hub.hqs[p.hqId] ? hub.hqs[p.hqId].level : 0;
      const xp = p.hqId ? workerXp(p, hqLvl) : 0;
      const coat = p.phaseState === 'build' ? '#2563EB'
        : p.phaseState === 'haul' ? '#0D9488'
        : p.phaseState === 'study' ? '#0891B2'
        : (p.hqId ? rankColor(xp) : '#64748B');
      const bobY = p.phaseState === 'sleep' ? 0 : Math.abs(Math.sin(p.bob)) * 2.2;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 7, 6.5, 3, 0, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = coat;
      ctx.beginPath();
      ctx.arc(p.x, p.y - bobY, 6, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath();
      ctx.arc(p.x, p.y - 6 - bobY, 3.8, 0, TWO_PI);
      ctx.fill();

      // Pequeña carga visible cuando un recolector o desempleado porteador transporta recursos
      if (p.carrying && RES_INFO[p.carrying]) {
        drawResourceToken(ctx, p.carrying, p.x, p.y - 14 - bobY, 0.48);
      }

      // Punto de estado (trabajo / reparto / obra / extra / estudio / consumo / sueño)
      const stCol = p.phaseState === 'work' ? '#F59E0B'
        : p.phaseState === 'haul' ? '#14B8A6'
        : p.phaseState === 'build' ? '#2563EB'
        : p.phaseState === 'overtime' ? '#DC2626'
        : p.phaseState === 'study' ? '#06B6D4'
        : p.phaseState === 'shop' ? '#10B981'
        : '#6366F1';
      ctx.fillStyle = stCol;
      ctx.beginPath();
      ctx.arc(p.x + 5, p.y - 8 - bobY, 2.2, 0, TWO_PI);
      ctx.fill();
    }
  }

  function drawPlayer() {
    const px = player.x;
    const py = player.y;
    const bobY = Math.abs(Math.sin(player.bob)) * 3.2;
    const count = player.stack.length;

    // Trineo (Nv.1) o Carreta (Nv.2) remolcado detrás del líder
    if (cartLvl >= 1) {
      const sx = player.sledX;
      const sy = player.sledY;
      const ang = Math.atan2(py - sy, px - sx);
      // Cuerda de tiro
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(px - Math.cos(ang) * 8, py + 2);
      ctx.lineTo(sx + Math.cos(ang) * 9, sy + 2);
      ctx.stroke();

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(ang);
      // Sombra del trineo/carreta
      ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
      ctx.beginPath();
      ctx.ellipse(0, 8, cartLvl >= 2 ? 15 : 12, 6, 0, 0, TWO_PI);
      ctx.fill();
      // Patines o refuerzos metálicos
      ctx.strokeStyle = cartLvl >= 2 ? '#0F766E' : '#475569';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-12, -7); ctx.lineTo(13, -7);
      ctx.moveTo(-12, 7);  ctx.lineTo(13, 7);
      ctx.stroke();
      // Plataforma de madera
      const cw = cartLvl >= 2 ? 24 : 19;
      const ch = cartLvl >= 2 ? 15 : 12;
      drawRRect(ctx, -cw * 0.5, -ch * 0.5, cw, ch, 3);
      ctx.fillStyle = cartLvl >= 2 ? '#92400E' : '#B45309';
      ctx.fill();
      ctx.strokeStyle = '#451A03';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      if (cartLvl >= 2) {
        // Ruedas/arcos de carreta reforzada
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(-8, -ch * 0.5 - 2.5, 6, 2.5);
        ctx.fillRect(-8, ch * 0.5, 6, 2.5);
        ctx.fillRect(3, -ch * 0.5 - 2.5, 6, 2.5);
        ctx.fillRect(3, ch * 0.5, 6, 2.5);
      }
      ctx.restore();

      // Mostrar parte de la carga apilada en el trineo/carreta
      const sledItems = Math.min(count > 8 ? count - 8 : Math.min(count, 4), cartLvl >= 2 ? 8 : 5);
      for (let i = 0; i < sledItems; i++) {
        const k = player.stack[Math.max(0, count - 1 - i)];
        const colOff = ((i % 2) - 0.5) * 6;
        const rowOff = Math.floor(i / 2) * 3.6;
        drawResourceToken(ctx, k, sx + colOff, sy - 3 - rowOff, 0.58);
      }
    }

    // Sombra
    ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
    ctx.beginPath();
    ctx.ellipse(px, py + 11, 13, 6, 0, 0, TWO_PI);
    ctx.fill();

    // Pila visual de recursos a la espalda
    const bx = px - Math.cos(player.angle) * 6;
    const by = py - 9 - bobY;
    const showCount = Math.min(count, cartLvl >= 1 ? 10 : 16);
    for (let i = 0; i < showCount; i++) {
      const k = player.stack[i];
      const sway = (i + 1) * 0.14;
      drawResourceToken(ctx, k, bx + player.swayX * sway, by - i * 4.2 + player.swayY * sway * 0.5, 0.78);
    }

    // Cuerpo (parka azul marino + bufanda cálida)
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(px, py - bobY, 11, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#F97316';
    drawRRect(ctx, px - 8, py - 8 - bobY, 16, 4.5, 2);
    ctx.fill();

    ctx.fillStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.arc(px, py - 11 - bobY, 6.5, 0, TWO_PI);
    ctx.fill();

    // Gorro invernal
    ctx.fillStyle = '#1D4ED8';
    ctx.beginPath();
    ctx.arc(px, py - 13 - bobY, 6.6, Math.PI, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.arc(px, py - 19 - bobY, 2.5, 0, TWO_PI);
    ctx.fill();

    if (count >= getBagCap()) {
      ctx.fillStyle = '#B91C1C';
      ctx.font = '800 9px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('LLENO', px, py - 26 - showCount * 3.8);
    }
  }

  function drawWorld() {
    ctx.fillStyle = '#B8C7D9';
    ctx.fillRect(0, 0, vw, vh);

    ctx.save();
    ctx.translate(vw * 0.5 - camX, vh * 0.5 - camY);

    // Sectores visibles
    sectors.forEach((sec) => drawSector(sec));

    // Rutas y expediciones
    drawTradeAndParties();

    // Núcleos
    for (let i = 0; i < hubs.length; i++) drawHub(hubs[i]);

    // Habitantes (máx. 32 dibujados)
    drawPeople();

    // Jugador
    drawPlayer();

    // Objetos volando
    for (let i = 0; i < flying.length; i++) {
      const f = flying[i];
      const u = Math.max(0, Math.min(1, f.t / Math.max(0.01, f.dur)));
      const fx = f.sx + (f.tx - f.sx) * u;
      const fy = f.sy + (f.ty - f.sy) * u - Math.sin(u * Math.PI) * f.h;
      if (f.isCoin) {
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.arc(fx, fy, 4.5, 0, TWO_PI);
        ctx.fill();
      } else {
        drawResourceToken(ctx, f.kind, fx, fy, 0.72);
      }
    }

    // Partículas
    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      const a = Math.max(0, 1 - pt.life / Math.max(0.01, pt.maxLife));
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(0.5, pt.sz * a), 0, TWO_PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Textos flotantes
    ctx.textAlign = 'center';
    for (let i = 0; i < floats.length; i++) {
      const fl = floats[i];
      const a = Math.max(0, 1 - fl.life / Math.max(0.01, fl.maxLife));
      ctx.globalAlpha = a;
      ctx.font = `800 ${fl.sz}px system-ui, -apple-system, sans-serif`;
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 3;
      ctx.strokeText(fl.text, fl.x, fl.y);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, fl.x, fl.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  function drawDayNightAndSnow() {
    // Tinte suave según hora del día (0..24) — mantiene siempre alta legibilidad
    let nightAlpha = 0;
    if (dayTime >= 19 || dayTime < 5) {
      const dist = dayTime >= 19 ? Math.min(1, (dayTime - 19) / 2.5) : Math.min(1, (5 - dayTime) / 2.5);
      nightAlpha = 0.22 * dist;
    }
    if (nightAlpha > 0.005) {
      ctx.fillStyle = `rgba(15, 23, 42, ${nightAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, vw, vh);
    }
    if (gustActive > 0) {
      ctx.fillStyle = 'rgba(226, 232, 240, 0.16)';
      ctx.fillRect(0, 0, vw, vh);
    }

    // Nieve ligera
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    for (let i = 0; i < snow.length; i++) {
      const s = snow[i];
      const sx = s.x * vw;
      const sy = s.y * vh;
      if (gustActive > 0) {
        ctx.fillRect(sx, sy, s.r * 2.4, s.r * 1.1);
      } else {
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, TWO_PI);
        ctx.fill();
      }
    }

    // Joystick virtual
    if (joy.active) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
      ctx.beginPath();
      ctx.arc(joy.ox, joy.oy, joy.maxR, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.beginPath();
      ctx.arc(joy.cx, joy.cy, 20, 0, TWO_PI);
      ctx.fill();
    }
  }

  function getMinimapBounds() {
    let minX = -1, maxX = 1, minY = -1, maxY = 1;
    sectors.forEach((s) => {
      if (s.gx < minX) minX = s.gx;
      if (s.gx > maxX) maxX = s.gx;
      if (s.gy < minY) minY = s.gy;
      if (s.gy > maxY) maxY = s.gy;
    });
    return { minX, maxX, minY, maxY };
  }

  function drawMinimap() {
    if (!miniCtx || !miniCanvas) return;
    const mw = miniCanvas.width;
    const mh = miniCanvas.height;
    miniCtx.fillStyle = '#94A3B8';
    miniCtx.fillRect(0, 0, mw, mh);

    const b = getMinimapBounds();
    const cols = b.maxX - b.minX + 1;
    const rows = b.maxY - b.minY + 1;
    const pad = 6;
    const cell = Math.max(4, Math.min((mw - pad * 2) / cols, (mh - pad * 2) / rows));
    const ox = (mw - cell * cols) * 0.5;
    const oy = (mh - cell * rows) * 0.5;

    const toMx = (wx) => ox + ((wx / SECTOR_SIZE) - b.minX + 0.5) * cell;
    const toMy = (wy) => oy + ((wy / SECTOR_SIZE) - b.minY + 0.5) * cell;

    sectors.forEach((s) => {
      const x = ox + (s.gx - b.minX) * cell;
      const y = oy + (s.gy - b.minY) * cell;
      if (s.explored) {
        const bd = BIOME_DEFS[s.biome] || BIOME_DEFS.valley;
        miniCtx.fillStyle = bd.accent;
        miniCtx.fillRect(x + 0.5, y + 0.5, Math.max(1, cell - 1), Math.max(1, cell - 1));
        if (s.hasSite && s.hubId < 0) {
          miniCtx.fillStyle = pickingSite ? '#10B981' : '#059669';
          const r = Math.max(2.5, cell * (pickingSite ? 0.34 : 0.22));
          miniCtx.beginPath();
          miniCtx.arc(x + cell * 0.5, y + cell * 0.5, r, 0, TWO_PI);
          miniCtx.fill();
        }
      } else {
        miniCtx.fillStyle = s.exploreProg > 0 ? '#64748B' : '#475569';
        miniCtx.fillRect(x + 0.5, y + 0.5, Math.max(1, cell - 1), Math.max(1, cell - 1));
      }
    });

    // Enlaces instantáneos (almacenes en contacto) y caravanas Comercio Exterior
    miniCtx.strokeStyle = '#38BDF8';
    miniCtx.lineWidth = 2;
    for (let i = 0; i < hubs.length; i++) {
      for (let j = i + 1; j < hubs.length; j++) {
        if (!areWarehousesTouching(hubs[i], hubs[j])) continue;
        miniCtx.beginPath();
        miniCtx.moveTo(toMx(hubs[i].cx), toMy(hubs[i].cy));
        miniCtx.lineTo(toMx(hubs[j].cx), toMy(hubs[j].cy));
        miniCtx.stroke();
      }
    }
    miniCtx.strokeStyle = '#10B981';
    miniCtx.lineWidth = 1.4;
    for (let i = 0; i < tradeRoutes.length; i++) {
      const r = tradeRoutes[i];
      const hA = hubs[r.aId];
      const hB = hubs[r.bId];
      if (!hA || !hB) continue;
      miniCtx.beginPath();
      miniCtx.moveTo(toMx(hA.cx), toMy(hA.cy));
      miniCtx.lineTo(toMx(hB.cx), toMy(hB.cy));
      miniCtx.stroke();
    }

    // Núcleos
    for (let i = 0; i < hubs.length; i++) {
      const h = hubs[i];
      const hx = toMx(h.cx);
      const hy = toMy(h.cy);
      miniCtx.fillStyle = h.frozen || h.heat < 25 ? '#DC2626' : '#F97316';
      const s = Math.max(5, cell * 0.34);
      miniCtx.fillRect(hx - s * 0.5, hy - s * 0.5, s, s);
      miniCtx.strokeStyle = '#FFFFFF';
      miniCtx.lineWidth = 1.2;
      miniCtx.strokeRect(hx - s * 0.5, hy - s * 0.5, s, s);
    }

    // Grupos de expansión
    miniCtx.fillStyle = '#34D399';
    for (let i = 0; i < expansionParties.length; i++) {
      const ep = expansionParties[i];
      miniCtx.beginPath();
      miniCtx.arc(toMx(ep.x), toMy(ep.y), 3, 0, TWO_PI);
      miniCtx.fill();
    }

    // Jugador
    miniCtx.fillStyle = '#0F172A';
    miniCtx.beginPath();
    miniCtx.arc(toMx(player.x), toMy(player.y), 3.6, 0, TWO_PI);
    miniCtx.fill();
    miniCtx.fillStyle = '#FFFFFF';
    miniCtx.beginPath();
    miniCtx.arc(toMx(player.x), toMy(player.y), 2.1, 0, TWO_PI);
    miniCtx.fill();
  }

  function handleMinimapClick(clientX, clientY) {
    if (!miniCanvas || phase !== 'PLAYING') return;
    const rect = miniCanvas.getBoundingClientRect();
    const mx = (clientX - rect.left) * (miniCanvas.width / Math.max(1, rect.width));
    const my = (clientY - rect.top) * (miniCanvas.height / Math.max(1, rect.height));
    const b = getMinimapBounds();
    const cols = b.maxX - b.minX + 1;
    const rows = b.maxY - b.minY + 1;
    const pad = 6;
    const cell = Math.max(4, Math.min((miniCanvas.width - pad * 2) / cols, (miniCanvas.height - pad * 2) / rows));
    const ox = (miniCanvas.width - cell * cols) * 0.5;
    const oy = (miniCanvas.height - cell * rows) * 0.5;
    const gx = Math.floor((mx - ox) / cell) + b.minX;
    const gy = Math.floor((my - oy) / cell) + b.minY;

    if (pickingSite) {
      const sites = getDiscoveredSites();
      let bestS = null;
      let bestD = Infinity;
      for (let i = 0; i < sites.length; i++) {
        if (sites[i].heading) continue;
        const sc = sites[i].sec;
        const d = Math.hypot(sc.gx - gx, sc.gy - gy);
        if (d < bestD) { bestD = d; bestS = sc; }
      }
      if (bestS && bestD <= 1.5) {
        launchExpansionParty(pickOriginHubId, bestS.key);
        syncHUD();
      } else {
        showToast('Toca un punto verde libre en el minimapa o mapa');
      }
      return;
    }

    // Viaje rápido al núcleo más cercano al clic
    let bestH = null;
    let bestD = Infinity;
    for (let i = 0; i < hubs.length; i++) {
      const d = Math.hypot(hubs[i].gx - gx, hubs[i].gy - gy);
      if (d < bestD) { bestD = d; bestH = hubs[i]; }
    }
    if (bestH && bestD <= 1.2) {
      fastTravelToHub(bestH.id);
      syncHUD();
    }
  }

  function render() {
    if (!ctx) return;
    drawWorld();
    drawDayNightAndSnow();
    drawMinimap();
  }

  /* -------------------- Panel de gestión del pueblo -------------------- */
  function renderPanel() {
    if (!ui.panelBody || !hubs.length) return;
    if (!hubs[panelHubId]) panelHubId = 0;
    const hub = hubs[panelHubId];
    const hubPpl = getHubPeople(hub.id);
    const freePpl = getHubFreePeople(hub.id);
    const workersCnt = hubPpl.length - freePpl;
    const capNow = getHubMaxPop(hub);
    const capMax = getHubMaxPossiblePop(hub);
    const tempC = getHubTempC(hub);

    if (ui.panelTitle) ui.panelTitle.textContent = `${hub.name}`;
    if (ui.panelSub) {
      ui.panelSub.textContent = `Día ${day} · ${Math.floor(dayTime).toString().padStart(2, '0')}:00 · ${tempC}°C · ${Math.floor(coins)}🪙 tesorería · ${hubPpl.length}/${capNow} hab. (${freePpl} libres)`;
    }

    // Selector de núcleos
    if (ui.panelHubs) {
      ui.panelHubs.innerHTML = hubs.map((h) => {
        const cls = `refugio-hub-btn${h.id === hub.id ? ' is-active' : ''}${h.frozen || h.heat < 30 ? ' is-cold' : ''}`;
        return `<button type="button" class="${cls}" data-action="panel-hub" data-hub="${h.id}">${h.name} · ${Math.round(h.heat)}%</button>`;
      }).join('');
    }

    // Estado de pestañas
    if (ui.panelTabs) {
      const btns = ui.panelTabs.querySelectorAll('[data-tab]');
      for (let i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('is-active', btns[i].getAttribute('data-tab') === panelTab);
      }
    }

    // Tira fija de inventario visible en las pestañas del modal
    if (ui.panelStock) {
      const stripKeys = ['wood', 'coal', 'food', 'pelt', 'iron', 'tools', 'steel', 'clothes', 'leisure', 'imports'];
      const freeCol = freePpl > 0 ? '#0f766e' : '#b45309';
      ui.panelStock.innerHTML = `<span style="color:#b45309;"><strong>${Math.floor(coins)}🪙</strong></span>` +
        `<span style="color:${freeCol};">Lib. <strong>${freePpl}</strong></span>` +
        stripKeys.map((k) => {
          const info = RES_INFO[k];
          const qty = Math.floor(hub.stock[k] || 0);
          const low = (k === 'food' && qty <= hubPpl.length) || (k === 'wood' && qty < 8 && (hub.stock.coal || 0) < 2);
          return `<span class="${low ? 'is-low' : ''}"><i class="refugio-inv-dot" style="background:${info.color}"></i>${info.short} <strong>${qty}</strong></span>`;
        }).join('');
    }

    const activeSites = findActiveBuildSites(hub);
    const otOn = hub.allowOvertime !== false;
    const otBarHtml = `
      <div class="refugio-ot-bar">
        <span><strong>Horas extra (4h)</strong> si no hay libres: ×1,35 salario · −${OVERTIME_MORAL_COST} moral</span>
        <button type="button" class="refugio-ot-btn${otOn ? ' is-on' : ''}" data-action="toggle-ot">${otOn ? 'Activas' : 'Desactivadas'}</button>
      </div>
    `;

    let html = '';
    if (panelTab === 'summary') {
      const netLast = Math.round(
        (stats.lastDaySales + stats.lastDayRent + stats.lastDayExports + stats.lastDayTrade) -
        (stats.lastDayWages + stats.lastDayMaint + stats.lastDayImports)
      );
      const pendingOut = Math.round(getHubPendingOut(hub));
      const schLvl = getHubSchoolLevel(hub);
      html += `
        <div class="refugio-card">
          <div class="refugio-card-row">
            <div>
              <div class="refugio-card-title">Horno (auto · 0 trabajo) y Almacén · Radio ${getWarehouseRadius()}px</div>
              <div class="refugio-card-meta">Calor ${Math.round(hub.heat)}%${hub.frozen ? ' (CONGELADO)' : ''} · Quema el combustible más abundante (${(hub.stock.coal || 0) > (hub.stock.wood || 0) ? 'carbón' : 'madera'}) · Libres: <strong>${freePpl}</strong> · Muelles: <strong>${pendingOut}</strong></div>
              <div class="refugio-card-meta" style="color:#1d4ed8;">📚 Escuela Nv.${schLvl} · ${SCHOOL_ARCH_INFO[schLvl]}</div>
            </div>
            <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;">
              <button type="button" class="refugio-btn-sm is-amber" data-action="stoke-hub">🔥 +Calor</button>
              <button type="button" class="refugio-btn-sm is-accent" data-action="export-hub">📦 Exportar +🪙</button>
              ${hubs.length > 1 ? `<button type="button" class="refugio-btn-sm is-ghost" data-action="travel-hub">Ir aquí</button>` : ''}
            </div>
          </div>
        </div>

        ${freePpl === 0 ? `<div class="refugio-card is-warn"><strong>Sin desempleados:</strong> el horno se alimenta solo y cada sede lleva su propia producción si se acumula; para surtir talleres y construir usa <strong>horas extra</strong> o tu bolsa.</div>` : ''}

        ${otBarHtml}

        ${activeSites.length > 0 ? `
          <div class="refugio-card">
            <div class="refugio-card-title">Obras activas (${activeSites.length}) · 0🪙 directas (solo salarios)</div>
            <div class="refugio-card-meta">${freePpl > 0 ? `${freePpl} desempleado(s) reparten materias primas y construyen a ${BUILDER_DAY_WAGE}🪙/8h.` : (otOn ? 'Sin libres: empleados harán 4h extra (reparto y obra).' : 'Sin libres y horas extra desactivadas: pisa el solar para avanzar.')}</div>
            ${activeSites.map((s) => formatBuildBarHtml(s.obj, s.label)).join('')}
          </div>
        ` : ''}

        <div class="refugio-card">
          <div class="refugio-card-title" style="margin-bottom:6px;">Stock en Almacén Central · mín. 2 meses (${EXPORT_RESERVE_DAYS}d)</div>
          <div class="refugio-grid-2">
            ${(() => {
              const needs = getHubDailyNeeds(hub);
              return STOCK_KEYS.map((k) => {
                const info = RES_INFO[k];
                const qty = Math.floor(hub.stock[k] || 0);
                const minRes = getExportReserve(hub, k, needs);
                const surp = getExportSurplus(hub, k, needs);
                const resTag = info.expVal > 0
                  ? `<span style="font-size:0.62rem;color:${surp > 0 ? '#047857' : '#64748B'};font-weight:${surp > 0 ? '800' : '600'};">/${minRes}${surp > 0 ? ` (+${surp}↗)` : ''}</span>`
                  : '';
                return `<div class="refugio-stock-chip"><span><i class="refugio-stock-dot" style="background:${info.color}"></i>${info.label}</span><strong class="tabular">${qty}${resTag}</strong></div>`;
              }).join('');
            })()}
          </div>
          <div class="refugio-card-meta" style="margin-top:7px;">Cargar bolsa/carreta (al pisar sedes, casas y balizas solo cobra de tu bolsa): ${player.stack.length}/${getBagCap()}</div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:5px;">
            ${['wood', 'coal', 'iron', 'pelt', 'tools', 'steel'].map((k) => `<button type="button" class="refugio-btn-sm is-ghost" data-action="load-bag" data-kind="${k}">+4 ${RES_INFO[k].short}</button>`).join('')}
          </div>
        </div>

        <div class="refugio-card">
          <div class="refugio-card-row">
            <div class="refugio-card-title">Balance del día anterior</div>
            <strong class="tabular" style="color:${netLast >= 0 ? '#047857' : '#DC2626'}">${netLast >= 0 ? '+' : ''}${netLast}🪙</strong>
          </div>
          <div class="refugio-grid-2 tabular" style="margin-top:6px;font-size:0.71rem;color:#334155;">
            <div>Ventas almacén: <strong>+${Math.round(stats.lastDaySales)}🪙</strong></div>
            <div>Salarios (y obras): <strong>-${Math.round(stats.lastDayWages)}🪙</strong></div>
            <div>Alquileres: <strong>+${Math.round(stats.lastDayRent)}🪙</strong></div>
            <div>Mant. viviendas: <strong>-${Math.round(stats.lastDayMaint)}🪙</strong></div>
            <div>Exportaciones: <strong>+${Math.round(stats.lastDayExports)}🪙</strong></div>
            <div>Importaciones: <strong>-${Math.round(stats.lastDayImports)}🪙</strong></div>
            <div>Comercio red: <strong>+${Math.round(stats.lastDayTrade)}🪙</strong></div>
            <div>Hoy (en curso): <strong>+${Math.round(stats.curDaySales + stats.curDayExports + stats.curDayTrade)}🪙</strong></div>
          </div>
        </div>

        <div class="refugio-card">
          <div class="refugio-card-title" style="margin-bottom:6px;">Mejoras del líder (Bolsa ${getBagCap()} · Veloc. ${getPlayerSpeed()} · Peso −${Math.round(getWeightSlowdown() * 100)}%)</div>
          <div class="refugio-grid-2">
            ${['bag', 'boots', 'cart', 'range'].map((tp) => {
              const cur = tp === 'bag' ? bagLvl : tp === 'boots' ? bootsLvl : tp === 'cart' ? cartLvl : rangeLvl;
              const list = PLAYER_UPGS[tp];
              const next = list[cur + 1];
              const title = tp === 'bag' ? 'Mochila' : tp === 'boots' ? 'Botas' : tp === 'cart' ? 'Carreta / Trineo' : 'Almacén';
              if (!next) {
                return `<div class="refugio-card" style="background:#fff;text-align:center;"><div class="refugio-card-title">${title}</div><div class="refugio-card-meta" style="color:#059669;font-weight:700;">MÁXIMO</div></div>`;
              }
              const ok = canAffordCost(next.cost, null, hub);
              return `<div class="refugio-card" style="background:#fff;">
                <div class="refugio-card-title" style="font-size:0.73rem;">${next.label}</div>
                <div class="refugio-cost">${formatCostStatusHtml(next.cost, null, hub, 0)}</div>
                <button type="button" class="refugio-btn-sm" style="width:100%;margin-top:6px;" data-action="buy-player" data-upg="${tp}" ${ok ? '' : 'disabled'}>Mejorar</button>
              </div>`;
            }).join('')}
          </div>
        </div>
      `;
    } else if (panelTab === 'hqs') {
      const schLvl = getHubSchoolLevel(hub);
      html += `<div class="refugio-card-meta" style="padding:0 2px;"><strong>Escuela Nv.${schLvl}</strong> (${SCHOOL_ARCH_INFO[schLvl]}). Los <strong>${freePpl} libres</strong> reparten materias primas y construyen (${BUILDER_DAY_WAGE}🪙/8h · mín. 3d en Nv.1).</div>`;
      html += otBarHtml;
      for (let i = 0; i < HQ_DEFS.length; i++) {
        const d = HQ_DEFS[i];
        const hq = hub.hqs[d.id];
        const wList = people.filter((p) => p.hubId === hub.id && p.hqId === d.id);
        const wCap = HQ_WORKER_CAPS[hq.level];
        const xpCap = HQ_XP_CAPS[hq.level];
        const avgXp = wList.length ? Math.round(wList.reduce((acc, p) => acc + workerXp(p, hq.level), 0) / wList.length) : 0;
        const nextLvl = hq.level + 1;
        const nextCost = hq.level < 3 ? d.costs[nextLvl] : null;
        const nextHours = hq.level < 3 ? (d.workHours[nextLvl] || 0) : 0;
        const reqSch = hq.level < 3 ? getHqSchoolReq(d.id, nextLvl) : 0;
        const schOk = schLvl >= reqSch;
        const canUpg = nextCost && !hq.building && schOk ? canAffordCost(nextCost, hq.paid, hub) : false;

        let extraMeta = '';
        if (d.id === 'school_hq' && hq.level > 0) {
          const tXp = SCHOOL_XP_CAPS[hq.level];
          const pupils = people.filter((p) => p.hubId === hub.id && !p.hqId && p.deliveries < tXp * DELIVERIES_PER_XP).length;
          extraMeta = ` · Meta XP ${tXp} · Alumnos: ${pupils}`;
        } else if (d.id === 'scout_hq' && hq.level > 0) {
          const fog = findNearestFogSector(hub);
          if (fog) {
            const distT = getScoutSectorDist(hub, fog);
            const sumRate = wList.reduce((acc, p) => acc + getScoutDayRate(hub, fog, workerProdMult(workerXp(p, hq.level))), 0);
            const remPct = Math.max(0, 100 - fog.exploreProg);
            const eta = sumRate > 0.05 ? ` (~${Math.max(1, Math.ceil(remPct / sumRate))}d)` : ` (${getScoutDayRate(hub, fog, 1).toFixed(1)}%/d)`;
            extraMeta = ` · Objetivo d${distT.toFixed(1)}: ${Math.floor(fog.exploreProg)}%${eta}`;
          }
        } else if (d.id === 'export_hq' && hq.level > 0) {
          const needs = getHubDailyNeeds(hub);
          const totSurp = EXPORT_ORDER.reduce((acc, k) => acc + getExportSurplus(hub, k, needs), 0);
          const impList = getExternalImportNeeds(hub, needs);
          const topNeed = impList.length > 0 ? RES_INFO[impList[0].key].short : 'cubierto';
          extraMeta = ` · Excedente (>60d): ${totSurp} uds. · Importa: ${topNeed}`;
        } else if (d.gatherBiomes && hq.level > 0) {
          const fb = getFieldProdBonus(hub, d.gatherBiomes);
          if (fb > 0) extraMeta += ` · Campo +${Math.round(fb * 100)}%`;
        }

        const outTot = Math.floor(sumBuf(hq.outBuf));
        let bufHtml = '';
        if (hq.level > 0) {
          const bits = [];
          if (outTot >= 1) bits.push(`<span class="refugio-cost-chip is-haul">📦 Muelle: ${outTot}</span>`);
          if (TRANSFORM_TARGETS[d.id]) {
            const tgts = TRANSFORM_TARGETS[d.id];
            const inTxt = Object.keys(tgts).map((rk) => `${Math.floor((hq.inBuf && hq.inBuf[rk]) || 0)}/${tgts[rk] * hq.level} ${RES_INFO[rk].short}`).join(' · ');
            bits.push(`<span class="refugio-cost-chip is-haul">⬇ Insumos: ${inTxt}</span>`);
          }
          if (bits.length) bufHtml = `<div class="refugio-cost-list tabular" style="margin-top:3px;">${bits.join('')}</div>`;
        }

        html += `
          <div class="refugio-card">
            <div class="refugio-card-row">
              <div>
                <div class="refugio-card-title">${d.glyph} ${d.name} ${hq.level > 0 ? `<span style="color:${d.color};font-weight:800;">Nv.${hq.level}</span>` : '<span style="color:#64748B;">(Sin construir)</span>'}</div>
                <div class="refugio-card-meta">${d.role}${hq.level > 0 ? ` · Tope XP ${xpCap}${wList.length ? ` · Media XP ${avgXp} (${workerWage(avgXp)}🪙)` : ''}${extraMeta}` : ''}</div>
                ${d.recipe ? `<div class="refugio-recipe">${d.recipe}</div>` : ''}
                ${bufHtml}
              </div>
              <div style="display:flex;align-items:center;gap:6px;">
                ${hq.level > 0 ? `
                  <div class="refugio-stepper">
                    <button type="button" data-action="hq-rem" data-hq="${d.id}" ${wList.length > 0 ? '' : 'disabled'}>−</button>
                    <span class="tabular">${wList.length}/${wCap}</span>
                    <button type="button" data-action="hq-add" data-hq="${d.id}" ${wList.length < wCap && freePpl > 0 ? '' : 'disabled'}>+</button>
                  </div>
                ` : ''}
                ${hq.building
                  ? '<span style="font-size:0.66rem;font-weight:800;color:#1d4ed8;">EN OBRA</span>'
                  : (nextCost
                    ? `<button type="button" class="refugio-btn-sm" data-action="hq-upg" data-hq="${d.id}" ${canUpg ? '' : 'disabled'}>${!schOk ? `🔒 Esc. ${reqSch}` : (hq.level === 0 ? 'Iniciar obra' : `Obra Nv.${nextLvl}`)}</button>`
                    : '<span style="font-size:0.68rem;font-weight:800;color:#059669;">MÁX</span>')}
              </div>
            </div>
            ${hq.building
              ? formatBuildBarHtml(hq, `${d.short} Nv.${nextLvl}`)
              : (nextCost ? `<div class="refugio-cost">${formatCostStatusHtml(nextCost, hq.paid, hub, nextHours, nextLvl, reqSch)}</div>` : '')}
          </div>
        `;
      }
    } else if (panelTab === 'fields') {
      const adjFields = getAdjacentResourceSectors(hub);
      const schLvl = getHubSchoolLevel(hub);
      html += `<div class="refugio-card-meta" style="padding:0 2px;">Invierte en los <strong>campos de explotación</strong> adyacentes a ${hub.name} para aumentar la producción de sus sedes (<strong>+25% / +55% / +90%</strong>) y acelerar los nodos manuales. Obras de <strong>0🪙 directas</strong> ejecutadas por desempleados.</div>`;
      if (adjFields.length === 0) {
        html += `<div class="refugio-card is-warn">No hay campos explorados adyacentes a ${hub.name}. Envía <strong>Exploradores</strong> o pisa una baliza de niebla.</div>`;
      } else {
        for (let i = 0; i < adjFields.length; i++) {
          const s = adjFields[i];
          const b = BIOME_DEFS[s.biome] || BIOME_DEFS.forest;
          const f = s.field;
          const curSpec = f.level > 0 ? FIELD_UPGS[f.level] : null;
          const nextLvl = f.level + 1;
          const nextSpec = f.level < 3 ? FIELD_UPGS[nextLvl] : null;
          const schOk = !nextSpec || schLvl >= nextSpec.schoolReq;
          const canUpg = nextSpec && !f.building && schOk ? canAffordCost(nextSpec.cost, f.paid, hub) : false;
          const stars = f.level > 0 ? ` ${'★'.repeat(f.level)}` : '';
          html += `
            <div class="refugio-card">
              <div class="refugio-card-row">
                <div>
                  <div class="refugio-card-title">${b.name} (${s.gx >= 0 ? '+' : ''}${s.gx},${s.gy >= 0 ? '+' : ''}${s.gy}) <span style="color:#047857;font-weight:800;">${f.level > 0 ? `Nv.${f.level}${stars}` : 'Natural'}</span></div>
                  <div class="refugio-card-meta">Mejora: <strong>${b.hqLabel}</strong> · Prod. <strong>+${curSpec ? Math.round(curSpec.bonus * 100) : 0}%</strong> · Nodos <strong>×${curSpec ? curSpec.regen : 1}</strong>${curSpec && curSpec.extraDrop ? ' · +1 recogida manual' : ''}</div>
                  ${nextSpec ? `<div class="refugio-recipe">Siguiente (${nextSpec.name}): +${Math.round(nextSpec.bonus * 100)}% prod. · nodos ×${nextSpec.regen}${nextSpec.extraDrop ? ' · +1 recogida' : ''}</div>` : ''}
                </div>
                ${f.building
                  ? '<span style="font-size:0.66rem;font-weight:800;color:#1d4ed8;">EN OBRA</span>'
                  : (nextSpec
                    ? `<button type="button" class="refugio-btn-sm is-accent" data-action="field-upg" data-key="${s.key}" ${canUpg ? '' : 'disabled'}>${!schOk ? `🔒 Esc. ${nextSpec.schoolReq}` : `Invertir Nv.${nextLvl}`}</button>`
                    : '<span style="font-size:0.68rem;font-weight:800;color:#059669;">MÁX</span>')}
              </div>
              ${f.building
                ? formatBuildBarHtml(f, `Campo ${b.hqLabel} Nv.${nextLvl}`)
                : (nextSpec ? `<div class="refugio-cost">${formatCostStatusHtml(nextSpec.cost, f.paid, hub, nextSpec.workHours, nextLvl, nextSpec.schoolReq)}</div>` : '')}
            </div>
          `;
        }
      }
      html += `<div class="refugio-card-meta" style="padding:0 2px;">Si mejoras varios campos del mismo bioma junto a un núcleo, el mejor aplica el 100% del bono y cada campo adicional suma un 40% extra.</div>`;
    } else if (panelTab === 'houses') {
      const shUsed = countShelterTenants(hub.id);
      const atHardCap = hubPpl.length >= capMax;
      if (atHardCap) {
        html += `<div class="refugio-card is-warn"><strong>Límite máximo del núcleo alcanzado (${capMax} hab.).</strong> Para seguir creciendo debes explorar y fundar un nuevo asentamiento en la pestaña <em>Expansión</em>.</div>`;
      }
      html += `
        <div class="refugio-card">
          <div class="refugio-card-row">
            <div>
              <div class="refugio-card-title">🏕 Refugio Comunitario · ${shUsed}/${hub.shelterCap} plazas</div>
              <div class="refugio-card-meta">Gratis (0🪙 alquiler · 0🪙 mant.). Llegan inmigrantes si el calor ≥ 45% y hay comida en almacén.${getHubSchoolTargetXp(hub) > 0 ? ` <strong>Escuela activa: llegan con XP ${getHubSchoolTargetXp(hub)}.</strong>` : ''}</div>
              <div class="refugio-card-meta" style="color:#0369A1;">Progreso inmigración: <strong>${Math.min(99, Math.round((hub.immigProg || 0) * 100))}%</strong>${hub.lastImmMsg ? ` · ${hub.lastImmMsg}` : ''}</div>
            </div>
          </div>
        </div>
      `;
      for (let i = 0; i < hub.houses.length; i++) {
        const h = hub.houses[i];
        const cur = h.level > 0 ? HOUSE_LEVELS[h.level] : null;
        const next = h.level < 3 ? HOUSE_LEVELS[h.level + 1] : null;
        const ten = countHouseTenants(hub.id, i);
        const canUpg = next && !h.building ? canAffordCost(next.cost, h.paid, hub) : false;
        const maintLabel = cur ? `${cur.maintCoins}🪙` : '';
        const maxFuel = cur ? cur.cap * 3 : 0;
        html += `
          <div class="refugio-card${h.cold ? ' is-warn' : ''}">
            <div class="refugio-card-row">
              <div>
                <div class="refugio-card-title">🏠 Solar ${i + 1}: ${cur ? `${cur.name} Nv.${h.level} (${ten}/${cur.cap})` : 'Vacío'}</div>
                ${cur
                  ? `<div class="refugio-card-meta">Alquiler: <strong>${cur.rent}🪙/día</strong> · Mant.: <strong>${maintLabel}/día</strong> · 🔥 Casa: <strong>${(h.fuel || 0).toFixed(1)}/${maxFuel}</strong>${cur.heatDisc > 0 ? ` (−${Math.round(cur.heatDisc * 100)}% gasto)` : ''}${h.cold ? ' · ❄ SIN COMBUSTIBLE' : ''}</div>`
                  : `<div class="refugio-card-meta">Al construirla, los inquilinos pagan alquiler y compran/llevan su propio combustible desde el almacén.</div>`}
              </div>
              ${h.building
                ? '<span style="font-size:0.66rem;font-weight:800;color:#1d4ed8;">EN OBRA</span>'
                : (next
                  ? `<button type="button" class="refugio-btn-sm" data-action="house-upg" data-hidx="${i}" ${canUpg ? '' : 'disabled'}>${h.level === 0 ? 'Iniciar obra' : `Obra Nv.${h.level + 1}`}</button>`
                  : '<span style="font-size:0.68rem;font-weight:800;color:#059669;">MÁX</span>')}
            </div>
            ${h.building
              ? formatBuildBarHtml(h, `${next ? next.name : 'Casa'} Nv.${h.level + 1}`)
              : (next ? `<div class="refugio-cost"><span style="font-size:0.66rem;color:#475569;">Siguiente (${next.name}, ${next.cap} pl., alq. ${next.rent}🪙, mant. ${next.maintCoins}🪙):</span>${formatCostStatusHtml(next.cost, h.paid, hub, next.workHours, h.level + 1)}</div>` : '')}
          </div>
        `;
      }
      html += `<div class="refugio-card-meta" style="padding:0 2px;">Necesidades vendidas en Almacén Central: Comida 3🪙 · Calor 2🪙 (0🪙 en Refugio) · Traje 9🪙/3d · Ocio 3🪙 · Importado 5🪙 (coste 3🪙).</div>`;
    } else if (panelTab === 'expand') {
      const expCost = getExpansionCost();
      const matCost = { coins: expCost.coins, wood: expCost.wood, coal: expCost.coal, food: expCost.food, tools: expCost.tools, steel: expCost.steel };
      const canCost = canAffordCost(matCost, null, hub);
      const needCol = expCost.colonists || 3;
      const enoughCol = freePpl >= needCol;
      const sites = getDiscoveredSites();
      const hasFreeSite = sites.some((it) => !it.heading);
      html += `
        <div class="refugio-card">
          <div class="refugio-card-row">
            <div>
              <div class="refugio-card-title">Crear grupo de expansión desde ${hub.name}</div>
              <div class="refugio-card-meta">Requiere <strong style="color:${enoughCol ? '#047857' : '#DC2626'}">${freePpl}/${needCol} habitantes libres</strong> + suministros iniciales del almacén.</div>
              <div class="refugio-cost">${formatCostStatusHtml(matCost, null, hub, 0)}</div>
            </div>
            <button type="button" class="refugio-btn-sm is-accent" data-action="pick-site-map" ${hasFreeSite && canCost && enoughCol ? '' : 'disabled'}>Elegir en mapa</button>
          </div>
        </div>
      `;
      if (expansionParties.length > 0) {
        html += `<div class="refugio-card"><div class="refugio-card-title" style="margin-bottom:4px;">Grupos en marcha (${expansionParties.length})</div>`;
        for (let i = 0; i < expansionParties.length; i++) {
          const ep = expansionParties[i];
          const dist = Math.round(Math.hypot(ep.tx - ep.x, ep.ty - ep.y));
          html += `<div class="refugio-card-meta">🚩 Rumbo a (${ep.gx >= 0 ? '+' : ''}${ep.gx},${ep.gy >= 0 ? '+' : ''}${ep.gy}) · ${ep.colonists.length} colonos · faltan ${dist} m</div>`;
        }
        html += `</div>`;
      }
      if (sites.length === 0) {
        html += `<div class="refugio-card is-warn">Aún no has descubierto ningún solar libre. Asigna trabajadores a <strong>Exploradores</strong> o pisa una baliza de niebla con tu mochila.</div>`;
      } else {
        for (let i = 0; i < sites.length; i++) {
          const s = sites[i].sec;
          const heading = sites[i].heading;
          const dist = Math.round(Math.hypot(s.cx - hub.cx, s.cy - hub.cy));
          html += `
            <div class="refugio-card">
              <div class="refugio-card-row">
                <div>
                  <div class="refugio-card-title">📍 ${s.siteName}</div>
                  <div class="refugio-card-meta">Anillo ${s.ring} · Riqueza +${s.ring * 22}% · Frío extra −${s.ring * 7}°C · Distancia ${dist} m</div>
                </div>
                <button type="button" class="refugio-btn-sm is-accent" data-action="send-party" data-key="${s.key}" ${!heading && canCost && enoughCol ? '' : 'disabled'}>${heading ? 'En camino' : 'Enviar grupo'}</button>
              </div>
            </div>
          `;
        }
      }
    } else if (panelTab === 'trade') {
      const needs = getHubDailyNeeds(hub);
      let totSurpUnits = 0;
      let totSurpCoins = 0;
      const expRows = EXPORT_ORDER.map((k) => {
        const info = RES_INFO[k];
        const qty = Math.floor(hub.stock[k] || 0);
        const keep = getExportReserve(hub, k, needs);
        const surp = Math.max(0, qty - keep);
        const dayUse = needs[k] || 0;
        if (surp > 0) {
          totSurpUnits += surp;
          totSurpCoins += surp * info.expVal;
        }
        return `<div class="refugio-stock-chip"><span><i class="refugio-stock-dot" style="background:${info.color}"></i>${info.short} <small style="color:#64748B;">${dayUse > 0 ? `${dayUse.toFixed(1)}/d` : 'fijo'}</small></span><strong class="tabular">${qty}/${keep}${surp > 0 ? ` <span style="color:#047857;">+${surp}</span>` : ''}</strong></div>`;
      }).join('');
      const extHqLvl = hub.hqs.export_hq ? hub.hqs.export_hq.level : 0;
      const impButtons = IMPORT_ORDER.map((k) => {
        const info = RES_INFO[k];
        const qty = Math.floor(hub.stock[k] || 0);
        const unitPrice = getImportPrice(k);
        const packQty = 2;
        const packCost = unitPrice * packQty;
        const ownSurpCoins = k !== 'imports' ? getExportSurplus(hub, k, needs) * (info.expVal || 0) : 0;
        const availExcl = Math.max(0, Math.round(totSurpCoins - ownSurpCoins));
        const canBuy = availExcl + Math.floor(coins) >= packCost;
        return `<button type="button" class="refugio-btn-sm is-ghost" style="display:flex;justify-content:space-between;align-items:center;gap:4px;width:100%;" data-action="import-res" data-kind="${k}" ${canBuy ? '' : 'disabled'}><span>+${packQty} ${info.short} <small style="color:#64748B;">(${qty})</small></span><strong class="tabular">${packCost}🪙</strong></button>`;
      }).join('');
      html += `
        <div class="refugio-card">
          <div class="refugio-card-row" style="margin-bottom:6px;">
            <div>
              <div class="refugio-card-title">⇄ Comercio Exterior · Reserva 2 meses (${EXPORT_RESERVE_DAYS}d)</div>
              <div class="refugio-card-meta">${extHqLvl > 0 ? `Sede Nv.${extHqLvl} activa: ` : 'Construye Comercio Exterior para automatizar: '}se reservan 60 días de cada recurso; el excedente (${totSurpUnits} uds. ≈ ${Math.round(totSurpCoins)}🪙) sirve para trueque o venta.</div>
            </div>
            <button type="button" class="refugio-btn-sm is-accent" data-action="export-hub" ${totSurpUnits > 0 || player.stack.length > 0 ? '' : 'disabled'}>📦 Exportar</button>
          </div>
          <div class="refugio-grid-2">${expRows}</div>
        </div>
        <div class="refugio-card">
          <div class="refugio-card-title" style="margin-bottom:3px;">↙ Importar / Negociar con el exterior</div>
          <div class="refugio-card-meta" style="margin-bottom:6px;">Se paga primero por <strong>trueque</strong> con excedentes (&gt;60d, ≈ ${Math.round(totSurpCoins)}🪙) y el resto en monedas (${Math.floor(coins)}🪙).</div>
          <div class="refugio-grid-3">${impButtons}</div>
        </div>
      `;
      const others = hubs.filter((h) => h.id !== hub.id);
      html += `<div class="refugio-card"><div class="refugio-card-title" style="margin-bottom:3px;">🔗 Red entre asentamientos (automática)</div>
        <div class="refugio-card-meta" style="margin-bottom:4px;">Almacenes cuyos radios se tocan (≤ ${getWarehouseRadius() * 2}px) comparten stock al <strong>instante</strong>. Los más lejanos se enlazan automáticamente con caravanas más lentas desde <strong>Comercio Exterior</strong>.</div>`;
      if (others.length === 0) {
        html += `<div class="refugio-card-meta">Funda un segundo núcleo en Expansión para activar intercambios automáticos.</div>`;
      } else {
        for (let i = 0; i < others.length; i++) {
          const o = others[i];
          const touching = areWarehousesTouching(hub, o);
          const distPx = Math.round(Math.hypot(hub.cx - o.cx, hub.cy - o.cy));
          const route = tradeRoutes.find((r) => (r.aId === hub.id && r.bId === o.id) || (r.aId === o.id && r.bId === hub.id));
          const statusHtml = touching
            ? `<span style="font-size:0.68rem;font-weight:800;color:#0284C7;">⚡ Instantáneo</span>`
            : (route
              ? `<span style="font-size:0.68rem;font-weight:800;color:#059669;">⇄ Caravana auto</span>`
              : `<span style="font-size:0.68rem;font-weight:700;color:#64748B;">Sin enlace</span>`);
          const subTxt = touching
            ? `Almacenes en contacto (${distPx}px) · equilibrio automático`
            : (route
              ? `Comercio Exterior (${distPx}px)${route.carrying && route.amount > 0 ? ` · lleva ${route.amount} ${RES_INFO[route.carrying].short}` : ''} · último: +${route.lastProfit || 0}🪙`
              : `A ${distPx}px · amplía radio del Almacén o construye Comercio Exterior`);
          html += `
            <div class="refugio-card-row" style="padding:5px 0;border-top:1px solid #e2e8f0;">
              <div>
                <div class="refugio-card-title" style="font-size:0.76rem;">${hub.name} ↔ ${o.name}</div>
                <div class="refugio-card-meta" style="margin:0;">${subTxt}</div>
              </div>
              ${statusHtml}
            </div>
          `;
        }
      }
      html += `</div>`;
    }

    ui.panelBody.innerHTML = html;
  }

  function openPanel(tab = 'summary', hubId = null) {
    if (phase === 'GAME_OVER' || phase === 'READY') return;
    pickingSite = false;
    if (ui.pickBanner) ui.pickBanner.classList.remove('is-show');
    if (hubId !== null && hubs[hubId]) {
      panelHubId = hubId;
    } else {
      const near = getNearestHub(player.x, player.y).hub;
      if (near) panelHubId = near.id;
    }
    panelTab = tab;
    keys.up = keys.down = keys.left = keys.right = false;
    stopJoystick();
    setPhase('PANEL');
    renderPanel();
  }

  function closePanel() {
    if (phase === 'PANEL') {
      setPhase('PLAYING');
      syncHUD();
    }
  }

  /* -------------------- HUD, fases y ciclo de vida -------------------- */
  function syncHUD() {
    const near = getNearestHub(player.x, player.y).hub || hubs[0];
    if (!near) return;
    const heat = Math.max(0, Math.min(100, Math.round(near.heat)));
    if (ui.heatFill) {
      ui.heatFill.style.width = `${heat}%`;
      ui.heatFill.classList.toggle('is-warn', heat >= 25 && heat < 50);
      ui.heatFill.classList.toggle('is-danger', heat < 25);
    }
    if (ui.heatVal) {
      ui.heatVal.textContent = `${heat}%`;
      ui.heatVal.classList.toggle('is-danger', heat < 25);
    }
    if (ui.coinsVal) ui.coinsVal.textContent = `${Math.floor(coins)}🪙`;
    if (ui.bagVal) ui.bagVal.textContent = `${player.stack.length}/${getBagCap()}`;
    const totPop = getTotalPop();
    const totCap = hubs.reduce((a, h) => a + getHubMaxPop(h), 0);
    const totMax = hubs.reduce((a, h) => a + getHubMaxPossiblePop(h), 0);
    const nearFree = getHubFreeCount(near.id);
    const totFree = people.reduce((a, p) => a + (!p.hqId ? 1 : 0), 0);
    if (ui.popVal) ui.popVal.textContent = `${totPop}/${totCap}`;
    if (ui.popWrap) ui.popWrap.classList.toggle('is-cap', totPop >= totMax);
    if (ui.freeVal) {
      ui.freeVal.textContent = hubs.length > 1 && nearFree !== totFree ? `${nearFree}/${totFree}` : String(nearFree);
    }
    if (ui.freeWrap) ui.freeWrap.classList.toggle('is-zero', nearFree === 0);
    if (ui.dayVal) ui.dayVal.textContent = `D${day} · ${String(Math.floor(dayTime)).padStart(2, '0')}h`;
    if (ui.tempVal) ui.tempVal.textContent = `${getHubTempC(near)}°C`;
    if (ui.hubsVal) ui.hubsVal.textContent = String(hubs.length);
    if (ui.miniCap) {
      ui.miniCap.textContent = pickingSite
        ? 'Toca solar verde'
        : `${near.name} (${hubs.length} núcl.)`;
    }
    if (ui.panelBtn) {
      const coldAlert = hubs.some((h) => h.heat < 28 || h.frozen);
      ui.panelBtn.classList.toggle('is-alert', coldAlert);
    }
    if (ui.invBar) {
      const nearPop = getHubPeople(near.id).length;
      const barKeys = ['wood', 'coal', 'food', 'pelt', 'iron', 'tools', 'steel', 'clothes'];
      ui.invBar.innerHTML = barKeys.map((k) => {
        const info = RES_INFO[k];
        const qty = Math.floor(near.stock[k] || 0);
        const low = (k === 'food' && qty <= nearPop) || ((k === 'wood' || k === 'coal') && (near.stock.coal || 0) < 2 && (near.stock.wood || 0) < 8);
        return `<span class="refugio-inv-item${low ? ' is-low' : ''}"><span class="refugio-inv-label"><i class="refugio-inv-dot" style="background:${info.color}"></i>${info.short}</span><strong>${qty}</strong></span>`;
      }).join('');
    }
  }

  function setPhase(next) {
    phase = next;
    if (ui.readyOverlay) ui.readyOverlay.classList.toggle('is-open', next === 'READY');
    if (ui.pauseOverlay) ui.pauseOverlay.classList.toggle('is-open', next === 'PAUSED');
    if (ui.panelOverlay) ui.panelOverlay.classList.toggle('is-open', next === 'PANEL');
    if (ui.endOverlay) ui.endOverlay.classList.toggle('is-open', next === 'GAME_OVER');
    if (ui.hint) ui.hint.classList.toggle('is-hidden', next !== 'PLAYING');
    if (ui.invBar) ui.invBar.classList.toggle('is-hidden', next !== 'PLAYING');
  }

  function syncMuteIcon() {
    if (!ui.soundBtn || !apiRef) return;
    const muted = apiRef.audio.isMuted();
    ui.soundBtn.innerHTML = muted ? ICONS.soundOff : ICONS.soundOn;
    ui.soundBtn.setAttribute('aria-label', muted ? 'Activar sonido' : 'Silenciar sonido');
  }

  function stopJoystick() {
    joy.active = false;
    joy.id = null;
    joy.dx = 0;
    joy.dy = 0;
  }

  function resizeCanvas() {
    if (!rootEl || !canvas) return;
    const rect = rootEl.getBoundingClientRect();
    vw = Math.max(320, Math.round(rect.width || window.innerWidth || 960));
    vh = Math.max(240, Math.round(rect.height || window.innerHeight || 640));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function startNewRun() {
    Storage.remove(SAVE_KEY);
    resetRun();
    lastTs = 0;
    setPhase('PLAYING');
    syncHUD();
    apiRef && apiRef.audio.play('start');
  }

  function continueSavedRun() {
    if (!loadSavedRun()) {
      resetRun();
    }
    setPhase('PLAYING');
    syncHUD();
    apiRef && apiRef.audio.play('start');
  }

  function togglePause(forcePause) {
    if (phase === 'READY' || phase === 'GAME_OVER') return;
    if (phase === 'PANEL') {
      closePanel();
      return;
    }
    const toPause = typeof forcePause === 'boolean' ? forcePause : phase === 'PLAYING';
    if (toPause) {
      keys.up = keys.down = keys.left = keys.right = false;
      stopJoystick();
      persistSave();
      setPhase('PAUSED');
    } else {
      lastTs = 0;
      setPhase('PLAYING');
    }
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    update(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  function tryPickSiteAtCanvas(clientX, clientY) {
    if (!pickingSite || !canvas) return false;
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const wx = sx - vw * 0.5 + camX;
    const wy = sy - vh * 0.5 + camY;
    const sites = getDiscoveredSites();
    let bestS = null;
    let bestD = Infinity;
    for (let i = 0; i < sites.length; i++) {
      if (sites[i].heading) continue;
      const sc = sites[i].sec;
      const d = Math.hypot(sc.cx - wx, sc.cy - wy);
      if (d < bestD) { bestD = d; bestS = sc; }
    }
    if (bestS && bestD < 130) {
      launchExpansionParty(pickOriginHubId, bestS.key);
      syncHUD();
      return true;
    }
    return false;
  }

  function init(container, api) {
    apiRef = api;
    best = loadBest();
    document.body.classList.add('in-game');
    const canResume = hasSavedGame();
    if (canResume) {
      if (!loadSavedRun()) resetRun();
    } else {
      resetRun();
    }

    rootEl = document.createElement('div');
    rootEl.className = 'refugio-root';
    const bestLabel = best.bestDay > 0
      ? `Récord: Día ${best.bestDay} · ${best.bestPop} hab. · ${best.bestHubs} núcl.`
      : (best.bestUpgrades > 0 ? `Récord previo: ${best.bestUpgrades} mejoras` : 'Sin récord todavía');

    rootEl.innerHTML = `
      <canvas class="refugio-canvas" aria-label="Mapa de Refugio"></canvas>

      <div class="refugio-chrome">
        <header class="refugio-hud">
          <div class="refugio-hud-group is-left">
            <button type="button" class="hud-btn" data-action="menu" aria-label="Volver al menú">
              ${ICONS.back}
              <span class="hide-mobile">Menú</span>
            </button>
            <button type="button" class="refugio-action-btn" data-action="open-panel" data-el="panelBtn" aria-label="Gestionar pueblo">
              Pueblo <span class="hide-mobile">(E)</span>
            </button>
          </div>

          <div class="refugio-bar tabular">
            <div class="refugio-heat-wrap" aria-label="Calor del núcleo">
              <span>🔥</span>
              <span class="refugio-heat-track"><span class="refugio-heat-fill" data-el="heatFill"></span></span>
              <span class="refugio-heat-val" data-el="heatVal">88%</span>
            </div>
            <span class="refugio-metric is-coins"><strong data-el="coinsVal">95🪙</strong></span>
            <span class="refugio-metric is-pop" data-el="popWrap">Hab. <strong data-el="popVal">4/10</strong></span>
            <span class="refugio-metric is-free" data-el="freeWrap" aria-label="Trabajadores libres" title="Trabajadores libres en el núcleo cercano">Lib. <strong data-el="freeVal">4</strong></span>
            <span class="refugio-metric">Bolsa <strong data-el="bagVal">0/8</strong></span>
            <span class="refugio-metric hide-mobile"><strong data-el="dayVal">D1 · 02h</strong></span>
            <span class="refugio-metric is-temp hide-mobile"><strong data-el="tempVal">-14°C</strong></span>
            <span class="refugio-metric hide-mobile">Núcl. <strong data-el="hubsVal">1</strong></span>
          </div>

          <div class="refugio-hud-group is-right">
            <button type="button" class="hud-btn icon-only" data-action="pause" aria-label="Pausar">${ICONS.pause}</button>
            <button type="button" class="hud-btn icon-only" data-action="sound" aria-label="Silenciar sonido"></button>
          </div>
        </header>

        <div class="refugio-subhud">
          <div class="refugio-inv-bar tabular is-hidden" data-el="invBar" aria-label="Inventario del almacén cercano"></div>

          <div class="refugio-banner-pick" data-el="pickBanner">
            <span>Toca un solar verde en el mapa o minimapa</span>
            <button type="button" class="refugio-btn-sm is-ghost" data-action="cancel-pick">Cancelar</button>
          </div>

          <div class="refugio-toast" data-el="toast" role="status" aria-live="polite"></div>
        </div>
      </div>

      <div class="refugio-minimap-wrap">
        <span class="refugio-minimap-cap" data-el="miniCap">Valle del Horno</span>
        <canvas class="refugio-minimap" width="142" height="142" aria-label="Minimapa del territorio"></canvas>
      </div>

      <div class="refugio-hint" data-el="hint">WASD/Arrastra para mover · Pisa solares para abrir o acelerar obras · E abre Pueblo · Toca un núcleo en el minimapa</div>

      <div class="game-modal-backdrop is-open" data-el="readyOverlay" role="dialog" aria-modal="true" aria-label="Refugio">
        <div class="game-modal refugio-intro-modal">
          <h2 style="margin:0 0 6px;">Refugio</h2>
          <p class="refugio-intro-desc">
            Economía circular invernal sin fin. Mantén vivo el <strong>Horno Central</strong>, gestiona turnos de <strong>8h trabajo · 8h consumo · 8h sueño</strong> y expande núcleos en el hielo.
          </p>
          <div class="refugio-legend">
            <div class="refugio-legend-item"><strong>Horno auto y reparto</strong>El horno se alimenta solo (combustible más abundante). Los libres reparten y construyen; si no recogen una sede, lleva su propio stock.</div>
            <div class="refugio-legend-item"><strong>10 sedes + Escuela</strong>La Escuela sube XP inicial (3/6/10) y el límite para ampliar sedes y campos.</div>
            <div class="refugio-legend-item"><strong>Comercio automático</strong>Almacenes que se tocan comparten al instante; los lejanos usan caravanas de Comercio Exterior (y trueque &gt;60d).</div>
            <div class="refugio-legend-item"><strong>Casas y exploradores</strong>Los inquilinos compran y llevan su combustible. Al pisar solares pagas solo de tu bolsa.</div>
          </div>
          <div style="font-size:0.74rem;color:var(--ink-muted);" class="tabular">${bestLabel}</div>
          <div class="pulso-modal-actions">
            ${canResume
              ? `<button type="button" class="btn-primary" data-action="continue-save">Continuar (Día ${day})</button>
                 <button type="button" class="btn-secondary" data-action="start-new">Nueva partida</button>`
              : `<button type="button" class="btn-primary" data-action="start-new">Empezar partida</button>`}
            <button type="button" class="btn-secondary" data-action="menu">Menú</button>
          </div>
        </div>
      </div>

      <div class="game-modal-backdrop" data-el="panelOverlay" role="dialog" aria-modal="true" aria-label="Gestión del pueblo">
        <div class="game-modal refugio-panel-modal">
          <div class="refugio-panel-head">
            <div>
              <h2 class="refugio-panel-title" data-el="panelTitle">Valle del Horno</h2>
              <div class="refugio-panel-sub tabular" data-el="panelSub"></div>
            </div>
            <button type="button" class="refugio-btn-sm is-ghost" data-action="close-panel">Cerrar</button>
          </div>
          <div class="refugio-hub-select" data-el="panelHubs"></div>
          <div class="refugio-tabs" data-el="panelTabs">
            <button type="button" class="refugio-tab is-active" data-action="panel-tab" data-tab="summary">Resumen</button>
            <button type="button" class="refugio-tab" data-action="panel-tab" data-tab="hqs">Sedes</button>
            <button type="button" class="refugio-tab" data-action="panel-tab" data-tab="fields">Campos</button>
            <button type="button" class="refugio-tab" data-action="panel-tab" data-tab="houses">Vivienda</button>
            <button type="button" class="refugio-tab" data-action="panel-tab" data-tab="expand">Expansión</button>
            <button type="button" class="refugio-tab" data-action="panel-tab" data-tab="trade">Comercio</button>
          </div>
          <div class="refugio-panel-stock tabular" data-el="panelStock"></div>
          <div class="refugio-panel-body" data-el="panelBody"></div>
        </div>
      </div>

      <div class="game-modal-backdrop" data-el="pauseOverlay" role="dialog" aria-modal="true" aria-label="Pausa">
        <div class="game-modal" style="text-align:center;">
          <h2 style="margin:0 0 8px;">Pausa</h2>
          <p style="margin:0 0 14px;font-size:0.86rem;color:var(--ink-secondary);">Progreso guardado automáticamente en este dispositivo.</p>
          <div class="pulso-modal-actions">
            <button type="button" class="btn-primary" data-action="resume">Continuar</button>
            <button type="button" class="btn-secondary" data-action="start-new">Reiniciar</button>
            <button type="button" class="btn-secondary" data-action="menu">Menú</button>
          </div>
        </div>
      </div>

      <div class="game-modal-backdrop" data-el="endOverlay" role="dialog" aria-modal="true" aria-label="Fin de partida">
        <div class="game-modal" style="text-align:center;">
          <h2 style="margin:0 0 6px;">El Horno se apagó</h2>
          <p data-el="endDesc" style="margin:0 0 12px;font-size:0.86rem;color:var(--ink-secondary);"></p>
          <div class="pulso-stats-row tabular" style="grid-template-columns:repeat(2,1fr);">
            <div class="pulso-stat-box"><span class="pulso-stat-label">Supervivencia</span><span class="pulso-stat-val" data-el="endDay">Día 1</span></div>
            <div class="pulso-stat-box"><span class="pulso-stat-label">Habitantes</span><span class="pulso-stat-val" data-el="endPop">0</span></div>
            <div class="pulso-stat-box"><span class="pulso-stat-label">Núcleos</span><span class="pulso-stat-val" data-el="endHubs">1</span></div>
            <div class="pulso-stat-box"><span class="pulso-stat-label">Mejor récord</span><span class="pulso-stat-val" data-el="endBest">-</span></div>
          </div>
          <div class="pulso-modal-actions">
            <button type="button" class="btn-primary" data-action="start-new">Nueva partida</button>
            <button type="button" class="btn-secondary" data-action="menu">Menú</button>
          </div>
        </div>
      </div>
    `;
    container.appendChild(rootEl);

    canvas = rootEl.querySelector('.refugio-canvas');
    ctx = canvas.getContext('2d');
    miniCanvas = rootEl.querySelector('.refugio-minimap');
    miniCtx = miniCanvas ? miniCanvas.getContext('2d') : null;

    const q = (sel) => rootEl.querySelector(`[data-el="${sel}"]`);
    ui = {
      heatFill: q('heatFill'),
      heatVal: q('heatVal'),
      coinsVal: q('coinsVal'),
      popVal: q('popVal'),
      popWrap: q('popWrap'),
      freeVal: q('freeVal'),
      freeWrap: q('freeWrap'),
      bagVal: q('bagVal'),
      dayVal: q('dayVal'),
      tempVal: q('tempVal'),
      hubsVal: q('hubsVal'),
      panelBtn: q('panelBtn'),
      invBar: q('invBar'),
      toast: q('toast'),
      pickBanner: q('pickBanner'),
      miniCap: q('miniCap'),
      hint: q('hint'),
      readyOverlay: q('readyOverlay'),
      panelOverlay: q('panelOverlay'),
      pauseOverlay: q('pauseOverlay'),
      endOverlay: q('endOverlay'),
      panelTitle: q('panelTitle'),
      panelSub: q('panelSub'),
      panelHubs: q('panelHubs'),
      panelTabs: q('panelTabs'),
      panelStock: q('panelStock'),
      panelBody: q('panelBody'),
      endDesc: q('endDesc'),
      endDay: q('endDay'),
      endPop: q('endPop'),
      endHubs: q('endHubs'),
      endBest: q('endBest'),
      soundBtn: rootEl.querySelector('[data-action="sound"]')
    };

    syncMuteIcon();
    unsubMute = apiRef.audio.onMuteChange(syncMuteIcon);
    resizeCanvas();
    setPhase('READY');
    syncHUD();

    let tapStartX = 0;
    let tapStartY = 0;

    bound.click = (ev) => {
      const btn = ev.target.closest('[data-action]');
      if (!btn) {
        if (ev.target === ui.panelOverlay && phase === 'PANEL') {
          closePanel();
        }
        return;
      }
      const act = btn.getAttribute('data-action');
      if (act === 'menu') {
        if (phase === 'PLAYING' || phase === 'PAUSED' || phase === 'PANEL') persistSave();
        apiRef.goToMenu();
      } else if (act === 'sound') {
        apiRef.audio.toggleMute();
      } else if (act === 'pause') {
        togglePause();
      } else if (act === 'resume') {
        togglePause(false);
      } else if (act === 'start-new') {
        startNewRun();
      } else if (act === 'continue-save') {
        continueSavedRun();
      } else if (act === 'open-panel') {
        openPanel('summary');
      } else if (act === 'close-panel') {
        closePanel();
      } else if (act === 'panel-hub') {
        panelHubId = Number(btn.getAttribute('data-hub')) || 0;
        renderPanel();
      } else if (act === 'panel-tab') {
        panelTab = btn.getAttribute('data-tab') || 'summary';
        renderPanel();
      } else if (act === 'stoke-hub') {
        manualStokeFromWarehouse(panelHubId);
        renderPanel();
        syncHUD();
      } else if (act === 'export-hub') {
        manualExportSurplus(panelHubId);
        renderPanel();
        syncHUD();
      } else if (act === 'import-res') {
        manualImportResource(panelHubId, btn.getAttribute('data-kind'), 2);
        renderPanel();
        syncHUD();
      } else if (act === 'travel-hub') {
        fastTravelToHub(panelHubId);
        closePanel();
      } else if (act === 'load-bag') {
        loadBackpackFromWarehouse(panelHubId, btn.getAttribute('data-kind'), 4);
        renderPanel();
        syncHUD();
      } else if (act === 'buy-player') {
        buyPlayerUpgrade(btn.getAttribute('data-upg'));
        renderPanel();
        syncHUD();
      } else if (act === 'toggle-ot') {
        const th = hubs[panelHubId];
        if (th) {
          th.allowOvertime = !(th.allowOvertime !== false);
          apiRef && apiRef.audio.play('click');
          renderPanel();
        }
      } else if (act === 'hq-upg') {
        upgradeHq(panelHubId, btn.getAttribute('data-hq'), false);
        renderPanel();
        syncHUD();
      } else if (act === 'hq-add') {
        assignWorker(panelHubId, btn.getAttribute('data-hq'));
        renderPanel();
        syncHUD();
      } else if (act === 'hq-rem') {
        unassignWorker(panelHubId, btn.getAttribute('data-hq'));
        renderPanel();
        syncHUD();
      } else if (act === 'field-upg') {
        upgradeField(panelHubId, btn.getAttribute('data-key'), false);
        renderPanel();
        syncHUD();
      } else if (act === 'house-upg') {
        upgradeHouse(panelHubId, Number(btn.getAttribute('data-hidx')) || 0, false);
        renderPanel();
        syncHUD();
      } else if (act === 'send-party') {
        if (launchExpansionParty(panelHubId, btn.getAttribute('data-key'))) {
          renderPanel();
          syncHUD();
        }
      } else if (act === 'pick-site-map') {
        pickOriginHubId = panelHubId;
        pickingSite = true;
        closePanel();
        if (ui.pickBanner) ui.pickBanner.classList.add('is-show');
        syncHUD();
      } else if (act === 'cancel-pick') {
        pickingSite = false;
        if (ui.pickBanner) ui.pickBanner.classList.remove('is-show');
        syncHUD();
      }
    };

    bound.miniClick = (ev) => {
      ev.stopPropagation();
      handleMinimapClick(ev.clientX, ev.clientY);
    };

    const startJoyAt = (id, clientX, clientY) => {
      if (phase !== 'PLAYING') return;
      const rect = canvas.getBoundingClientRect();
      tapStartX = clientX;
      tapStartY = clientY;
      joy.active = true;
      joy.id = id;
      joy.ox = clientX - rect.left;
      joy.oy = clientY - rect.top;
      joy.cx = joy.ox;
      joy.cy = joy.oy;
      joy.dx = 0;
      joy.dy = 0;
    };

    const moveJoyTo = (clientX, clientY) => {
      if (!joy.active) return;
      const rect = canvas.getBoundingClientRect();
      const rx = clientX - rect.left - joy.ox;
      const ry = clientY - rect.top - joy.oy;
      const d = Math.hypot(rx, ry);
      const clamped = Math.min(d, joy.maxR);
      const ang = d > 0.001 ? Math.atan2(ry, rx) : 0;
      joy.cx = joy.ox + Math.cos(ang) * clamped;
      joy.cy = joy.oy + Math.sin(ang) * clamped;
      joy.dx = d > 4 ? (Math.cos(ang) * clamped) / joy.maxR : 0;
      joy.dy = d > 4 ? (Math.sin(ang) * clamped) / joy.maxR : 0;
    };

    const endJoyAt = (clientX, clientY) => {
      if (!joy.active) return;
      const dist = Math.hypot(clientX - tapStartX, clientY - tapStartY);
      stopJoystick();
      if (pickingSite && dist < 14) {
        tryPickSiteAtCanvas(clientX, clientY);
      }
    };

    bound.pDown = (ev) => {
      if (ev.button !== undefined && ev.button !== 0) return;
      if (canvas.setPointerCapture && ev.pointerId !== undefined) {
        try { canvas.setPointerCapture(ev.pointerId); } catch {}
      }
      startJoyAt(ev.pointerId !== undefined ? ev.pointerId : 'mouse', ev.clientX, ev.clientY);
    };
    bound.pMove = (ev) => {
      if (!joy.active) return;
      const id = ev.pointerId !== undefined ? ev.pointerId : 'mouse';
      if (joy.id !== id) return;
      moveJoyTo(ev.clientX, ev.clientY);
    };
    bound.pUp = (ev) => {
      if (!joy.active) return;
      const id = ev.pointerId !== undefined ? ev.pointerId : 'mouse';
      if (joy.id !== id) return;
      endJoyAt(ev.clientX, ev.clientY);
    };
    bound.tStart = (ev) => {
      if (ev.changedTouches && ev.changedTouches.length) {
        ev.preventDefault();
        const t = ev.changedTouches[0];
        startJoyAt(t.identifier, t.clientX, t.clientY);
      }
    };
    bound.tMove = (ev) => {
      if (!joy.active || !ev.touches) return;
      for (let i = 0; i < ev.touches.length; i++) {
        if (ev.touches[i].identifier === joy.id) {
          ev.preventDefault();
          moveJoyTo(ev.touches[i].clientX, ev.touches[i].clientY);
          break;
        }
      }
    };
    bound.tEnd = (ev) => {
      if (!joy.active || !ev.changedTouches) return;
      for (let i = 0; i < ev.changedTouches.length; i++) {
        if (ev.changedTouches[i].identifier === joy.id) {
          ev.preventDefault();
          endJoyAt(ev.changedTouches[i].clientX, ev.changedTouches[i].clientY);
          break;
        }
      }
    };

    bound.keydown = (ev) => {
      const k = ev.key.toLowerCase();
      if (k === 'm') { apiRef.audio.toggleMute(); return; }
      if (k === 'escape') {
        if (pickingSite) {
          pickingSite = false;
          if (ui.pickBanner) ui.pickBanner.classList.remove('is-show');
          syncHUD();
        } else if (phase === 'PANEL') {
          closePanel();
        } else if (phase === 'PLAYING' || phase === 'PAUSED') {
          togglePause();
        }
        return;
      }
      if (k === 'p' && (phase === 'PLAYING' || phase === 'PAUSED')) {
        togglePause();
        return;
      }
      if ((k === 'e' || k === 'tab') && (phase === 'PLAYING' || phase === 'PANEL')) {
        ev.preventDefault();
        if (phase === 'PANEL') closePanel();
        else openPanel(panelTab);
        return;
      }
      if ((k === 'enter' || k === ' ') && phase === 'READY') {
        ev.preventDefault();
        if (hasSavedGame()) continueSavedRun();
        else startNewRun();
        return;
      }
      if ((k === 'enter' || k === ' ') && phase === 'GAME_OVER') {
        ev.preventDefault();
        startNewRun();
        return;
      }
      if (phase !== 'PLAYING') return;
      if (k === 'arrowup' || k === 'w') { ev.preventDefault(); keys.up = true; }
      else if (k === 'arrowdown' || k === 's') { ev.preventDefault(); keys.down = true; }
      else if (k === 'arrowleft' || k === 'a') { ev.preventDefault(); keys.left = true; }
      else if (k === 'arrowright' || k === 'd') { ev.preventDefault(); keys.right = true; }
    };
    bound.keyup = (ev) => {
      const k = ev.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') keys.up = false;
      else if (k === 'arrowdown' || k === 's') keys.down = false;
      else if (k === 'arrowleft' || k === 'a') keys.left = false;
      else if (k === 'arrowright' || k === 'd') keys.right = false;
    };
    bound.blur = () => {
      keys.up = keys.down = keys.left = keys.right = false;
      stopJoystick();
    };
    bound.resize = () => resizeCanvas();
    bound.vis = () => {
      if (document.hidden && phase === 'PLAYING') {
        keys.up = keys.down = keys.left = keys.right = false;
        stopJoystick();
        togglePause(true);
      }
    };

    rootEl.addEventListener('click', bound.click);
    if (miniCanvas) miniCanvas.addEventListener('click', bound.miniClick);
    if (window.PointerEvent) {
      canvas.addEventListener('pointerdown', bound.pDown);
      canvas.addEventListener('pointermove', bound.pMove);
      canvas.addEventListener('pointerup', bound.pUp);
      canvas.addEventListener('pointercancel', bound.pUp);
    } else {
      canvas.addEventListener('touchstart', bound.tStart, { passive: false });
      canvas.addEventListener('touchmove', bound.tMove, { passive: false });
      canvas.addEventListener('touchend', bound.tEnd, { passive: false });
      canvas.addEventListener('touchcancel', bound.tEnd, { passive: false });
      canvas.addEventListener('mousedown', bound.pDown);
      window.addEventListener('mousemove', bound.pMove);
      window.addEventListener('mouseup', bound.pUp);
    }
    window.addEventListener('keydown', bound.keydown);
    window.addEventListener('keyup', bound.keyup);
    window.addEventListener('blur', bound.blur);
    window.addEventListener('resize', bound.resize);
    document.addEventListener('visibilitychange', bound.vis);

    lastTs = 0;
    rafId = requestAnimationFrame(loop);
  }

  function destroy() {
    if (phase === 'PLAYING' || phase === 'PAUSED' || phase === 'PANEL') {
      persistSave();
    }
    cancelAnimationFrame(rafId);
    rafId = 0;
    keys.up = keys.down = keys.left = keys.right = false;
    stopJoystick();
    pickingSite = false;
    document.body.classList.remove('in-game');
    if (unsubMute) { unsubMute(); unsubMute = null; }
    if (rootEl) rootEl.removeEventListener('click', bound.click);
    if (miniCanvas) miniCanvas.removeEventListener('click', bound.miniClick);
    if (canvas) {
      canvas.removeEventListener('pointerdown', bound.pDown);
      canvas.removeEventListener('pointermove', bound.pMove);
      canvas.removeEventListener('pointerup', bound.pUp);
      canvas.removeEventListener('pointercancel', bound.pUp);
      canvas.removeEventListener('touchstart', bound.tStart);
      canvas.removeEventListener('touchmove', bound.tMove);
      canvas.removeEventListener('touchend', bound.tEnd);
      canvas.removeEventListener('touchcancel', bound.tEnd);
      canvas.removeEventListener('mousedown', bound.pDown);
    }
    window.removeEventListener('mousemove', bound.pMove);
    window.removeEventListener('mouseup', bound.pUp);
    window.removeEventListener('keydown', bound.keydown);
    window.removeEventListener('keyup', bound.keyup);
    window.removeEventListener('blur', bound.blur);
    window.removeEventListener('resize', bound.resize);
    document.removeEventListener('visibilitychange', bound.vis);
    if (rootEl && rootEl.parentNode) rootEl.parentNode.removeChild(rootEl);
    rootEl = null;
    canvas = null;
    ctx = null;
    miniCanvas = null;
    miniCtx = null;
    ui = {};
  }

  return { init, destroy };
}
