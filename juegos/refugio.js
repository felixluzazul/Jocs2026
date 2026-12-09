"use strict";

/* ===================================================================
   JUEGO 7: REFUGIO (Idle arcade de supervivencia invernal cenital)
   =================================================================== */

function createRefugioGame() {
  const BEST_KEY = 'trazo_arcade_refugio_best';
  const SAVE_KEY = 'trazo_arcade_refugio_save_v2';
  const TWO_PI = Math.PI * 2;
  const SECTOR_SIZE = 760;
  const COAST_MAX_GY = 0; // Límite sur costero: el mar polar ocupa gy > 0 y el mapa crece al Norte, Oeste y Este
  const COAST_Y = 308; // Línea de costa media dentro de la fila gy = 0 (al sur de Muelles de carga)
  const PLAYER_COAST_LIMIT_Y = COAST_Y - 14;
  const EXTREME_COLD_C = -50; // Base sin equipo: por debajo de -50 °C (o con ventisca) no se pueden recoger recursos
  const CAMP_SAFE_RADIUS = 315; // Radio abrigado del campamento alrededor del núcleo
  const DAY_SEC = 48; // 1 día = 48 s (16 s trabajo · 16 s consumo · 16 s sueño)
  const MAX_XP = 25;
  const SAVINGS_GOAL = 500; // Bolsa objetivo (🪙) para completar la estancia (~10 años = 240 días de media)
  // Curva con desaceleración logarítmica: cada nivel de XP requiere más entregas (1→2: 4 entr., 10→11: 17 entr., 20→21: 40 entr.)
  const XP_DELIV_TABLE = [0];
  for (let _l = 0; _l < MAX_XP; _l++) {
    XP_DELIV_TABLE.push(XP_DELIV_TABLE[_l] + Math.round(3 + _l * 0.9 + _l * _l * 0.05));
  }
  const HQ_XP_CAPS = [0, 9, 19, 25];
  const HQ_WORKER_CAPS = [0, 1, 2, 3];
  const SCHOOL_XP_CAPS = [0, 3, 6, 10]; // XP inicial que aporta Escuela (Nv.1..3)
  const WORK_TICKS = [2.0, 4.0, 6.0, 7.8]; // 4 entregas visibles por turno de 8h
  const BUILDER_DAY_WAGE = 7; // 7🪙 por jornada de 8h (cubre comida y abrigo sin ahorro)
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
    clothes: 9, // cada 3 días (2d en invierno polar)
    leisure: 3,
    beer: 3,
    coffee: 3,
    spices: 2
  };
  const EXCLUSIVE_IMPORTS = ['beer', 'coffee', 'spices'];

  // 12 recursos de almacén + fish/meat crudos que se convierten en food al depositar
  const STOCK_KEYS = ['wood', 'coal', 'iron', 'pelt', 'food', 'clothes', 'tools', 'steel', 'leisure', 'beer', 'coffee', 'spices'];
  const RES_INFO = {
    wood:    { label: 'Madera',    short: 'Mad.', color: '#92400E', light: '#D97706', dark: '#5C2606', expVal: 2.0, heat: 7,  carry: true },
    fish:    { label: 'Pescado',   short: 'Pesc.',color: '#0284C7', light: '#7DD3FC', dark: '#075985', expVal: 2.5, heat: 0,  carry: true, toFood: 1 },
    coal:    { label: 'Carbón',    short: 'Carb.',color: '#1E293B', light: '#64748B', dark: '#0F172A', expVal: 4.5, heat: 13, carry: true },
    meat:    { label: 'Carne',     short: 'Carne',color: '#DC2626', light: '#FCA5A5', dark: '#991B1B', expVal: 5.0, heat: 0,  carry: true, toFood: 2 },
    pelt:    { label: 'Piel',      short: 'Piel', color: '#A16207', light: '#FDE047', dark: '#713F12', expVal: 5.5, heat: 0,  carry: true },
    iron:    { label: 'Hierro',    short: 'Hier.',color: '#475569', light: '#CBD5E1', dark: '#1E293B', expVal: 5.5, heat: 0,  carry: true },
    food:    { label: 'Comida',    short: 'Com.', color: '#059669', light: '#6EE7B7', dark: '#065F46', expVal: 2.5, heat: 0,  carry: true },
    clothes: { label: 'Trajes',    short: 'Traj.',color: '#7C3AED', light: '#C4B5FD', dark: '#5B21B6', expVal: 7.5, heat: 0,  carry: false },
    tools:   { label: 'Herram.',   short: 'Herr.',color: '#EA580C', light: '#FDBA74', dark: '#9A3412', expVal: 12.0,heat: 0,  carry: true },
    steel:   { label: 'Acero',     short: 'Acer.',color: '#0F766E', light: '#5EEAD4', dark: '#115E59', expVal: 18.0,heat: 0,  carry: true },
    leisure: { label: 'Ocio',      short: 'Ocio', color: '#DB2777', light: '#F9A8D4', dark: '#9D174D', expVal: 1.5, heat: 0,  carry: false },
    beer:    { label: 'Cerveza',   short: 'Cerv.',color: '#D97706', light: '#FDE68A', dark: '#92400E', expVal: 0,   heat: 0,  carry: false, importPrice: 2, exclusive: true },
    coffee:  { label: 'Café',      short: 'Café', color: '#78350F', light: '#D6B89C', dark: '#451A03', expVal: 0,   heat: 0,  carry: false, importPrice: 2, exclusive: true },
    spices:  { label: 'Especias',  short: 'Esp.', color: '#BE123C', light: '#FDA4AF', dark: '#881337', expVal: 0,   heat: 0,  carry: false, importPrice: 2, exclusive: true }
  };

  // Reserva mínima de exportación: 8d para básicos de supervivencia · 4d para bienes manufacturados
  const EXPORT_RESERVE_DAYS = 8;
  const EXPORT_RESERVE_GOODS_DAYS = 4;
  const BASIC_RESERVE_KEYS = { food: true, wood: true, coal: true };
  const EXPORT_ORDER = ['steel', 'tools', 'clothes', 'iron', 'coal', 'pelt', 'food', 'wood', 'leisure'];
  const IMPORT_ORDER = ['food', 'coal', 'wood', 'clothes', 'iron', 'pelt', 'tools', 'steel', 'beer', 'coffee', 'spices'];
  // Exploración más pausada y escalada por distancia al núcleo (d=1 -> 15%/d ≈ 6,7d; d=2 -> 5,9%/d ≈ 17d)
  const SCOUT_BASE_EXP_DAY = 15;
  const SCOUT_DIST_EXP = 1.35;

  // Ciclo anual polar (24 días/año): emigrantes llegan sobre todo en el deshielo y verano corto; en invierno los pasos se cierran
  const YEAR_DAYS = 24;
  const SEASONS = [
    { id: 'thaw',   name: 'Deshielo',       icon: '🌤', start: 1,  end: 5,  tempDelta: 4,   immigMult: 0.55, color: '#0284c7', note: 'rutas abriéndose',
      toast: '🌤 Deshielo: se abren los pasos para emigrantes' },
    { id: 'summer', name: 'Verano corto',   icon: '☀',  start: 6,  end: 10, tempDelta: 8,   immigMult: 1.0,  color: '#059669', note: 'temporada alta de llegadas',
      toast: '☀ Verano corto: época principal de emigrantes' },
    { id: 'autumn', name: 'Otoño helado',   icon: '🍂', start: 11, end: 14, tempDelta: -2,  immigMult: 0.35, color: '#b45309', note: 'llegadas raras',
      toast: '🍂 Otoño helado: los pasos empiezan a cerrarse' },
    { id: 'winter', name: 'Invierno polar', icon: '❄',  start: 15, end: 24, tempDelta: -9,  immigMult: 0,    color: '#475569', note: 'pasos cerrados',
      toast: '❄ Invierno polar: pasos cerrados y hielos en pesca/ganadería' }
  ];

  // Vivienda: 3 niveles con coste en materiales + horas de obra (0🪙 directas; alquiler circular y combustible doméstico)
  const HOUSE_LEVELS = [
    null,
    { name: 'Cabaña',     cap: 4,  rent: 4,  maintCoins: 0,  maintRes: {}, heatDisc: 0.0, cost: { wood: 12 }, workHours: 24, color: '#B45309' },
    { name: 'Aislada',    cap: 7,  rent: 6,  maintCoins: 0,  maintRes: {}, heatDisc: 0.3, cost: { wood: 16, coal: 6, tools: 2 }, workHours: 72, color: '#0369A1' },
    { name: 'Térmica',    cap: 10, rent: 8,  maintCoins: 0,  maintRes: {}, heatDisc: 0.5, cost: { wood: 20, tools: 4, steel: 4 }, workHours: 144, color: '#0F766E' }
  ];

  const HOUSE_OFFSETS = [
    { dx: -150, dy: 96 },
    { dx: 0,    dy: 145 },
    { dx: 150,  dy: 96 }
  ];

  // 11 sedes de trabajo (Nv.1: 1 trab/XP9 · Nv.2: 2 trab/XP19 · Nv.3: 3 trab/XP25)
  // Coste solo en materiales + horas de obra (mín. 3–5d en Nv.1, 4–12d en Nv.2 y 5–21d en Nv.3)
  // schoolReq: nivel mínimo de Escuela (arquitecto) para cada nivel [null, Nv.1, Nv.2, Nv.3]
  const HQ_DEFS = [
    { id: 'wood_hq',   name: 'Tala',          short: 'Tala',  glyph: '🌲', color: '#92400E', dx: -235, dy: -125, role: 'Trae madera del bosque',
      recipe: '→ 8,5 Mad./día (+25% con bosque)', gatherBiomes: ['forest'], gatherRes: 'wood',
      schoolReq: [null, 0, 1, 2],
      workHours: [0, 24, 64, 120],
      costs: [null, { wood: 8 }, { wood: 12, tools: 1 }, { wood: 18, tools: 3, steel: 2 }] },
    { id: 'fish_hq',   name: 'Pesca',         short: 'Pesca', glyph: '🐟', color: '#0284C7', dx: 235,  dy: -125, role: 'Trae pescado (comida) y pieles · cierra por hielo ≤ −40°C',
      recipe: 'Nv.1: ~10 hab. + 1,8 Piel · Nv.3: ~125% pob. máx. (cierre invernal)', gatherBiomes: ['lake', 'fjord'], gatherRes: 'fish',
      schoolReq: [null, 0, 1, 2],
      workHours: [0, 24, 64, 120],
      costs: [null, { wood: 10 }, { wood: 12, tools: 1 }, { wood: 18, tools: 3, steel: 2 }] },
    { id: 'mine_hq',   name: 'Mina',          short: 'Mina',  glyph: '⛏', color: '#334155', dx: -124, dy: -226, role: 'Extrae carbón, hierro y pepitas de oro',
      recipe: '→ 5,4 Carb. + 3,8 Hier. + ~3,6🪙 oro/día (+35% veta)', gatherBiomes: ['coal', 'iron'], gatherRes: 'coal',
      schoolReq: [null, 0, 1, 3],
      workHours: [0, 32, 80, 144],
      costs: [null, { wood: 14 }, { wood: 16, tools: 2 }, { wood: 20, tools: 4, steel: 3 }] },
    { id: 'ranch_hq',  name: 'Ganadería',     short: 'Ganad.',glyph: '🐄', color: '#B91C1C', dx: -275, dy: 25,   role: 'Produce carne y piel · cierra por helada ≤ −38°C',
      recipe: 'Nv.1: ~10 hab. + 3,4 Piel · Nv.3: ~125% pob. máx. (cierre invernal)', gatherBiomes: ['hunt'], gatherRes: 'meat',
      schoolReq: [null, 0, 1, 3],
      workHours: [0, 32, 80, 144],
      costs: [null, { wood: 16 }, { wood: 16, tools: 2 }, { wood: 20, tools: 4, steel: 3 }] },
    { id: 'tailor_hq', name: 'Sastrería',     short: 'Sastr.',glyph: '🧥', color: '#7C3AED', dx: 275,  dy: 25,   role: 'Piel → Trajes de abrigo',
      recipe: '1 Piel → 1,5 Traj. · Nv.1: 10 hab. · Nv.3: 150% máx.',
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
    { id: 'chapel_hq', name: 'Capilla',       short: 'Capilla',glyph: '⛪', color: '#6D28D9', dx: 0,    dy: -256, role: 'Fe y comunidad · moral, atractivo y arraigo',
      recipe: 'Nv.1 Capilla (−10% marcha) · Nv.2 Parroquia (−20%) · Nv.3 Iglesia (−30%)',
      schoolReq: [null, 0, 1, 2],
      workHours: [0, 32, 80, 144],
      costs: [null, { wood: 14 }, { wood: 18, tools: 2 }, { wood: 24, tools: 3, steel: 2 }] },
    { id: 'export_hq', name: 'Muelles de carga', short: 'Muelles', glyph: '⚓', color: '#0369A1', dx: 78, dy: 248, role: 'Puerto costero · único punto exterior',
      recipe: 'Trueque (>60d bás./25d bien.) → Cerv., Café, Esp.',
      schoolReq: [null, 0, 1, 2],
      workHours: [0, 24, 72, 144],
      costs: [null, { wood: 12 }, { wood: 16, tools: 2 }, { wood: 20, tools: 3, steel: 3 }] },
    { id: 'scout_hq',  name: 'Exploradores',  short: 'Expl.', glyph: '🧭', color: '#0891B2', dx: 124,  dy: -226, role: 'Caza menor + revela mapa',
      recipe: '→ ~2,0 Com. + 1,2 Piel/día · niebla 15%/d (más lento lejos)',
      schoolReq: [null, 0, 1, 2],
      workHours: [0, 24, 72, 144],
      costs: [null, { wood: 12 }, { wood: 16, tools: 2 }, { wood: 20, tools: 3, steel: 3 }] }
  ];
  const HQ_MAP = {};
  for (let i = 0; i < HQ_DEFS.length; i++) HQ_MAP[HQ_DEFS[i].id] = HQ_DEFS[i];

  function getHqDisplay(def, hub, lvl = null) {
    if (!def) return { name: '', short: '', glyph: '', color: '#334155', role: '', recipe: '' };
    const curLvl = lvl !== null ? lvl : ((hub && hub.hqs && hub.hqs[def.id] && hub.hqs[def.id].level) || 0);
    if (def.id === 'export_hq') {
      if (hub && !hub.isMain) {
        return {
          name: 'Trineos de perros',
          short: 'Trineos',
          glyph: '🛷',
          color: '#059669',
          role: 'Mensajería y carga con el depósito central',
          recipe: 'Envía excedentes al campo base y trae suministros e importados'
        };
      }
      return {
        name: 'Muelles de carga',
        short: 'Muelles',
        glyph: '⚓',
        color: '#0369A1',
        role: 'Puerto costero · único punto exterior',
        recipe: 'Trueque (>60d bás./25d bien.) → Cerv., Café, Esp.'
      };
    }
    if (def.id === 'chapel_hq') {
      const name = curLvl === 0 ? 'Capilla → Iglesia' : (curLvl === 1 ? 'Capilla' : (curLvl === 2 ? 'Parroquia' : 'Iglesia'));
      const short = curLvl <= 1 ? 'Capilla' : (curLvl === 2 ? 'Parroq.' : 'Iglesia');
      return {
        name,
        short,
        glyph: def.glyph,
        color: def.color,
        role: def.role,
        recipe: def.recipe
      };
    }
    return def;
  }

  // Mejoras de campos de explotación (sectores explorados adyacentes) — 0🪙 directas, obra por salarios
  const FIELD_UPGS = [
    null,
    { name: 'Acondicionado', bonus: 0.25, regen: 1.3,  extraDrop: 0, schoolReq: 0, workHours: 24, cost: { wood: 16 } },
    { name: 'Mecanizado',    bonus: 0.55, regen: 1.65, extraDrop: 1, schoolReq: 1, workHours: 56, cost: { wood: 22, coal: 6, tools: 2 } },
    { name: 'Intensivo',     bonus: 0.90, regen: 2.1,  extraDrop: 1, schoolReq: 2, workHours: 96, cost: { wood: 28, tools: 4, steel: 2 } }
  ];

  const SCHOOL_ARCH_INFO = [
    'Sin Escuela: básicas, Capilla y Muelles/Trineos Nv.1 · talleres bloqueados',
    'Arquitecto I: básicas, Parroquia y Muelles/Trineos Nv.2 · talleres Nv.1',
    'Arquitecto II: Tala/Pesca/Iglesia/Muelles/Expl. Nv.3 · talleres Nv.2',
    'Maestro Arquitecto: todas las sedes y campos hasta Nv.3'
  ];

  // Equipo del líder:
  // - Carga: empieza con Mochila (cap 8, peso -24%) → Trineo I (cap 20, -10%, -16% frío) → Trineo II (cap 36, 0% peso, -30% frío)
  // - Movilidad: empieza con Botas (215) → Perros I (1 perro, 270, -14% frío) → Perros II (2 perros, 325, -28% frío) → Perros III (3 perros, 385, -40% frío)
  const PLAYER_UPGS = {
    bag: [
      { name: 'Mochila', short: 'Moch.', cap: 8, slow: 0.24, coldResist: 0, coldShift: 0 },
      { name: 'Trineo I', short: 'Trin. I', label: 'Trineo I (20 · −16% frío)', cost: { wood: 16, pelt: 4 }, cap: 20, slow: 0.10, coldResist: 0.16, coldShift: 5 },
      { name: 'Trineo II', short: 'Trin. II', label: 'Trineo II (36 · −30% frío)', cost: { wood: 26, pelt: 8, tools: 2, steel: 1 }, cap: 36, slow: 0, coldResist: 0.30, coldShift: 10 }
    ],
    boots: [
      { name: 'Botas', short: 'Botas', sp: 215, dogs: 0, coldResist: 0, coldShift: 0 },
      { name: 'Perros I', short: 'Perros I', label: 'Perros I (+26% vel · −14% frío)', cost: { pelt: 4, food: 8, wood: 6 }, sp: 270, dogs: 1, coldResist: 0.14, coldShift: 4 },
      { name: 'Perros II', short: 'Perros II', label: 'Perros II (+51% vel · −28% frío)', cost: { pelt: 8, food: 14, tools: 2 }, sp: 325, dogs: 2, coldResist: 0.28, coldShift: 8 },
      { name: 'Perros III', short: 'Perros III', label: 'Perros III (+79% vel · −40% frío)', cost: { clothes: 3, food: 20, steel: 2 }, sp: 385, dogs: 3, coldResist: 0.40, coldShift: 12 }
    ],
    range: [null, { label: 'Almacén R490', cost: { wood: 18, tools: 2 }, r: 490 }, { label: 'Almacén R620', cost: { wood: 26, steel: 2, tools: 3 }, r: 620 }]
  };

  const PRIO_KEYS = ['balanced', 'survival', 'trade', 'build'];
  const PRIO_PRESETS = {
    balanced: {
      label: 'Equilibrada',
      reserve: 1,
      order: ['wood_hq', 'mine_hq', 'fish_hq', 'ranch_hq', 'tailor_hq', 'export_hq', 'smithy_hq', 'tavern_hq', 'chapel_hq', 'school_hq', 'scout_hq']
    },
    survival: {
      label: 'Supervivencia',
      reserve: 0,
      order: ['fish_hq', 'ranch_hq', 'wood_hq', 'mine_hq', 'tailor_hq', 'chapel_hq', 'export_hq', 'smithy_hq', 'tavern_hq', 'school_hq', 'scout_hq']
    },
    trade: {
      label: 'Comercio/Oro',
      reserve: 1,
      order: ['export_hq', 'mine_hq', 'ranch_hq', 'fish_hq', 'wood_hq', 'smithy_hq', 'tailor_hq', 'tavern_hq', 'chapel_hq', 'school_hq', 'scout_hq']
    },
    build: {
      label: 'Obras/Reparto',
      reserve: 2,
      order: ['wood_hq', 'mine_hq', 'fish_hq', 'ranch_hq', 'export_hq', 'tailor_hq', 'smithy_hq', 'tavern_hq', 'chapel_hq', 'school_hq', 'scout_hq']
    }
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
    'Valle del Horno', 'Puesto Norte', 'Fiordo Este', 'Risco Blanco', 'Paso Férreo',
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
    { id: 'church3', label: 'Iglesia consagrada (Nv.3)',       check: () => hubs.some((h) => h.hqs.chapel_hq && h.hqs.chapel_hq.level >= 3) },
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

  function xpToDeliveries(xp) {
    const lvl = Math.max(0, Math.min(MAX_XP, Math.floor(Number(xp) || 0)));
    return XP_DELIV_TABLE[lvl] || 0;
  }

  function deliveriesToXp(deliv) {
    const d = Math.max(0, Number(deliv) || 0);
    let xp = 0;
    for (let i = 1; i < XP_DELIV_TABLE.length; i++) {
      if (d >= XP_DELIV_TABLE[i]) xp = i;
      else break;
    }
    return xp;
  }

  function getWorkerTier(xp) {
    if (xp >= 19) return 3;
    if (xp >= 9) return 2;
    return 1;
  }

  function rankName(xp) {
    const t = getWorkerTier(xp);
    if (t === 3) return 'Experto';
    if (t === 2) return 'Oficial';
    return 'Novato';
  }

  function rankColor(xp) {
    const t = getWorkerTier(xp);
    if (t === 3) return '#B45309';
    if (t === 2) return '#0369A1';
    return '#475569';
  }

  function workerXp(w, hqLvl) {
    const raw = deliveriesToXp(w.deliveries || 0);
    const cap = hqLvl > 0 ? (HQ_XP_CAPS[hqLvl] || MAX_XP) : MAX_XP;
    return Math.min(cap, Math.min(MAX_XP, raw));
  }

  // Economía por nivel de trabajador (Novato 0% imp/0 ahorro · Oficial imp. suave + ahorro bajo · Experto imp. + ahorro hasta 500🪙)
  function workerEconSpec(xp) {
    const x = Math.max(0, Math.min(MAX_XP, Number(xp) || 0));
    const tier = getWorkerTier(x);
    if (tier === 1) {
      return {
        tier: 1,
        name: 'Novato',
        wage: Number((10.5 + x * 0.2).toFixed(2)), // 10,5..12,1🪙/d (economía circular: comida+ropa+casa+calor)
        taxRate: 0,
        saveDay: 0
      };
    }
    if (tier === 2) {
      return {
        tier: 2,
        name: 'Oficial',
        wage: Number((14.8 + (x - 9) * 0.35).toFixed(2)), // 14,8..17,95🪙/d
        taxRate: 0.12, // 12% impuesto
        saveDay: Number((1.5 + (x - 9) * 0.05).toFixed(2)) // 1,50..1,95🪙/d
      };
    }
    return {
      tier: 3,
      name: 'Experto',
      wage: Number((21.5 + (x - 19) * 0.5).toFixed(2)), // 21,5..24,5🪙/d
      taxRate: 0.22, // 22% impuesto
      saveDay: Number((3.5 + (x - 19) * 0.1).toFixed(2)) // 3,50..4,10🪙/d
    };
  }

  function workerWage(xp) {
    return workerEconSpec(xp).wage;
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
  let panelTab = 'summary'; // summary | hero | economy | hqs | fields | houses | expand | trade
  let panelHubId = 0;
  let focusedHqId = null;
  let focusedHouseIdx = null;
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
  let tradeRules = { export: {}, import: {} }; // reglas editables por recurso en Muelles de carga

  let stats = {
    exportsDone: 0,
    importsDone: 0,
    steelMade: 0,
    sectorsRevealed: 0,
    departed: 0,
    arrived: 0,
    lastDayWages: 0,
    lastDayTaxes: 0,
    lastDaySales: 0,
    lastDayRent: 0,
    lastDayMaint: 0,
    lastDayExports: 0,
    lastDayImports: 0,
    lastDayTrade: 0,
    lastDayGold: 0,
    lastDaySavings: 0,
    curDayWages: 0,
    curDayTaxes: 0,
    curDaySales: 0,
    curDayRent: 0,
    curDayMaint: 0,
    curDayExports: 0,
    curDayImports: 0,
    curDayTrade: 0,
    curDayGold: 0,
    curDaySavings: 0
  };

  let nextPersonId = 1;
  let nextPartyId = 1;
  let nextRouteId = 1;
  let nextItemId = 1;
  let nextShiftIdx = 0;

  const player = {
    x: 0, y: 40, vx: 0, vy: 0, angle: 0, bob: 0, stopTime: 0,
    stack: [], dropCd: 0, buildCd: 0, swayX: 0, swayY: 0,
    sledX: -24, sledY: 40, hammerFxCd: 0, lockToastCd: 0,
    hp: 100, maxHp: 100, coldWarnCd: 0, dmgFxCd: 0, rescuedCd: 0, inCamp: true,
    gatherQueue: [], gatherState: null
  };

  const keys = { up: false, down: false, left: false, right: false };
  const joy = { active: false, id: null, ox: 0, oy: 0, cx: 0, cy: 0, dx: 0, dy: 0, maxR: 50 };
  let ui = {};
  const bound = {};

  function getCargoTierInfo() {
    const idx = Math.max(0, Math.min(PLAYER_UPGS.bag.length - 1, bagLvl));
    return PLAYER_UPGS.bag[idx];
  }
  function getMobilityTierInfo() {
    const idx = Math.max(0, Math.min(PLAYER_UPGS.boots.length - 1, bootsLvl));
    return PLAYER_UPGS.boots[idx];
  }
  function getBagCap() {
    return getCargoTierInfo().cap;
  }
  function getWeightSlowdown() {
    return getCargoTierInfo().slow;
  }
  function getPlayerSpeed() {
    return getMobilityTierInfo().sp;
  }
  function getDogCount() {
    return getMobilityTierInfo().dogs || 0;
  }
  function hasMaxSledAndDogs() {
    return bagLvl >= PLAYER_UPGS.bag.length - 1 && bootsLvl >= PLAYER_UPGS.boots.length - 1;
  }
  function clearAutoGather() {
    player.gatherQueue = [];
    player.gatherState = null;
  }
  function getWarehouseRadius() {
    return WAREHOUSE_RADII[rangeLvl] || 380;
  }
  function getCoastShoreY(wx) {
    return COAST_Y + Math.sin(wx * 0.0085) * 9 + Math.sin(wx * 0.023 + 1.1) * 4;
  }
  function hasSouthLegacyHub() {
    for (let i = 0; i < hubs.length; i++) if (hubs[i].gy > COAST_MAX_GY) return true;
    return false;
  }
  function getMaxAllowedY() {
    return hasSouthLegacyHub() ? Infinity : PLAYER_COAST_LIMIT_Y;
  }
  function getSeasonInfo(d = day) {
    const safeDay = Math.max(1, Math.floor(Number(d) || 1));
    const year = Math.floor((safeDay - 1) / YEAR_DAYS) + 1;
    const dayInYear = ((safeDay - 1) % YEAR_DAYS) + 1;
    let cur = SEASONS[SEASONS.length - 1];
    for (let i = 0; i < SEASONS.length; i++) {
      if (dayInYear >= SEASONS[i].start && dayInYear <= SEASONS[i].end) {
        cur = SEASONS[i];
        break;
      }
    }
    const daysLeft = cur.end - dayInYear + 1;
    const daysUntilThaw = cur.id === 'winter' ? (YEAR_DAYS - dayInYear + 1) : 0;
    return Object.assign({}, cur, { year, dayInYear, daysLeft, daysUntilThaw });
  }
  function getMainHub() {
    for (let i = 0; i < hubs.length; i++) if (hubs[i].isMain) return hubs[i];
    return hubs[0] || null;
  }
  function getHubChapelEffect(hub) {
    const ch = hub && hub.hqs && hub.hqs.chapel_hq;
    const lvl = (ch && ch.level) || 0;
    if (lvl <= 0) return { lvl: 0, staffed: 0, moralBonus: 0, growthSlow: 0, attractPts: 0, label: 'Capilla' };
    const staffed = getHubWorkersAt(hub.id, 'chapel_hq');
    const ratio = staffed > 0 ? Math.min(1, 0.65 + (staffed / lvl) * 0.35) : 0.4;
    const label = lvl === 1 ? 'Capilla' : (lvl === 2 ? 'Parroquia' : 'Iglesia');
    return {
      lvl,
      staffed,
      moralBonus: Number(([0, 2.5, 4.5, 7][lvl] * ratio).toFixed(1)),
      growthSlow: Number(([0, 0.10, 0.20, 0.30][lvl] * ratio).toFixed(3)),
      attractPts: Math.round([0, 5, 10, 15][lvl] * (staffed > 0 ? 1 : 0.5)),
      label
    };
  }
  function computeHubAttractiveness(hub, d = day) {
    const season = getSeasonInfo(d);
    const pop = Math.max(1, getHubPeople(hub.id).length);
    const schLvl = getHubSchoolLevel(hub);
    const tavLvl = (hub && hub.hqs && hub.hqs.tavern_hq && hub.hqs.tavern_hq.level) || 0;
    const chEff = getHubChapelEffect(hub);
    const leisureStock = Number(hub.stock.leisure) || 0;
    const foodStock = Number(hub.stock.food) || 0;
    const woodStock = Number(hub.stock.wood) || 0;
    const coalStock = Number(hub.stock.coal) || 0;

    // 4 pilares transparentes (25 pts cada uno) + bono de fe (Capilla/Parroquia/Iglesia), tope 100 pts
    const schoolPts = [0, 9, 17, 25][schLvl] || 0;
    const tavBase = [0, 6, 12, 18][tavLvl] || 0;
    const luxStock = (Number(hub.stock.beer) || 0) + (Number(hub.stock.coffee) || 0) * 0.5 + (Number(hub.stock.spices) || 0) * 0.5;
    const leisBonus = Math.min(7, Math.round(((leisureStock + luxStock * 0.7) / Math.max(3, pop * 1.5)) * 7));
    const leisurePts = Math.min(25, tavBase + leisBonus);
    const foodDays = foodStock / pop;
    const foodPts = Math.min(25, Math.round((foodDays / 8) * 25));
    const fuelEquiv = woodStock + coalStock * 1.85;
    const fuelDays = fuelEquiv / Math.max(6, pop * 1.2 + 6);
    const fuelPts = Math.min(25, Math.round((fuelDays / 8) * 25));
    const chapelPts = chEff.attractPts;

    const total = Math.min(100, schoolPts + leisurePts + foodPts + fuelPts + chapelPts);
    const baseRate = 0.22 + (total / 100) * 1.38; // 0,22..1,60 emigrantes/día en verano corto
    const dailyGain = Number((baseRate * season.immigMult).toFixed(3));
    return {
      total,
      schoolPts,
      leisurePts,
      foodPts,
      fuelPts,
      chapelPts,
      chapelLvl: chEff.lvl,
      chapelLabel: chEff.label,
      schLvl,
      tavLvl,
      foodDays: Number(foodDays.toFixed(1)),
      fuelDays: Number(fuelDays.toFixed(1)),
      baseRate: Number(baseRate.toFixed(3)),
      dailyGain,
      season
    };
  }
  function getBaseTempC(targetDay = day, includeGust = true) {
    // Temperatura cíclica anual polar (no desciende indefinidamente): verano ~−6°C, deshielo ~−20°C, otoño ~−26°C, invierno ~−42..−47°C (−55°C con ventisca)
    const d = Math.max(1, Math.floor(Number(targetDay) || 1));
    const season = getSeasonInfo(d);
    const dYear = season.dayInYear;
    const annualWave = Math.cos(((dYear - 8) / YEAR_DAYS) * TWO_PI) * 9.5; // +9.5 en Verano corto (d8) · -9.5 en Invierno (d20)
    const multiYearWave = Math.sin((d / (YEAR_DAYS * 2.5)) * TWO_PI) * 2.5; // ligera oscilación cíclica entre inviernos
    const startGrace = d <= 6 ? ((7 - d) * 1.3) : 0; // arranque algo templado los primeros días
    const coldSnap = (season.id === 'winter' && dYear >= 18 && dYear <= 22) ? -2 : 0;
    const gustDrop = includeGust && gustActive > 0 ? 11 : 0;
    return Math.min(-2, Math.round(-24 + annualWave + multiYearWave + season.tempDelta + coldSnap + startGrace - gustDrop));
  }
  function getHubTempC(hub) {
    return getBaseTempC() - hub.ring * 7;
  }
  function getAmbientTempAt(x, y) {
    const gx = Math.round(x / SECTOR_SIZE);
    const gy = Math.round(y / SECTOR_SIZE);
    return getBaseTempC() - ringOf(gx, gy) * 7;
  }
  function isOutdoorGatherBlocked(tempC) {
    return gustActive > 0 || tempC < EXTREME_COLD_C;
  }
  function isSeasonalHqClosed(hub, hqId) {
    if (!hub || (hqId !== 'fish_hq' && hqId !== 'ranch_hq')) return false;
    const baseT = getBaseTempC(day, false) - hub.ring * 7;
    const s = getSeasonInfo(day);
    const peakWinter = s.id === 'winter' && s.dayInYear >= 17 && s.dayInYear <= 23;
    return hqId === 'fish_hq' ? (baseT <= -40 || peakWinter) : (baseT <= -38 || peakWinter);
  }
  function getHqWeatherClosedReason(hub, hqId) {
    if (!hub) return '';
    const tempC = getHubTempC(hub);
    if (gustActive > 0) {
      const def = HQ_MAP[hqId];
      if ((def && def.gatherBiomes) || hqId === 'scout_hq') return 'Ventisca';
    }
    const season = getSeasonInfo(day);
    const peakWinter = season.id === 'winter' && season.dayInYear >= 17 && season.dayInYear <= 23;
    if (hqId === 'fish_hq') {
      if (tempC <= -40 || peakWinter) return `Agua helada (${tempC}°C)`;
    } else if (hqId === 'ranch_hq') {
      if (tempC <= -38 || peakWinter) return `Pastos helados (${tempC}°C)`;
    } else if ((HQ_MAP[hqId] && HQ_MAP[hqId].gatherBiomes) || hqId === 'scout_hq') {
      if (tempC < EXTREME_COLD_C) return `Frío extremo (${tempC}°C)`;
    }
    return '';
  }
  function getWeatherForecast(hub = null) {
    const ringOff = hub ? hub.ring * 7 : 0;
    const d1Base = getBaseTempC(day + 1, false) - ringOff;
    const d2Base = getBaseTempC(day + 2, false) - ringOff;
    const s1 = getSeasonInfo(day + 1);
    const s2 = getSeasonInfo(day + 2);
    const gustDays = gustActive > 0 ? 0 : gustTimer / DAY_SEC;
    const isPeak = (s, t) => t <= -38 || (s.id === 'winter' && s.dayInYear >= 17 && s.dayInYear <= 23);
    const nowPeak = isPeak(getSeasonInfo(day), getBaseTempC(day, false) - ringOff);
    const d1Peak = isPeak(s1, d1Base);
    const d2Peak = isPeak(s2, d2Base);

    let level = 'ok';
    let shortText = `Prev. ${d1Base}°/${d2Base}°`;
    if (gustActive > 0) {
      level = 'storm';
      shortText = `🌬 Vent. ${Math.ceil(gustActive)}s`;
    } else if (gustDays <= 1.0) {
      level = 'storm';
      shortText = `⚠ Vent. <1d`;
    } else if (gustDays <= 2.0) {
      level = 'storm';
      shortText = `🌬 Vent. ~${Math.max(1, Math.ceil(gustDays))}d`;
    } else if (!nowPeak && (d1Peak || d2Peak)) {
      level = 'frost';
      shortText = d1Peak ? `❄ Helada +1d (${d1Base}°)` : `❄ Helada +2d (${d2Base}°)`;
    } else if (nowPeak && (!d1Peak || !d2Peak)) {
      shortText = !d1Peak ? `☀ Deshielo +1d` : `☀ Deshielo +2d`;
    }

    const stormNote = gustActive > 0
      ? `Ventisca en curso (${Math.ceil(gustActive)}s)`
      : `Próx. ventisca en ~${Math.max(1, Math.ceil(gustDays))}d (${Math.ceil(gustTimer)}s)`;
    const closeNote = d1Peak
      ? 'Mañana cierre por hielo en Pesca/Ganadería.'
      : (d2Peak ? 'En 2d cierre por hielo en Pesca/Ganadería.' : 'Pesca y Ganadería abiertas los próximos 2 días.');
    const detail = `D+1 (${s1.name}): ${d1Base}°C · D+2 (${s2.name}): ${d2Base}°C · ${stormNote}. ${closeNote}`;
    return { level, shortText, d1Base, d2Base, gustDays, d1Peak, d2Peak, detail };
  }
  function getPlayerColdResistSpec() {
    const bag = getCargoTierInfo();
    const mob = getMobilityTierInfo();
    const bRes = bag.coldResist || 0;
    const mRes = mob.coldResist || 0;
    const drainMult = Number(((1 - bRes) * (1 - mRes)).toFixed(3));
    const coldShift = (bag.coldShift || 0) + (mob.coldShift || 0);
    const minTempC = EXTREME_COLD_C - coldShift; // -50°C sin equipo → hasta -72°C con Trineo II + Perros III
    return {
      drainMult,
      resistPct: Math.round((1 - drainMult) * 100),
      coldShift,
      minTempC
    };
  }
  function getPlayerGatherMinTempC() {
    return getPlayerColdResistSpec().minTempC;
  }
  function isPlayerGatherBlocked(tempC) {
    const spec = getPlayerColdResistSpec();
    return gustActive > 0 || tempC < spec.minTempC;
  }
  function isPointInsideWarmCamp(x, y) {
    for (let i = 0; i < hubs.length; i++) {
      const h = hubs[i];
      if (!h.frozen && h.heat > 5 && Math.hypot(x - h.cx, y - h.cy) <= CAMP_SAFE_RADIUS) {
        return true;
      }
    }
    return false;
  }
  function getOutsideColdDrainPerSec(tempC) {
    const spec = getPlayerColdResistSpec();
    const base = 1.5;
    const chill = Math.max(0, (-tempC - 10) * 0.12);
    const extreme = tempC < spec.minTempC ? 3.5 : 0;
    const storm = gustActive > 0 ? 6.5 * (0.45 + 0.55 * spec.drainMult) : 0;
    return Math.max(0.25, (base + chill + extreme) * spec.drainMult + storm);
  }
  function rescuePlayerFromCold() {
    let bestHub = getMainHub();
    let bestScore = -Infinity;
    for (let i = 0; i < hubs.length; i++) {
      const h = hubs[i];
      const warm = (!h.frozen && h.heat > 5) ? 1000 : 0;
      const dist = Math.hypot(player.x - h.cx, player.y - h.cy);
      const sc = warm + h.heat - dist * 0.05;
      if (sc > bestScore) { bestScore = sc; bestHub = h; }
    }
    const lost = Math.ceil(player.stack.length * 0.5);
    if (lost > 0) player.stack.splice(player.stack.length - lost, lost);
    spawnParticles(player.x, player.y, '#7DD3FC', 14, 90, 3.6);
    if (bestHub) {
      player.x = bestHub.cx;
      player.y = bestHub.cy - 22;
      player.sledX = player.x - 25;
      player.sledY = player.y;
      camX = player.x;
      camY = player.y;
    }
    player.vx = 0;
    player.vy = 0;
    clearAutoGather();
    player.hp = 45;
    player.rescuedCd = 0.75;
    player.inCamp = bestHub ? (!bestHub.frozen && bestHub.heat > 5) : false;
    apiRef && apiRef.audio.play('death');
    showToast(lost > 0
      ? `🥶 Hipotermia: rescatado a ${bestHub ? bestHub.name : 'la base'} (−${lost} de carga)`
      : `🥶 Hipotermia: rescatado al calor de ${bestHub ? bestHub.name : 'la base'}`);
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

  function createSector(gx, gy, explored = false, allowLegacySouth = false) {
    if (!allowLegacySouth && gy > COAST_MAX_GY) return null;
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
    else if (gx === -1 && gy === -1) { biome = 'hunt'; hasSite = true; }
    else if (gx === 1 && gy === -1) { biome = 'iron'; hasSite = true; }
    else if (gx === 0 && gy === 1) { biome = 'hunt'; }
    else {
      const pool = r === 1
        ? ['iron', 'fjord', 'coal', 'hunt']
        : ['forest', 'lake', 'coal', 'iron', 'hunt', 'fjord'];
      biome = pool[Math.floor(rand() * pool.length)];
      // Garantizar solares de expansión en diagonales del anillo 1 y ~55% fuera
      hasSite = (r === 1 && Math.abs(gx) === 1 && Math.abs(gy) === 1) || (r >= 2 && rand() < 0.55);
    }

    // Nodos de recolección (más alejados en anillo >= 1, nunca en plaza de un núcleo ni dentro del mar polar)
    const nodes = [];
    if (!(gx === 0 && gy === 0)) {
      const nodeCount = hasSite ? 4 : 6;
      const richness = 1 + r * 0.22;
      for (let i = 0; i < nodeCount; i++) {
        const ang = (i / nodeCount) * TWO_PI + rand() * 0.45;
        const dist = hasSite ? (240 + rand() * 85) : (105 + rand() * 195);
        const nx = cx + Math.cos(ang) * dist;
        let ny = cy + Math.sin(ang) * dist;
        if (gy === COAST_MAX_GY) {
          ny = Math.min(ny, COAST_Y - 54);
        }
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
    // El límite sur (gy > 0) es el mar polar costero: el mapa se expande al Norte, Oeste y Este
    const dirs = [[1,0],[-1,0],[0,-1],[0,1]];
    for (let i = 0; i < dirs.length; i++) {
      const ngy = gy + dirs[i][1];
      if (ngy > COAST_MAX_GY) continue;
      createSector(gx + dirs[i][0], ngy, false);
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

  function createPerson(hubId, deliveries = 0, savings = 0) {
    const sav = Math.max(0, Math.min(SAVINGS_GOAL, Number(savings) || 0));
    const p = {
      id: nextPersonId++,
      hubId,
      shift: (nextShiftIdx++) % 3, // 0, 1, 2 escalonados (8h/8h/8h)
      hqId: null,
      houseIdx: -1, // -1 = Refugio comunitario (gratis)
      deliveries,
      savings: Number(sav.toFixed(2)),
      pocket: 8, // efectivo circular de consumo diario (nunca crea monedas fuera del salario)
      growth: Math.max(0, Math.min(100, Number(((sav / SAVINGS_GOAL) * 100).toFixed(2)))), // 0..100% hacia bolsa de 500🪙
      stayDays: 0,
      coffeeBuff: false,
      coffeeDays: 0,
      clothesDays: 2, // días restantes de traje
      moral: 80,
      hungryDays: 0,
      lastWorkDay: -1,
      workQuarter: 0,
      lastShopDay: -1,
      lastOtDay: -1,
      carrying: null,
      homeFuelCarry: null,
      tempFromHq: null,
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
    const sec = createSector(gx, gy, true, gy > COAST_MAX_GY);
    sec.explored = true;
    sec.exploreProg = 100;
    sec.hubId = id;
    sec.hasSite = false;
    ensureFrontierAround(gx, gy);

    const stock = emptyStock();
    if (starterStock) {
      for (const k of STOCK_KEYS) stock[k] = Number(starterStock[k]) || 0;
      // Migración retrocompatible de antiguo stock genérico `imports` → cerveza, café y especias
      const legacyImp = Number(starterStock.imports) || 0;
      if (legacyImp > 0 && stock.beer === 0 && stock.coffee === 0 && stock.spices === 0) {
        const baseShare = Math.floor(legacyImp / 3);
        const rem = legacyImp - baseShare * 3;
        stock.beer = baseShare + (rem >= 1 ? 1 : 0);
        stock.coffee = baseShare + (rem >= 2 ? 1 : 0);
        stock.spices = Number((baseShare + (rem > 2 ? rem - 2 : 0)).toFixed(2));
      }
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
      hqs[d.id] = { id: d.id, level: 0, paid: {}, building: false, workDone: 0, workReq: 0, workDay: 0, dayHoursDone: 0, noFunds: false, prodAcc: 0, goldAcc: 0, outBuf: {}, inBuf: {} };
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
      autoReassign: true,
      prioPreset: 'balanced',
      stock,
      houses,
      hqs,
      immigProg: 0,
      immigArrived: 0,
      departedTotal: 0,
      lastDepartDay: -99,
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
    cand.tempFromHq = null;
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
    cand.tempFromHq = null;
    apiRef && apiRef.audio.play('click');
    return true;
  }

  function runSeasonalAndAutoReassign(hub, priorityHqId = null) {
    if (!hub || hub.autoReassign === false) return 0;
    let moved = 0;
    const preset = PRIO_PRESETS[hub.prioPreset] || PRIO_PRESETS.balanced;
    const hubPpl = getHubPeople(hub.id);

    // 1. Restaurar trabajadores desplazados por helada en cuanto vuelva a abrir Pesca/Ganadería
    for (let i = 0; i < hubPpl.length; i++) {
      const p = hubPpl[i];
      if (!p.tempFromHq) continue;
      const origHq = hub.hqs[p.tempFromHq];
      if (!origHq || origHq.level <= 0) {
        p.tempFromHq = null;
        continue;
      }
      if (!isSeasonalHqClosed(hub, p.tempFromHq)) {
        const cap = HQ_WORKER_CAPS[origHq.level] || 0;
        const curCnt = getHubWorkersAt(hub.id, p.tempFromHq);
        if (curCnt >= cap) {
          // Liberar al de menor XP temporal que ocupó el puesto mientras tanto
          let dropCand = null;
          for (let j = 0; j < hubPpl.length; j++) {
            const q = hubPpl[j];
            if (q !== p && q.hqId === p.tempFromHq && (!dropCand || q.deliveries < dropCand.deliveries)) dropCand = q;
          }
          if (dropCand) dropCand.hqId = null;
        }
        if (getHubWorkersAt(hub.id, p.tempFromHq) < cap) {
          p.hqId = p.tempFromHq;
          p.tempFromHq = null;
          moved++;
        }
      }
    }

    // 2. Desplazar temporalmente a trabajadores de Pesca/Ganadería cerradas por hielo hacia tala/mina/reparto (1º cubrir 1 plaza por sede)
    const tempTargets = ['wood_hq', 'mine_hq', 'export_hq', 'smithy_hq', 'tailor_hq', 'chapel_hq', 'tavern_hq'];
    for (let i = 0; i < hubPpl.length; i++) {
      const p = hubPpl[i];
      if (!p.hqId || !isSeasonalHqClosed(hub, p.hqId)) continue;
      p.tempFromHq = p.hqId;
      let nextHq = null;
      for (let tier = 1; tier <= 3 && !nextHq; tier++) {
        for (let ti = 0; ti < tempTargets.length; ti++) {
          const tid = tempTargets[ti];
          const tq = hub.hqs[tid];
          if (!tq || tq.level <= 0 || isSeasonalHqClosed(hub, tid)) continue;
          const cap = Math.min(tier, HQ_WORKER_CAPS[tq.level] || 0);
          if (getHubWorkersAt(hub.id, tid) < cap) {
            nextHq = tid;
            break;
          }
        }
      }
      p.hqId = nextHq; // null si no hay plaza en sede: pasa a reparto/obra temporal conservando tempFromHq
      moved++;
    }

    // 3. Relevo automático por prioridad al quedar vacantes (cubrir 1º un puesto por sede, luego 2º y 3º)
    const activeSites = findActiveBuildSites(hub, true);
    const minFree = activeSites.length > 0 ? Math.max(1, preset.reserve) : preset.reserve;
    const freePool = () => hubPpl.filter((pp) => !pp.hqId && !pp.tempFromHq).sort((a, b) => b.deliveries - a.deliveries);
    const tryFillHq = (hqId, allowBelowReserve = false, maxTarget = 3) => {
      const hq = hub.hqs[hqId];
      if (!hq || hq.level <= 0 || isSeasonalHqClosed(hub, hqId)) return false;
      const cap = Math.min(maxTarget, HQ_WORKER_CAPS[hq.level] || 0);
      if (getHubWorkersAt(hub.id, hqId) >= cap) return false;
      const pool = freePool();
      const totalFree = hubPpl.filter((pp) => !pp.hqId).length;
      if (!pool.length || (!allowBelowReserve && totalFree <= minFree) || totalFree <= 0) return false;
      pool[0].hqId = hqId;
      pool[0].tempFromHq = null;
      moved++;
      return true;
    };

    if (priorityHqId && !isSeasonalHqClosed(hub, priorityHqId)) {
      const isCrit = ['wood_hq', 'mine_hq', 'fish_hq', 'ranch_hq', 'export_hq'].includes(priorityHqId);
      tryFillHq(priorityHqId, isCrit && minFree <= 1, 3);
    }
    for (let tier = 1; tier <= 3; tier++) {
      for (let i = 0; i < preset.order.length; i++) {
        tryFillHq(preset.order[i], false, tier);
      }
    }
    return moved;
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
    const disp = getHqDisplay(def, hub, nextLvl);
    spawnParticles(hub.cx + def.dx, hub.cy + def.dy, disp.color, 12, 85, 3.8);
    spawnFloat(hub.cx + def.dx, hub.cy + def.dy - 26, `${disp.short} Nv.${nextLvl}`, disp.color, 14);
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
        const nextDisp = getHqDisplay(d, hub, hq.level + 1);
        list.push({
          kind: 'hq', obj: hq, def: d,
          x: hub.cx + d.dx, y: hub.cy + d.dy,
          label: `${nextDisp.short} Nv.${hq.level + 1}`,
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
    const nextDisp = getHqDisplay(def, hub, nextLvl);
    const reqSch = getHqSchoolReq(hqId, nextLvl);
    if (reqSch > 0 && getHubSchoolLevel(hub) < reqSch) {
      showToast(`🔒 ${nextDisp.name} Nv.${nextLvl} requiere Escuela Nv.${reqSch} (arquitecto)`);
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
    spawnFloat(hub.cx + def.dx, hub.cy + def.dy - 24, `Obra ${nextDisp.short} (${reqH}h)`, '#1D4ED8', 12);
    apiRef && apiRef.audio.play('click');
    showToast(`Obra abierta: ${nextDisp.name} Nv.${nextLvl} · ${durTxt}`);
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
      colonists: picked.map((p) => ({
        deliveries: p.deliveries,
        growth: Number((p.growth || 0).toFixed(1)),
        stayDays: p.stayDays || 0,
        clothesDays: Math.max(2, p.clothesDays)
      }))
    });
    pickingSite = false;
    if (ui.pickBanner) ui.pickBanner.classList.remove('is-show');
    apiRef && apiRef.audio.play('upgrade');
    showToast(`Grupo de expansión enviado a ${BIOME_DEFS[sec.biome].name}`);
    return true;
  }

  const TRADE_SYNC_KEYS = ['food', 'coal', 'wood', 'iron', 'pelt', 'clothes', 'tools', 'steel', 'leisure', 'beer', 'coffee', 'spices'];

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

  // Intercambio de trineos de perros entre un puesto secundario y el depósito central (conservación exacta)
  function runDogSledCourier(secHub, mainHub, cap = 10) {
    if (!secHub || !mainHub || secHub.id === mainHub.id) return { sent: 0, fetched: 0, lastKey: null };
    let budget = Math.max(1, Math.floor(cap));
    let sent = 0;
    let fetched = 0;
    let lastKey = null;
    const secPop = Math.max(1, getHubPeople(secHub.id).length);
    const mainPop = Math.max(1, getHubPeople(mainHub.id).length);

    // 1. Traer bienes exclusivos (cerveza, café, especias) y urgencias desde el campo base
    for (let i = 0; i < EXCLUSIVE_IMPORTS.length && budget > 0; i++) {
      const k = EXCLUSIVE_IMPORTS[i];
      const secHave = Math.floor(secHub.stock[k] || 0);
      const mainHave = Math.floor(mainHub.stock[k] || 0);
      const want = Math.max(0, Math.ceil(secPop * 0.8) - secHave);
      const canSpare = Math.max(0, mainHave - Math.ceil(mainPop * 0.4));
      const take = Math.min(budget, want, canSpare);
      if (take > 0) {
        mainHub.stock[k] = Number(((mainHub.stock[k] || 0) - take).toFixed(2));
        secHub.stock[k] = Number(((secHub.stock[k] || 0) + take).toFixed(2));
        budget -= take;
        fetched += take;
        lastKey = k;
      }
    }
    const supplyKeys = ['food', 'coal', 'wood', 'clothes', 'tools', 'steel', 'iron', 'pelt'];
    for (let i = 0; i < supplyKeys.length && budget > 0; i++) {
      const k = supplyKeys[i];
      const secHave = secHub.stock[k] || 0;
      const mainHave = mainHub.stock[k] || 0;
      const lowFloor = k === 'food' ? secPop * 2.5 : (k === 'wood' || k === 'coal' ? 8 : (k === 'clothes' ? Math.ceil(secPop * 0.5) : 2));
      const mainKeep = k === 'food' ? mainPop * 2.5 : (k === 'wood' || k === 'coal' ? 10 : 2);
      if (secHave < lowFloor && mainHave > mainKeep + 1) {
        const take = Math.min(budget, Math.max(1, Math.floor(Math.min(lowFloor - secHave, mainHave - mainKeep))));
        if (take > 0) {
          mainHub.stock[k] = Number((mainHave - take).toFixed(2));
          secHub.stock[k] = Number((secHave + take).toFixed(2));
          budget -= take;
          fetched += take;
          lastKey = k;
        }
      }
    }
    // 2. Enviar excedentes del puesto secundario al depósito central (para consumo o exportación en Muelles)
    const secNeeds = getHubDailyNeeds(secHub);
    for (let i = 0; i < EXPORT_ORDER.length && budget > 0; i++) {
      const k = EXPORT_ORDER[i];
      const keepDays = BASIC_RESERVE_KEYS[k] ? 10 : 6;
      const keep = (k === 'tools' || k === 'steel') ? 2 : Math.max(k === 'wood' ? 14 : 4, Math.ceil((secNeeds[k] || 0) * keepDays));
      const avail = Math.floor((secHub.stock[k] || 0) - keep);
      if (avail >= 2) {
        const send = Math.min(budget, avail);
        secHub.stock[k] = Number(((secHub.stock[k] || 0) - send).toFixed(2));
        mainHub.stock[k] = Number(((mainHub.stock[k] || 0) + send).toFixed(2));
        budget -= send;
        sent += send;
        lastKey = k;
      }
    }
    return { sent, fetched, lastKey };
  }

  // Mantiene automáticamente las rutas de trineos de perros entre el campo base y cada puesto secundario lejano
  function syncAutoCaravans() {
    const main = getMainHub();
    // 1. Retirar rutas inválidas, entre secundarios, que ya se toquen (instantáneo) o sin sede de enlace
    for (let i = tradeRoutes.length - 1; i >= 0; i--) {
      const r = tradeRoutes[i];
      const hA = hubs[r.aId];
      const hB = hubs[r.bId];
      const linksMain = Boolean(main && hA && hB && (hA.id === main.id || hB.id === main.id));
      const sec = hA && main && hA.id === main.id ? hB : hA;
      const hasSledOrDock = ((main && main.hqs.export_hq ? main.hqs.export_hq.level : 0) + (sec && sec.hqs.export_hq ? sec.hqs.export_hq.level : 0)) > 0;
      if (!linksMain || !sec || hA.id === hB.id || areWarehousesTouching(main, sec) || !hasSledOrDock) {
        if (r.amount > 0 && r.carrying) {
          const retHub = hubs[r.dir > 0 ? r.aId : r.bId] || main || hA || hB;
          if (retHub) retHub.stock[r.carrying] = Number(((retHub.stock[r.carrying] || 0) + r.amount).toFixed(2));
        }
        tradeRoutes.splice(i, 1);
      }
    }
    if (!main || hubs.length < 2) return;
    // 2. Crear automáticamente trineo de perros entre cada puesto secundario no adyacente y el depósito central
    let added = false;
    const mainDockLvl = main.hqs.export_hq ? main.hqs.export_hq.level : 0;
    for (let i = 0; i < hubs.length; i++) {
      const sec = hubs[i];
      if (sec.id === main.id || areWarehousesTouching(main, sec)) continue;
      const sledLvl = sec.hqs.export_hq ? sec.hqs.export_hq.level : 0;
      if (mainDockLvl + sledLvl <= 0) continue;
      const exists = tradeRoutes.some((r) => (r.aId === main.id && r.bId === sec.id) || (r.aId === sec.id && r.bId === main.id));
      if (exists) continue;
      tradeRoutes.push({
        id: nextRouteId++,
        aId: main.id,
        bId: sec.id,
        x: sec.cx + 115,
        y: sec.cy - 55,
        dir: -1,
        carrying: null,
        amount: 0,
        lastProfit: 0
      });
      added = true;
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

  // Calcula la necesidad diaria real de un núcleo para fijar la reserva mínima (60d básicos · 25d bienes)
  function getHubDailyNeeds(hub) {
    const needs = { wood: 0, coal: 0, iron: 0, pelt: 0, food: 0, clothes: 0, tools: 0, steel: 0, leisure: 0, beer: 0, coffee: 0, spices: 0 };
    if (!hub) return needs;
    const hubPpl = getHubPeople(hub.id);
    const pop = Math.max(1, hubPpl.length);
    const tempC = getHubTempC(hub);
    const furnaceHeatDay = (0.58 + Math.abs(tempC + 6) * 0.025) * DAY_SEC;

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
        domCoal += 0.25 * fuelScale;
        domWood += 0.55 * fuelScale;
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
    needs.leisure = (tavernW > 0 || (hub.stock.leisure || 0) > 0) ? pop * 0.5 : 0;
    needs.beer = pop * 0.25;
    needs.coffee = pop * 0.25;
    needs.spices = pop * 0.25;
    return needs;
  }

  function getAutoExportReserve(hub, key, cachedNeeds = null) {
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
    if (key === 'pelt' || key === 'iron') {
      // Reservar ~2,5 días de materia prima para talleres activos y exportar el resto de pieles/hierro
      return Math.max(3, Math.ceil((needs[key] || 0) * 2.5));
    }
    const days = BASIC_RESERVE_KEYS[key] ? EXPORT_RESERVE_DAYS : EXPORT_RESERVE_GOODS_DAYS;
    const raw = Math.ceil((needs[key] || 0) * days);
    if (key === 'wood') return Math.max(20, raw);
    if (key === 'coal') return Math.max(12, raw);
    return raw;
  }

  function getExportReserve(hub, key, cachedNeeds = null) {
    if (!hub) return 0;
    if (hub.isMain && tradeRules.export && tradeRules.export[key] && typeof tradeRules.export[key].reserve === 'number') {
      return Math.max(0, Math.round(tradeRules.export[key].reserve));
    }
    return getAutoExportReserve(hub, key, cachedNeeds);
  }

  function getExportSurplus(hub, key, cachedNeeds = null) {
    if (!hub || !RES_INFO[key] || !(RES_INFO[key].expVal > 0)) return 0;
    if (hub.isMain && tradeRules.export && tradeRules.export[key] && tradeRules.export[key].enabled === false) {
      return 0;
    }
    const keep = getExportReserve(hub, key, cachedNeeds);
    return Math.max(0, Math.floor((hub.stock[key] || 0) - keep));
  }

  function getImportPrice(key) {
    const info = RES_INFO[key];
    if (info && info.importPrice > 0) return info.importPrice;
    return Math.max(2, Math.ceil(((info && info.expVal) || 2) * 1.25));
  }

  function getAutoImportTarget(hub, key, cachedNeeds = null) {
    if (!hub) return 0;
    const needs = cachedNeeds || getHubDailyNeeds(hub);
    const pop = Math.max(1, getHubPeople(hub.id).length);
    if (key === 'food') return Math.max(8, Math.ceil(pop * 3.5));
    if (key === 'coal') return needs.coal > 0.2 ? Math.max(6, Math.ceil(needs.coal * 2.5)) : 0;
    if (key === 'wood') return Math.max(10, Math.ceil(Math.max(2, needs.wood) * 2.2));
    if (key === 'clothes') return Math.max(3, Math.ceil(pop * 0.8));
    if (key === 'iron') return getHubWorkersAt(hub.id, 'smithy_hq') > 0 ? 6 : 0;
    if (key === 'pelt') return getHubWorkersAt(hub.id, 'tailor_hq') > 0 ? 6 : 0;
    if (key === 'tools') return (hub.hqs.smithy_hq && hub.hqs.smithy_hq.level > 0) ? 0 : 2;
    if (EXCLUSIVE_IMPORTS.includes(key)) return Math.max(2, Math.ceil(pop * 0.45));
    return 0;
  }

  function getExternalImportNeeds(hub, cachedNeeds = null) {
    const out = [];
    if (!hub) return out;
    const needs = cachedNeeds || getHubDailyNeeds(hub);
    const pop = Math.max(1, getHubPeople(hub.id).length);
    const st = hub.stock;
    const impRule = (k) => (hub.isMain && tradeRules.import && tradeRules.import[k]) ? tradeRules.import[k] : null;
    const addedKeys = {};
    const pushReq = (key, qty, urgent) => {
      const r = impRule(key);
      if (r && r.enabled === false) return;
      if (qty > 0) {
        out.push({ key, qty, urgent });
        addedKeys[key] = true;
      }
    };

    // 1. Escasez urgente de supervivencia (comida, carbón, madera)
    const foodNow = st.food || 0;
    const foodRule = impRule('food');
    const foodTgt = (foodRule && typeof foodRule.target === 'number') ? foodRule.target : Math.max(8, Math.ceil(pop * 3.5));
    const foodTrig = (foodRule && typeof foodRule.target === 'number') ? foodTgt : Math.max(5, Math.ceil(pop * 2));
    if (foodNow < foodTrig) {
      pushReq('food', Math.max(1, Math.ceil(foodTgt - foodNow)), foodNow < Math.max(5, Math.ceil(pop * 2)));
    }
    const coalNow = st.coal || 0;
    const coalRule = impRule('coal');
    if (needs.coal > 0.2 || (coalRule && typeof coalRule.target === 'number' && coalRule.target > 0)) {
      const coalTgt = (coalRule && typeof coalRule.target === 'number') ? coalRule.target : Math.max(6, Math.ceil(needs.coal * 2.5));
      const coalTrig = (coalRule && typeof coalRule.target === 'number') ? Math.max(1, coalTgt) : Math.max(3, Math.ceil(needs.coal * 1.2));
      if (coalNow < coalTrig) {
        pushReq('coal', Math.max(1, Math.ceil(coalTgt - coalNow)), coalNow < 4);
      }
    }
    const woodNow = st.wood || 0;
    const woodRule = impRule('wood');
    const woodTgt = (woodRule && typeof woodRule.target === 'number') ? woodRule.target : Math.max(10, Math.ceil(Math.max(2, needs.wood) * 2.2));
    if (woodNow < (woodRule && typeof woodRule.target === 'number' ? woodTgt : 7)) {
      pushReq('wood', Math.max(1, Math.ceil(woodTgt - woodNow)), woodNow < 7);
    }

    // 2. Abrigo, insumos de talleres activos y herramientas básicas sin herrería
    const cloNow = st.clothes || 0;
    const cloRule = impRule('clothes');
    const cloTgt = (cloRule && typeof cloRule.target === 'number') ? cloRule.target : Math.max(3, Math.ceil(pop * 0.8));
    if (cloNow < (cloRule && typeof cloRule.target === 'number' ? cloTgt : Math.max(2, Math.ceil(pop * 0.45)))) {
      pushReq('clothes', Math.max(1, Math.ceil(cloTgt - cloNow)), false);
    }
    const ironRule = impRule('iron');
    if ((getHubWorkersAt(hub.id, 'smithy_hq') > 0 && (st.iron || 0) < 4) || (ironRule && typeof ironRule.target === 'number' && (st.iron || 0) < ironRule.target)) {
      const tgt = (ironRule && typeof ironRule.target === 'number') ? ironRule.target : 6;
      pushReq('iron', Math.max(1, Math.ceil(tgt - (st.iron || 0))), false);
    }
    const peltRule = impRule('pelt');
    if ((getHubWorkersAt(hub.id, 'tailor_hq') > 0 && (st.pelt || 0) < 4) || (peltRule && typeof peltRule.target === 'number' && (st.pelt || 0) < peltRule.target)) {
      const tgt = (peltRule && typeof peltRule.target === 'number') ? peltRule.target : 6;
      pushReq('pelt', Math.max(1, Math.ceil(tgt - (st.pelt || 0))), false);
    }
    const hasSmithy = hub.hqs.smithy_hq && hub.hqs.smithy_hq.level > 0;
    const toolsRule = impRule('tools');
    const toolsTgt = (toolsRule && typeof toolsRule.target === 'number') ? toolsRule.target : (!hasSmithy ? 2 : 0);
    if (toolsTgt > 0 && (st.tools || 0) < toolsTgt) {
      pushReq('tools', Math.max(1, Math.ceil(toolsTgt - (st.tools || 0))), false);
    }

    // 3. Bienes exclusivos de importación (cerveza, café, especias) y otros recursos con objetivo manual
    const luxReqs = EXCLUSIVE_IMPORTS
      .map((k) => {
        const r = impRule(k);
        if (r && r.enabled === false) return { key: k, have: st[k] || 0, qty: 0 };
        const cap = (r && typeof r.target === 'number') ? r.target : Math.max(2, Math.ceil(pop * 0.45));
        return { key: k, have: st[k] || 0, qty: Math.max(0, Math.floor(cap - (st[k] || 0))) };
      })
      .filter((x) => x.qty > 0)
      .sort((a, b) => a.have - b.have);
    for (let i = 0; i < luxReqs.length; i++) {
      pushReq(luxReqs[i].key, luxReqs[i].qty, false);
    }
    for (let i = 0; i < IMPORT_ORDER.length; i++) {
      const k = IMPORT_ORDER[i];
      if (addedKeys[k]) continue;
      const r = impRule(k);
      if (r && r.enabled !== false && typeof r.target === 'number' && (st[k] || 0) < r.target) {
        pushReq(k, Math.max(1, Math.ceil(r.target - (st[k] || 0))), false);
      }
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
        // Caminar hasta el borde del bioma adyacente (295 px) sin meterse en el mar polar
        const px = -vy / len;
        const py = vx / len;
        return {
          x: hub.cx + (vx / len) * 295 + px * spread,
          y: Math.min(getMaxAllowedY() - 10, hub.cy + (vy / len) * 295 + py * spread)
        };
      }
    }
    if (def) {
      const len = Math.max(1, Math.hypot(def.dx, def.dy));
      return {
        x: hub.cx + (def.dx / len) * 275 + spread * 0.5,
        y: Math.min(getMaxAllowedY() - 10, hub.cy + (def.dy / len) * 275)
      };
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

  // Objetivo diario calibrado por trabajador para sedes de comida y abrigo (evita excedentes desmedidos)
  function getBalancedHqPerWorkerDay(lvl, totalByLvl, xp, moralMult, coldMult, coffeeMult, hasBiome, fieldBonus) {
    const cap = HQ_XP_CAPS[lvl] || 9;
    const xpFrac = cap > 0 ? Math.max(0, Math.min(1, xp / cap)) : 0;
    const xpFactor = 0.90 + 0.10 * xpFrac;
    const envFactor = hasBiome === null
      ? 1
      : Math.min(1.04, (hasBiome ? 0.96 : 0.88) + Math.min(0.08, (fieldBonus || 0) * 0.09));
    return (totalByLvl[lvl] / Math.max(1, lvl)) * xpFactor * envFactor * moralMult * coldMult * coffeeMult;
  }

  // Cuarto de turno (cada 2h dentro de las 8h de trabajo → 4 entregas visibles por día)
  function runWorkerQuarter(p, hub) {
    if (!p.hqId || hub.frozen) return;
    const hq = hub.hqs[p.hqId];
    if (!hq || hq.level <= 0) { p.hqId = null; return; }

    const q = 0.25;
    const xp = workerXp(p, hq.level);
    const wage = workerWage(xp) * q;
    const hubTemp = getHubTempC(hub);
    const moralMult = p.moral >= 60 ? 1 : (p.moral >= 30 ? 0.8 : 0.6);
    const coldMult = p.clothesDays <= 0 && hubTemp <= -18 ? 0.78 : 1;
    const coffeeMult = p.coffeeBuff && hubTemp <= -14 ? 1.08 : 1;
    const mult = workerProdMult(xp) * moralMult * coldMult * coffeeMult;
    const maxPop = getHubMaxPossiblePop(hub);
    const ringRich = 1 + hub.ring * 0.22;
    const st = hub.stock;
    const def = HQ_MAP[p.hqId];
    const fxX = p.x || (hub.cx + def.dx);
    const fxY = p.y || (hub.cy + def.dy);

    let didDeliver = false;
    hq.outBuf = hq.outBuf || {};
    hq.inBuf = hq.inBuf || {};
    const ib = hq.inBuf;

    // Si nadie recoge el muelle (outBuf), el propio trabajador lo lleva al Almacén Central al paso sin frenar la producción
    if (shouldHqSelfDeliver(hub, hq)) {
      const cap = Math.max(HAUL_CAP_PER_TICK, Math.ceil(10 * mult));
      if (deliverHqOutToWarehouse(hub, hq, def, cap, true) > 0.05) {
        didDeliver = true;
      }
    }

    const weatherClosed = getHqWeatherClosedReason(hub, p.hqId);

    if (weatherClosed) {
      // Cierre por clima (ventisca, frío extremo o hielo invernal en pesca/ganadería): depende del almacén
      if (isNearCam(hub.cx + def.dx, hub.cy + def.dy) && p.workQuarter % 2 === 1) {
        spawnFloat(hub.cx + def.dx, hub.cy + def.dy - 22, `❄ ${weatherClosed}`, '#0284C7', 9.5);
      }
    } else if (p.hqId === 'wood_hq') {
      const baseB = hasAdjacentExploredBiome(hub, ['forest']) ? 1.25 : 1;
      const fieldB = 1 + getFieldProdBonus(hub, ['forest']);
      const amt = Number((10.6 * mult * ringRich * baseB * fieldB * q).toFixed(2));
      didDeliver = depositToHqOut(hub, hq, def, 'wood', amt, fxX, fxY, 'wood', `+${amt.toFixed(1)} Mad.`, '#92400E');
    } else if (p.hqId === 'fish_hq') {
      // Producción compensada para acumular stock en almacén antes del cierre invernal por hielo (<= -40°C)
      const hasLake = hasAdjacentExploredBiome(hub, ['lake', 'fjord']);
      const fb = getFieldProdBonus(hub, ['lake', 'fjord']);
      const foodTargets = [0, 12.8, maxPop * 0.90, maxPop * 1.48];
      const peltTargets = [0, 1.9, maxPop * 0.14, maxPop * 0.22];
      const dayOut = getBalancedHqPerWorkerDay(hq.level, foodTargets, xp, moralMult, coldMult, coffeeMult, hasLake, fb);
      const pDay = getBalancedHqPerWorkerDay(hq.level, peltTargets, xp, moralMult, coldMult, coffeeMult, hasLake, fb);
      const amt = Number((dayOut * q).toFixed(2));
      const pAmt = Number((pDay * q).toFixed(2));
      const pTag = pAmt >= 0.1 ? ` +${pAmt.toFixed(1)} Piel` : '';
      const d1 = depositToHqOut(hub, hq, def, 'food', amt, fxX, fxY, 'fish', `+${amt.toFixed(1)} Com.${pTag}`, '#0284C7');
      const d2 = pAmt > 0 ? depositToHqOut(hub, hq, def, 'pelt', pAmt, fxX, fxY, 'pelt', '', '#A16207') : false;
      didDeliver = d1 || d2;
    } else if (p.hqId === 'mine_hq') {
      const baseB = hasAdjacentExploredBiome(hub, ['coal', 'iron']) ? 1.35 : 0.85;
      const fieldB = 1 + getFieldProdBonus(hub, ['coal', 'iron']);
      const cAmt = Number((7.0 * mult * ringRich * baseB * fieldB * q).toFixed(2));
      const iAmt = Number((3.8 * mult * ringRich * baseB * fieldB * q).toFixed(2));
      const gAmt = Number((3.6 * Math.min(2.2, mult) * ringRich * baseB * fieldB * q).toFixed(2));
      const d1 = depositToHqOut(hub, hq, def, 'coal', cAmt, fxX, fxY, 'coal', `+${cAmt.toFixed(1)} Carb. +${iAmt.toFixed(1)} Hier.`, '#334155');
      const d2 = depositToHqOut(hub, hq, def, 'iron', iAmt, fxX, fxY, 'iron', '', '#334155');
      if (gAmt > 0) {
        coins += gAmt;
        stats.curDayGold += gAmt;
        hq.goldAcc = (hq.goldAcc || 0) + gAmt;
        if (hq.goldAcc >= 1) {
          const wholeG = Math.floor(hq.goldAcc);
          hq.goldAcc -= wholeG;
          if (isNearCam(fxX, fxY, 260)) {
            launchFly('coin', fxX, fxY - 8, hub.cx + 115, hub.cy - 55, true);
            spawnFloat(fxX, fxY - 34, `+${wholeG}🪙 oro`, '#CA8A04', 11);
          }
        }
      }
      didDeliver = d1 || d2;
    } else if (p.hqId === 'ranch_hq') {
      // Producción compensada para abastecer almacén frente al cierre invernal por helada (<= -38°C)
      const hasHunt = hasAdjacentExploredBiome(hub, ['hunt']);
      const fb = getFieldProdBonus(hub, ['hunt']);
      const foodTargets = [0, 12.8, maxPop * 0.90, maxPop * 1.48];
      const peltTargets = [0, 3.6, maxPop * 0.27, maxPop * 0.43];
      const fDay = getBalancedHqPerWorkerDay(hq.level, foodTargets, xp, moralMult, coldMult, coffeeMult, hasHunt, fb);
      const pDay = getBalancedHqPerWorkerDay(hq.level, peltTargets, xp, moralMult, coldMult, coffeeMult, hasHunt, fb);
      const fAmt = Number((fDay * q).toFixed(2));
      const pAmt = Number((pDay * q).toFixed(2));
      const d1 = depositToHqOut(hub, hq, def, 'food', fAmt, fxX, fxY, 'meat', `+${fAmt.toFixed(1)} Com. +${pAmt.toFixed(1)} Piel`, '#B91C1C');
      const d2 = depositToHqOut(hub, hq, def, 'pelt', pAmt, fxX, fxY, 'pelt', '', '#B91C1C');
      didDeliver = d1 || d2;
    } else if (p.hqId === 'tailor_hq') {
      // 1 traje cubre 3 días (1/3 traje/hab./día): Nv.1 cubre 10 hab. (3,33/d) · Nv.3 cubre 150% pob. máx.
      const popNow = Math.max(1, getHubPeople(hub.id).length);
      const maxClothesBuf = Math.max(10, Math.ceil(popNow * 4));
      if ((st.clothes || 0) < maxClothesBuf) {
        const clothTargets = [0, 10 / 3, maxPop * 0.28, (maxPop * 1.5) / 3];
        const cDay = getBalancedHqPerWorkerDay(hq.level, clothTargets, xp, moralMult, coldMult, coffeeMult, null, 0);
        const wantPelt = (cDay / 1.5) * q;
        const want = Math.min(ib.pelt || 0, wantPelt);
        if (want >= 0.08) {
          const made = Number((want * 1.5).toFixed(2));
          if (depositToHqOut(hub, hq, def, 'clothes', made, fxX, fxY, 'clothes', `+${made.toFixed(1)} Traj.`, '#7C3AED')) {
            ib.pelt = Math.max(0, Number(((ib.pelt || 0) - want).toFixed(3)));
            didDeliver = true;
          }
        }
      } else {
        didDeliver = true;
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
      // Forma colonos libres hasta SCHOOL_XP_CAPS[hq.level] siguiendo la curva logarítmica
      const targetXp = SCHOOL_XP_CAPS[hq.level] || 0;
      const targetDeliv = xpToDeliveries(targetXp);
      const maxStudents = 3 * hq.level;
      const gainDeliv = Math.max(2, Math.ceil(3.5 * mult));
      let trained = 0;
      let leveled = 0;
      for (let i = 0; i < people.length && trained < maxStudents; i++) {
        const stP = people[i];
        if (stP.hubId !== hub.id || stP.hqId || stP.deliveries >= targetDeliv) continue;
        const beforeXp = deliveriesToXp(stP.deliveries);
        stP.deliveries = Math.min(targetDeliv, stP.deliveries + gainDeliv);
        const afterXp = deliveriesToXp(stP.deliveries);
        if (afterXp > beforeXp) leveled++;
        trained++;
      }
      if (leveled > 0 && isNearCam(hub.cx + def.dx, hub.cy + def.dy)) {
        spawnFloat(hub.cx + def.dx, hub.cy + def.dy - 24, `📚 +${leveled} XP`, '#2563EB', 11);
      }
      // El maestro siempre cobra su salario diario aunque la clase ya esté formada (sumidero sano)
      didDeliver = true;
    } else if (p.hqId === 'chapel_hq') {
      // Capilla / Parroquia / Iglesia: reconforta a los colonos con menor moral y cobra salario de servicio
      const maxCare = 3 * hq.level;
      const boost = [0, 1.2, 1.8, 2.4][hq.level] || 1.2;
      const list = people
        .filter((cp) => cp.hubId === hub.id && cp.moral < 95)
        .sort((a, b) => a.moral - b.moral);
      let helped = 0;
      for (let i = 0; i < Math.min(maxCare, list.length); i++) {
        const capM = list[i].houseIdx === -1 ? 82 : (hub.houses[list[i].houseIdx] && hub.houses[list[i].houseIdx].level === 3 ? 100 : 94);
        if (list[i].moral < capM) {
          list[i].moral = Math.min(capM, list[i].moral + boost);
          helped++;
        }
      }
      if (helped > 0 && isNearCam(hub.cx + def.dx, hub.cy + def.dy)) {
        spawnFloat(hub.cx + def.dx, hub.cy + def.dy - 24, `⛪ +moral (${helped})`, '#6D28D9', 10.5);
      }
      didDeliver = true;
    } else if (p.hqId === 'export_hq' && !hub.isMain) {
      // En puestos secundarios: Trineos de perros — mensajería y envío directo con el depósito central
      const mainHub = getMainHub();
      const cap = Math.max(2, Math.ceil((6 + hq.level * 4) * Math.min(1.8, mult) * q));
      const res = mainHub ? runDogSledCourier(hub, mainHub, cap) : { sent: 0, fetched: 0, lastKey: null };
      const hqX = hub.cx + def.dx;
      const hqY = hub.cy + def.dy;
      if (res.sent + res.fetched > 0) {
        if (isNearCam(hqX, hqY)) {
          const parts = [];
          if (res.sent > 0) parts.push(`↗${res.sent}`);
          if (res.fetched > 0) parts.push(`↙${res.fetched}`);
          spawnFloat(hqX, hqY - 22, `🛷 ${parts.join(' ')} base`, '#059669', 10.8);
        }
        didDeliver = true;
      } else {
        // Turno de mantenimiento de jauría / enlace
        didDeliver = true;
      }
    } else if (p.hqId === 'export_hq') {
      // Campo base: Muelles de carga (único punto de exportación/importación exterior por río o costa)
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
      const popHub = Math.max(1, getHubPeople(hub.id).length);
      for (let i = 0; i < impNeeds.length && impCap > 0; i++) {
        const req = impNeeds[i];
        const unitPrice = getImportPrice(req.key);
        const want = Math.min(req.qty, impCap);
        const coinFloor = req.urgent ? 4 : Math.max(EXCLUSIVE_IMPORTS.includes(req.key) ? 85 : 55, popHub * 4);
        const spendable = req.urgent
          ? Math.max(0, Math.floor(barterLeft + Math.max(0, (coins - coinsSpent) - coinFloor)))
          : Math.max(0, Math.floor((coins + barterLeft - coinsSpent) - coinFloor));
        const maxBuy = Math.min(want, Math.floor(spendable / unitPrice));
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
            ? `⚓ Trueque +${importedUnits} · +${barterLeft}🪙`
            : `⚓ Trueque +${importedUnits}`;
          spawnFloat(hqX, hqY - 22, lbl, '#0369A1', 11.2);
        }
        didDeliver = true;
      } else if (surplusCoins > 0) {
        if (isNearCam(hqX, hqY)) {
          launchFly('coin', hqX, hqY - 10, hub.cx + 115, hub.cy - 55, true);
          spawnFloat(hqX, hqY - 20, `+${surplusCoins}🪙 muelle`, '#0369A1', 11.5);
        }
        didDeliver = true;
      } else if (importedUnits > 0) {
        const tag = lastImpKey && RES_INFO[lastImpKey] ? RES_INFO[lastImpKey].short : 'Cerv.';
        emitDeliveryFx(hub, fxX, fxY, lastImpKey || 'beer', `+${importedUnits} ${tag}`, '#CA8A04');
        didDeliver = true;
      }
    } else if (p.hqId === 'scout_hq') {
      // Caza menor regular (sin desequilibrar pesca/ganadería) + exploración pausada escalada por distancia
      const cap = HQ_XP_CAPS[hq.level] || 9;
      const xpFrac = cap > 0 ? Math.max(0, Math.min(1, xp / cap)) : 0;
      const huntMult = (0.85 + 0.15 * xpFrac) * moralMult * coldMult * coffeeMult;
      const fAmt = Number((2.0 * huntMult * q).toFixed(2));
      const pAmt = Number((1.2 * huntMult * q).toFixed(2));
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
      p.deliveries += 0.75; // 4 × 0.75 = 3 entregas/jornada (progreso con desaceleración logarítmica)
      const econ = workerEconSpec(xp);
      const pay = Math.min(wage, Math.max(0, coins));
      const taxBack = Number((pay * econ.taxRate).toFixed(3));
      const netPocket = Math.max(0, pay - taxBack);
      coins = coins - pay + taxBack;
      p.pocket = Math.min(32, Number(((p.pocket || 0) + netPocket).toFixed(2)));
      stats.curDayWages += pay;
      stats.curDayTaxes += taxBack;
      if (pay + 0.01 < wage) {
        p.moral = Math.max(10, p.moral - 2);
      }
      checkMilestones();
    }
  }

  function tryUpgradeHousingFor(p, hub) {
    if (!p.hqId) return;
    const hq = hub.hqs[p.hqId];
    const xp = workerXp(p, hq ? hq.level : 1);
    const g = p.growth || 0;
    const curRent = p.houseIdx >= 0 && hub.houses[p.houseIdx].level > 0
      ? HOUSE_LEVELS[hub.houses[p.houseIdx].level].rent : 0;

    let bestIdx = p.houseIdx;
    let bestRent = curRent;
    for (let i = 0; i < hub.houses.length; i++) {
      const h = hub.houses[i];
      if (h.level <= 0) continue;
      const spec = HOUSE_LEVELS[h.level];
      if (spec.rent <= bestRent) continue;
      const qualified = h.level === 1 || (h.level === 2 ? (xp >= 4 || g >= 25) : (xp >= 10 || g >= 50));
      if (qualified && countHouseTenants(hub.id, i) < spec.cap) {
        bestIdx = i;
        bestRent = spec.rent;
      }
    }
    if (bestIdx !== p.houseIdx) {
      p.houseIdx = bestIdx;
    }
  }

  function runPersonConsumption(p, hub) {
    const st = hub.stock;
    const season = getSeasonInfo(day);
    tryUpgradeHousingFor(p, hub);

    // El efecto térmico del café dura 2 días tras tomarlo
    p.coffeeDays = Math.max(0, (p.coffeeDays || 0) - 1);
    p.coffeeBuff = p.coffeeDays > 0;

    let satisfied = 0;
    let totalChecks = 1; // comida siempre
    let salesBill = 0;
    let rentBill = 0;

    // 1. COMIDA
    if (st.food >= 1) {
      st.food -= 1;
      salesBill += PRICES.food;
      p.hungryDays = 0;
      satisfied++;
    } else {
      p.hungryDays += 1;
    }

    // 2. VIVIENDA (alquiler) y 3. CALOR DOMÉSTICO (Refugio es gratis)
    if (p.houseIdx >= 0) {
      const h = hub.houses[p.houseIdx];
      const spec = h && h.level > 0 ? HOUSE_LEVELS[h.level] : null;
      if (!spec) {
        p.houseIdx = -1;
      } else {
        totalChecks += 2;
        rentBill += spec.rent;
        satisfied++;

        // Calor doméstico: el inquilino compra combustible (el más abundante) y lo lleva a su casa
        const fuelScale = 1 - spec.heatDisc;
        const coalNeed = 0.25 * fuelScale;
        const woodNeed = 0.55 * fuelScale;
        const buyFuel = pickMostAbundantFuel(st, woodNeed, coalNeed);
        if (buyFuel) {
          const needAmt = buyFuel === 'coal' ? coalNeed : woodNeed;
          st[buyFuel] = Math.max(0, Number(((st[buyFuel] || 0) - needAmt).toFixed(2)));
          salesBill += PRICES.heat;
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

    // 4. TRAJES (cada 3 días; 2d en invierno polar)
    p.clothesDays = Math.max(0, p.clothesDays - 1);
    if (p.clothesDays <= 0) {
      if (getHubTempC(hub) <= -14) totalChecks++;
      if (st.clothes >= 1) {
        st.clothes -= 1;
        salesBill += PRICES.clothes;
        p.clothesDays = season.id === 'winter' ? 2 : 3;
        satisfied++;
      }
    } else {
      satisfied += 0.35;
    }

    // 5. OCIO LOCAL (~cada 2 días)
    if (st.leisure >= 1 && ((day + p.id) % 2 === 0 || p.moral < 78)) {
      st.leisure -= 1;
      salesBill += PRICES.leisure;
      p.moral = Math.min(100, p.moral + 6);
    }

    // 6. BIENES EXCLUSIVOS IMPORTADOS (rotación: cerveza / café / especias ~1 vez cada 3-4 días por persona)
    const luxSlot = (day + p.id) % 4;
    if (luxSlot === 0 && st.beer >= 1) {
      st.beer -= 1;
      salesBill += PRICES.beer;
      p.moral = Math.min(100, p.moral + 6);
    } else if (luxSlot === 1 && st.coffee >= 1) {
      st.coffee -= 1;
      salesBill += PRICES.coffee;
      p.moral = Math.min(100, p.moral + 5);
      p.coffeeDays = 2;
      p.coffeeBuff = true;
    } else if (luxSlot === 2 && st.spices >= 1) {
      st.spices -= 1;
      salesBill += PRICES.spices;
      p.moral = Math.min(100, p.moral + 4);
    }

    // Economía circular + ahorro: primero aparta ahorro del nivel, el resto vuelve al pueblo sin crear monedas
    const chEff = getHubChapelEffect(hub);
    p.stayDays = (p.stayDays || 0) + 1;
    const hqObj = p.hqId && hub.hqs ? hub.hqs[p.hqId] : null;
    const curXp = p.hqId && hqObj ? workerXp(p, hqObj.level) : workerXp(p, 0);
    const econ = workerEconSpec(curXp);
    let saveGain = p.hqId ? econ.saveDay : 0;
    if (p.hungryDays > 0) saveGain *= 0.2;
    if (chEff.growthSlow > 0) saveGain *= (1 - chEff.growthSlow);
    const prevSav = Number(p.savings) || 0;
    const pocketNow = Number(p.pocket) || 0;
    const actualSave = Math.min(saveGain, Math.max(0, SAVINGS_GOAL - prevSav), pocketNow);
    p.savings = Math.min(SAVINGS_GOAL, Number((prevSav + actualSave).toFixed(2)));
    stats.curDaySavings += actualSave;
    p.growth = Math.min(100, Number(((p.savings / SAVINGS_GOAL) * 100).toFixed(2)));

    const totalBill = salesBill + rentBill;
    const dispPocket = Math.max(0, pocketNow - actualSave);
    const paidBack = Math.min(totalBill, dispPocket);
    p.pocket = Math.max(0, Number((dispPocket - paidBack).toFixed(2)));
    if (paidBack > 0 && totalBill > 0) {
      const rentPaid = paidBack * (rentBill / totalBill);
      const salesPaid = paidBack - rentPaid;
      coins += paidBack;
      stats.curDaySales += salesPaid;
      stats.curDayRent += rentPaid;
    }

    // Ajuste de moral diaria (Refugio tiene techo de moral 78%, ampliable ligeramente por fe)
    const ratio = satisfied / Math.max(1, totalChecks);
    const maxMoral = p.houseIdx === -1 ? (chEff.lvl > 0 ? 82 : 78) : (hub.houses[p.houseIdx].level === 3 ? 100 : (chEff.lvl > 0 ? 95 : 92));
    if (p.hungryDays > 0) p.moral = Math.max(5, p.moral - 14);
    else if (ratio >= 0.85) p.moral = Math.min(maxMoral, p.moral + 4 + chEff.moralBonus);
    else p.moral = Math.max(15, Math.min(maxMoral, p.moral - 4 + chEff.moralBonus * 0.6));
  }

  function onNewDay() {
    const prevSeason = getSeasonInfo(day);
    day += 1;
    const curSeason = getSeasonInfo(day);
    if (curSeason.id !== prevSeason.id) {
      showToast(curSeason.toast);
    }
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
    stats.lastDayTaxes = Math.round(stats.curDayTaxes);
    stats.lastDaySales = Math.round(stats.curDaySales);
    stats.lastDayRent = Math.round(stats.curDayRent);
    stats.lastDayMaint = Math.round(stats.curDayMaint);
    stats.lastDayExports = Math.round(stats.curDayExports);
    stats.lastDayImports = Math.round(stats.curDayImports);
    stats.lastDayTrade = Math.round(stats.curDayTrade);
    stats.lastDayGold = Math.round(stats.curDayGold);
    stats.lastDaySavings = Math.round(stats.curDaySavings);
    stats.curDayWages = 0;
    stats.curDayTaxes = 0;
    stats.curDaySales = 0;
    stats.curDayRent = 0;
    stats.curDayMaint = 0;
    stats.curDayExports = 0;
    stats.curDayImports = 0;
    stats.curDayTrade = 0;
    stats.curDayGold = 0;
    stats.curDaySavings = 0;

    // Inmigración estacional al Refugio comunitario según atractivo (escuela, ocio, comida y combustible)
    for (let i = 0; i < hubs.length; i++) {
      const hub = hubs[i];
      const shelterUsed = countShelterTenants(hub.id);
      const hubPplList = getHubPeople(hub.id);
      const popNow = hubPplList.length;
      const freeNow = hubPplList.filter((pp) => !pp.hqId).length;
      let totalJobs = 0;
      for (let j = 0; j < HQ_DEFS.length; j++) {
        const q = hub.hqs[HQ_DEFS[j].id];
        if (q && q.level > 0) totalJobs += (HQ_WORKER_CAPS[q.level] || 0);
      }
      const freeCap = Math.max(3, Math.round(totalJobs * 0.22));
      const maxPop = getHubMaxPop(hub);
      const att = computeHubAttractiveness(hub, day);
      if (hub.frozen || hub.heat < 45) {
        hub.lastImmMsg = 'Falta calor (mín. 45%)';
      } else if (shelterUsed >= hub.shelterCap || popNow >= maxPop) {
        hub.lastImmMsg = 'Sin plazas en el Refugio';
      } else if (freeNow >= freeCap) {
        hub.lastImmMsg = 'Sin vacantes laborales';
      } else if (hub.stock.food < 3) {
        hub.lastImmMsg = 'Falta comida (mín. 3)';
      } else if (curSeason.immigMult <= 0) {
        hub.lastImmMsg = `Pasos cerrados · abre en ${curSeason.daysUntilThaw}d`;
      } else {
        const paceMul = freeNow >= freeCap - 1 ? 0.5 : 1;
        hub.immigProg += att.dailyGain * paceMul;
        let arrived = 0;
        let curFree = freeNow;
        while (hub.immigProg >= 1 && countShelterTenants(hub.id) < hub.shelterCap && getHubPeople(hub.id).length < maxPop && curFree < freeCap) {
          hub.immigProg -= 1;
          arrived++;
          curFree++;
          const schoolXp = getHubSchoolTargetXp(hub);
          const startDeliv = xpToDeliveries(schoolXp);
          createPerson(hub.id, startDeliv, 0);
          hub.immigArrived = (hub.immigArrived || 0) + 1;
          stats.arrived = (stats.arrived || 0) + 1;
          if (isNearCam(hub.cx - 125, hub.cy - 55)) {
            spawnFloat(
              hub.cx - 125,
              hub.cy - 82,
              schoolXp > 0 ? `+1 emigrante (XP ${schoolXp})` : '+1 emigrante',
              '#1D4ED8',
              13
            );
          }
        }
        hub.lastImmMsg = arrived > 0
          ? `+${arrived} emigrante${arrived > 1 ? 's' : ''} (${curSeason.name})`
          : `Atractivo ${att.total}/100 · +${Math.round(att.dailyGain * 100)}%/d`;
      }
    }

    // Abandono si alguien lleva 3+ días hambriento (solo si quedan > 2 en el asentamiento)
    for (let i = people.length - 1; i >= 0; i--) {
      const p = people[i];
      if (p.hungryDays >= 3 && people.length > 2) {
        people.splice(i, 1);
        showToast('Un habitante abandonó el pueblo por falta de comida');
      }
    }

    // Marcha al reunir bolsa de 500🪙 (nunca más rápido que el ritmo de llegadas; máx. 1 por núcleo)
    for (let hIdx = 0; hIdx < hubs.length && people.length > 2; hIdx++) {
      const hub = hubs[hIdx];
      const att = computeHubAttractiveness(hub, day);
      const annualDailyImm = Math.max(0.05, att.baseRate * 0.381); // factor medio anual (9.15/24)
      const minGapDays = Math.max(3, Math.ceil(1.15 / annualDailyImm));
      const popNow = getHubPeople(hub.id).length;
      const gapOk = (day - (hub.lastDepartDay || -99)) >= minGapDays;
      const arrivalBalanceOk = (hub.departedTotal || 0) < (hub.immigArrived || 0) || (curSeason.immigMult > 0 && popNow > 4);
      if (!gapOk || !arrivalBalanceOk) continue;

      let leaveIdx = -1;
      let bestSavings = -1;
      let bestStay = -1;
      for (let i = 0; i < people.length; i++) {
        const p = people[i];
        const sav = p.savings || 0;
        if (p.hubId !== hub.id || sav < SAVINGS_GOAL) continue;
        if (sav > bestSavings || (sav === bestSavings && (p.stayDays || 0) > bestStay)) {
          leaveIdx = i;
          bestSavings = sav;
          bestStay = p.stayDays || 0;
        }
      }
      if (leaveIdx >= 0 && people.length > 2) {
        const departed = people.splice(leaveIdx, 1)[0];
        if (departed.houseIdx >= 0) {
          // Liberar plaza en Refugio trasladando a alguien al solar vacante si hay sitio
          const mover = people.find((pp) => pp.hubId === hub.id && pp.houseIdx === -1);
          if (mover) mover.houseIdx = departed.houseIdx;
        }
        const hqRef = departed.hqId && HQ_MAP[departed.hqId] ? HQ_MAP[departed.hqId] : null;
        const tierLabel = hqRef ? rankName(workerXp(departed, (hub.hqs[departed.hqId] && hub.hqs[departed.hqId].level) || 1)) : 'colono';
        const roleTxt = hqRef
          ? `${tierLabel.toLowerCase()} de ${getHqDisplay(hqRef, hub).name}`
          : 'colono libre';
        const yearsTxt = formatDaysCompact((departed.stayDays || 0) / YEAR_DAYS);
        hub.immigProg = Number(((hub.immigProg || 0) + 0.25).toFixed(3));
        hub.departedTotal = (hub.departedTotal || 0) + 1;
        hub.lastDepartDay = day;
        stats.departed = (stats.departed || 0) + 1;
        const slotNote = departed.hqId ? ' · plaza libre' : '';
        showToast(`🧳 Un ${roleTxt} reunió ${SAVINGS_GOAL}🪙 (${yearsTxt} años en ${hub.name}) y se marchó${slotNote}`);
        if (isNearCam(hub.cx - 125, hub.cy - 55)) {
          spawnFloat(hub.cx - 125, hub.cy - 68, `🧳 ${SAVINGS_GOAL}🪙 · retiro`, '#0369A1', 12);
        }
        runSeasonalAndAutoReassign(hub, departed.hqId);
      }
    }

    // Relevo estacional (cierres de Pesca/Ganadería por helada) y asignación automática según prioridad
    for (let i = 0; i < hubs.length; i++) {
      runSeasonalAndAutoReassign(hubs[i], null);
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
        gearV: 2,
        worldSeed, elapsed: Math.floor(elapsed), day, dayTime: Number(dayTime.toFixed(2)),
        coins: Math.floor(coins),
        bagLvl, bootsLvl, cartLvl: 0, rangeLvl,
        px: Math.round(player.x), py: Math.round(player.y),
        php: Math.round(player.hp),
        pStack: player.stack.slice(0, 60),
        hubs: hubs.map((h) => ({
          id: h.id, name: h.name, gx: h.gx, gy: h.gy, isMain: h.isMain,
          heat: Number(h.heat.toFixed(1)), frozen: h.frozen, shelterCap: h.shelterCap,
          allowOvertime: h.allowOvertime !== false,
          autoReassign: h.autoReassign !== false,
          prioPreset: h.prioPreset || 'balanced',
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
            goldAcc: Number((h.hqs[k].goldAcc || 0).toFixed(2)),
            ob: h.hqs[k].outBuf || {}, ib: h.hqs[k].inBuf || {}
          }])),
          immigProg: Number(h.immigProg.toFixed(2)),
          immArr: h.immigArrived || 0,
          depTot: h.departedTotal || 0,
          lastDep: typeof h.lastDepartDay === 'number' ? h.lastDepartDay : -99
        })),
        people: people.map((p) => ({
          hubId: p.hubId, shift: p.shift, hqId: p.hqId, houseIdx: p.houseIdx,
          tempFromHq: p.tempFromHq || null,
          deliveries: Number((p.deliveries || 0).toFixed(2)),
          savings: Number((p.savings || 0).toFixed(2)),
          pocket: Number((p.pocket || 0).toFixed(2)),
          growth: Number((p.growth || 0).toFixed(2)),
          stayDays: p.stayDays || 0,
          coffeeBuff: Boolean(p.coffeeBuff),
          coffeeDays: p.coffeeDays || 0,
          clothesDays: p.clothesDays,
          moral: Math.round(p.moral), hungryDays: p.hungryDays,
          lastWorkDay: p.lastWorkDay, workQuarter: p.workQuarter || 0,
          lastShopDay: p.lastShopDay, lastOtDay: typeof p.lastOtDay === 'number' ? p.lastOtDay : -1
        })),
        parties: expansionParties,
        routes: tradeRoutes.map((r) => ({ aId: r.aId, bId: r.bId, x: Math.round(r.x), y: Math.round(r.y), dir: r.dir, carrying: r.carrying, amount: r.amount, lastProfit: r.lastProfit })),
        sectors: secArr,
        stats,
        milestonesDone,
        tradeRules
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
      const rawBag = Number(p.bagLvl) || 0;
      const rawCart = Number(p.cartLvl) || 0;
      if (Number(p.gearV) >= 2) {
        bagLvl = Math.max(0, Math.min(PLAYER_UPGS.bag.length - 1, rawBag));
      } else {
        // Migración retrocompatible: antigua Mochila/Trineo/Carreta → Mochila (0) / Trineo I (1) / Trineo II (2)
        bagLvl = (rawCart >= 2 || rawBag >= 3) ? 2 : ((rawCart >= 1 || rawBag >= 1) ? 1 : 0);
      }
      bootsLvl = Math.max(0, Math.min(PLAYER_UPGS.boots.length - 1, Number(p.bootsLvl) || 0));
      cartLvl = 0;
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
      tradeRules = {
        export: (p.tradeRules && p.tradeRules.export && typeof p.tradeRules.export === 'object') ? p.tradeRules.export : {},
        import: (p.tradeRules && p.tradeRules.import && typeof p.tradeRules.import === 'object') ? p.tradeRules.import : {}
      };
      focusedHqId = null;
      focusedHouseIdx = null;
      stats = Object.assign({
        exportsDone: 0, importsDone: 0, steelMade: 0, sectorsRevealed: 0, departed: 0, arrived: 0,
        lastDayWages: 0, lastDayTaxes: 0, lastDaySales: 0, lastDayRent: 0, lastDayMaint: 0, lastDayExports: 0, lastDayImports: 0, lastDayTrade: 0, lastDayGold: 0, lastDaySavings: 0,
        curDayWages: 0, curDayTaxes: 0, curDaySales: 0, curDayRent: 0, curDayMaint: 0, curDayExports: 0, curDayImports: 0, curDayTrade: 0, curDayGold: 0, curDaySavings: 0
      }, p.stats || {});

      // Reconstruir núcleos (compatible con guardados v2 previos sin school_hq/building/allowOvertime)
      for (let i = 0; i < p.hubs.length; i++) {
        const hd = p.hubs[i];
        const h = createHub(hd.gx, hd.gy, Boolean(hd.isMain), hd.stock, hd.name);
        h.heat = Math.max(0, Math.min(100, Number(hd.heat) || 60));
        h.frozen = Boolean(hd.frozen);
        h.allowOvertime = hd.allowOvertime !== false;
        h.autoReassign = hd.autoReassign !== false;
        h.prioPreset = hd.prioPreset && PRIO_PRESETS[hd.prioPreset] ? hd.prioPreset : 'balanced';
        h.immigProg = Number(hd.immigProg) || 0;
        h.immigArrived = Math.max(0, Number(hd.immArr) || 0);
        h.departedTotal = Math.max(0, Number(hd.depTot) || 0);
        h.lastDepartDay = typeof hd.lastDep === 'number' ? hd.lastDep : -99;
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
              h.hqs[k].goldAcc = Number(qd.goldAcc) || 0;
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
              if (amt <= 0) continue;
              if (rk === 'imports') {
                const sh = Math.floor(amt / 3);
                const rm = amt - sh * 3;
                h.stock.beer += sh + (rm >= 1 ? 1 : 0);
                h.stock.coffee += sh + (rm >= 2 ? 1 : 0);
                h.stock.spices += sh;
              } else if (Object.prototype.hasOwnProperty.call(h.stock, rk)) {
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
      const allowLegacySouth = p.hubs.some((hd) => Number(hd.gy) > COAST_MAX_GY);
      if (Array.isArray(p.sectors)) {
        for (let i = 0; i < p.sectors.length; i++) {
          const sd = p.sectors[i];
          if (!allowLegacySouth && Number(sd.gy) > COAST_MAX_GY) continue;
          const s = createSector(sd.gx, sd.gy, Boolean(sd.ex), allowLegacySouth);
          if (!s) continue;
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
          const deliv = Number(pd.deliveries) || 0;
          const loadedSavings = typeof pd.savings === 'number'
            ? Math.max(0, Math.min(SAVINGS_GOAL, pd.savings))
            : (typeof pd.growth === 'number'
              ? Math.max(0, Math.min(SAVINGS_GOAL, (pd.growth / 100) * SAVINGS_GOAL * 0.5))
              : 0);
          const per = createPerson(hId, deliv, loadedSavings);
          per.pocket = typeof pd.pocket === 'number' ? Math.max(0, Math.min(32, pd.pocket)) : 8;
          per.stayDays = Math.max(0, Number(pd.stayDays) || 0);
          per.coffeeBuff = Boolean(pd.coffeeBuff);
          per.coffeeDays = Number(pd.coffeeDays) || (per.coffeeBuff ? 1 : 0);
          per.shift = (Number(pd.shift) || 0) % 3;
          const rawHqId = (pd.hqId === 'import_hq' || pd.hqId === 'trade_hq') ? 'export_hq' : pd.hqId;
          const targetHqObj = rawHqId ? hubs[hId].hqs[rawHqId] : null;
          if (targetHqObj && targetHqObj.level > 0) {
            const assignedNow = getHubWorkersAt(hId, rawHqId);
            per.hqId = assignedNow < targetHqObj.level ? rawHqId : null;
          } else {
            per.hqId = null;
          }
          per.tempFromHq = pd.tempFromHq && hubs[hId].hqs[pd.tempFromHq] ? pd.tempFromHq : null;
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

      const maxY = getMaxAllowedY();
      player.x = Number(p.px) || 0;
      player.y = Math.min(maxY, Number(p.py) || 40);
      player.hp = typeof p.php === 'number' ? Math.max(1, Math.min(player.maxHp, Number(p.php))) : player.maxHp;
      player.coldWarnCd = 0;
      player.dmgFxCd = 0;
      player.rescuedCd = 0;
      player.stopTime = 0;
      player.inCamp = isPointInsideWarmCamp(player.x, player.y);
      player.sledX = player.x - 25;
      player.sledY = Math.min(maxY + 4, player.y);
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
    focusedHqId = null;
    focusedHouseIdx = null;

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
    tradeRules = { export: {}, import: {} };
    nextPersonId = 1;
    nextPartyId = 1;
    nextRouteId = 1;
    nextShiftIdx = 0;

    stats = {
      exportsDone: 0, importsDone: 0, steelMade: 0, sectorsRevealed: 0, departed: 0, arrived: 0,
      lastDayWages: 0, lastDayTaxes: 0, lastDaySales: 0, lastDayRent: 0, lastDayMaint: 0, lastDayExports: 0, lastDayImports: 0, lastDayTrade: 0, lastDayGold: 0, lastDaySavings: 0,
      curDayWages: 0, curDayTaxes: 0, curDaySales: 0, curDayRent: 0, curDayMaint: 0, curDayExports: 0, curDayImports: 0, curDayTrade: 0, curDayGold: 0, curDaySavings: 0
    };

    // Núcleo 1 (centro) con stock inicial cómodo para sostener los primeros 3 días de obra
    createHub(0, 0, true, { wood: 20, coal: 6, iron: 0, pelt: 2, food: 18, clothes: 2, tools: 0, steel: 0, leisure: 2, beer: 0, coffee: 0, spices: 0 });
    // Bosque (-1,0) y Lago (+1,0) ya explorados pero alejados; Norte/Sur en niebla
    createSector(-1, 0, true);
    createSector(1, 0, true);
    ensureFrontierAround(-1, 0);
    ensureFrontierAround(1, 0);

    // 4 habitantes iniciales escalonados ligeramente en ahorro para evitar retiros simultáneos
    for (let i = 0; i < 4; i++) createPerson(0, 0, i * 35);

    player.x = 0;
    player.y = 44;
    player.sledX = -25;
    player.sledY = 44;
    player.vx = 0;
    player.vy = 0;
    player.stopTime = 0;
    player.stack = [];
    player.dropCd = 0;
    player.buildCd = 0;
    player.hammerFxCd = 0;
    player.lockToastCd = 0;
    player.hp = player.maxHp;
    player.coldWarnCd = 0;
    player.dmgFxCd = 0;
    player.rescuedCd = 0;
    player.inCamp = true;
    clearAutoGather();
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
        showToast('🌬 ¡Ventisca! Sin recolección exterior · resguárdate en el campamento');
      }
    }

    // 1. Movimiento del jugador (WASD/flechas o joystick virtual táctil)
    if (player.rescuedCd > 0) player.rescuedCd = Math.max(0, player.rescuedCd - dt);
    if (player.coldWarnCd > 0) player.coldWarnCd = Math.max(0, player.coldWarnCd - dt);
    if (player.dmgFxCd > 0) player.dmgFxCd = Math.max(0, player.dmgFxCd - dt);
    if (player.lockToastCd > 0) player.lockToastCd = Math.max(0, player.lockToastCd - dt);

    const cap = getBagCap();
    let ix = 0;
    let iy = 0;
    let manualControl = false;
    if (player.rescuedCd <= 0) {
      if (keys.left) ix -= 1;
      if (keys.right) ix += 1;
      if (keys.up) iy -= 1;
      if (keys.down) iy += 1;
      if (joy.active && (Math.abs(joy.dx) > 0.06 || Math.abs(joy.dy) > 0.06)) {
        ix = joy.dx;
        iy = joy.dy;
      }
      if (Math.hypot(ix, iy) > 0.05) {
        manualControl = true;
        if (player.gatherQueue.length > 0) clearAutoGather();
      } else if (player.gatherQueue.length > 0 && hasMaxSledAndDogs()) {
        if (!player.gatherState) {
          player.gatherState = Object.assign({ phase: player.stack.length >= cap ? 'returning' : 'to_sector', waitSec: 0 }, player.gatherQueue[0]);
        }
        const gs = player.gatherState;
        const tSec = sectors.get(skey(gs.gx, gs.gy));
        const curT = getAmbientTempAt(player.x, player.y);
        const curBlocked = isPlayerGatherBlocked(curT);
        if (!tSec || !tSec.explored || (gs.phase === 'to_sector' && (curBlocked || player.hp < 35))) {
          if (player.stack.length > 0) {
            gs.phase = 'returning';
          } else {
            clearAutoGather();
            if (curBlocked || player.hp < 35) showToast('❄ Clima extremo o frío: trineo automático cancelado');
          }
        }
        if (player.gatherState && player.gatherState.phase === 'to_sector') {
          if (player.stack.length >= cap) {
            gs.phase = 'returning';
          } else {
            let bestNode = null;
            let bestNd = Infinity;
            for (let ni = 0; ni < tSec.nodes.length; ni++) {
              const nd = tSec.nodes[ni];
              if (!nd.ready) continue;
              const d = Math.hypot(nd.x - player.x, nd.y - player.y);
              if (d < bestNd) { bestNd = d; bestNode = nd; }
            }
            if (bestNode) {
              gs.waitSec = 0;
              const dxN = bestNode.x - player.x;
              const dyN = bestNode.y - player.y;
              const dN = Math.hypot(dxN, dyN);
              if (dN > 8) { ix = dxN / dN; iy = dyN / dN; }
            } else {
              gs.waitSec = (gs.waitSec || 0) + dt;
              if (player.stack.length > 0 && gs.waitSec >= 1.2) {
                gs.phase = 'returning';
              } else if (gs.waitSec >= 6.0) {
                player.gatherQueue.shift();
                player.gatherState = player.gatherQueue.length ? Object.assign({ phase: 'to_sector', waitSec: 0 }, player.gatherQueue[0]) : null;
              } else {
                const dxC = tSec.cx - player.x;
                const dyC = tSec.cy - player.y;
                const dC = Math.hypot(dxC, dyC);
                if (dC > 34) { ix = dxC / dC; iy = dyC / dC; }
              }
            }
          }
        }
        if (player.gatherState && player.gatherState.phase === 'returning') {
          const retHub = getNearestHub(player.x, player.y).hub || hubs[0];
          if (retHub) {
            const needFuelDrop = retHub.heat < 45 && player.stack.some((rk) => rk === 'coal' || rk === 'wood');
            const tx = needFuelDrop ? retHub.cx : (retHub.cx + 115);
            const ty = needFuelDrop ? (retHub.cy - 70) : (retHub.cy - 55);
            const dxW = tx - player.x;
            const dyW = ty - player.y;
            const dW = Math.hypot(dxW, dyW);
            if (dW > 22) {
              ix = dxW / dW;
              iy = dyW / dW;
            } else {
              ix = 0;
              iy = 0;
              if (player.stack.length === 0) {
                player.gatherQueue.shift();
                if (player.gatherQueue.length > 0) {
                  player.gatherState = Object.assign({ phase: 'to_sector', waitSec: 0 }, player.gatherQueue[0]);
                } else {
                  player.gatherState = null;
                  spawnFloat(player.x, player.y - 30, '🛷 Vueltas completadas', '#059669', 11.5);
                }
              }
            }
          }
        }
      }
    }
    const ilen = Math.hypot(ix, iy);
    if (ilen > 1) { ix /= ilen; iy /= ilen; }
    const loadRatio = player.stack.length / Math.max(1, cap);
    const sp = getPlayerSpeed() * (1 - getWeightSlowdown() * loadRatio);
    player.vx = ix * sp;
    player.vy = iy * sp;
    player.x += player.vx * dt;
    player.y = Math.min(getMaxAllowedY(), player.y + player.vy * dt);

    // Limitar suavemente a la línea de costa sur (mar polar) y exigir estar parado para empezar a descargar
    if (ilen > 0.05) {
      player.angle = Math.atan2(player.vy, player.vx);
      player.bob += dt * (9 + 4 * ilen);
      player.stopTime = 0;
    } else if (Math.hypot(player.vx, player.vy) <= 10) {
      player.stopTime = (player.stopTime || 0) + dt;
    } else {
      player.stopTime = 0;
    }
    if (manualControl && player.stopTime > 0) { /* noop */ }
    const canStartUnload = (player.stopTime || 0) >= 0.14;
    player.swayX += (-player.vx * 0.015 - player.swayX) * Math.min(1, dt * 8);
    player.swayY += (-player.vy * 0.015 - player.swayY) * Math.min(1, dt * 8);

    // Física suave del trineo remolcado detrás del líder (Trineo I / Trineo II)
    const sdX = player.sledX - player.x;
    const sdY = player.sledY - player.y;
    const sdLen = Math.hypot(sdX, sdY);
    const wantDist = bagLvl >= 2 ? 30 : 25;
    if (sdLen > 0.5) {
      const targetSx = player.x + (sdX / sdLen) * wantDist;
      const targetSy = player.y + (sdY / sdLen) * wantDist;
      player.sledX += (targetSx - player.sledX) * Math.min(1, dt * 11);
      player.sledY = Math.min(getMaxAllowedY() + 4, player.sledY + (targetSy - player.sledY) * Math.min(1, dt * 11));
    } else {
      player.sledX = player.x - Math.cos(player.angle) * wantDist;
      player.sledY = Math.min(getMaxAllowedY() + 4, player.y - Math.sin(player.angle) * wantDist);
    }

    // 1b. Supervivencia térmica del líder: fuera de un campamento caliente pierde puntos de vida (atenuado por equipo)
    const playerTempC = getAmbientTempAt(player.x, player.y);
    const playerGatherBlocked = isPlayerGatherBlocked(playerTempC);
    player.inCamp = isPointInsideWarmCamp(player.x, player.y);
    if (player.inCamp) {
      if (player.hp < player.maxHp) {
        const nearH = getNearestHub(player.x, player.y).hub;
        const nearFurnace = nearH && !nearH.frozen && Math.hypot(player.x - nearH.cx, player.y - (nearH.cy - 70)) < 115;
        player.hp = Math.min(player.maxHp, player.hp + (nearFurnace ? 28 : 16) * dt);
      }
    } else {
      const drain = getOutsideColdDrainPerSec(playerTempC);
      player.hp = Math.max(0, player.hp - drain * dt);
      if (player.dmgFxCd <= 0 && (playerGatherBlocked || player.hp < 55)) {
        spawnFloat(player.x, player.y - 28, `−${drain.toFixed(1)} ❤❄`, '#DC2626', 10.5);
        player.dmgFxCd = 1.6;
      }
      if (player.hp <= 0) {
        rescuePlayerFromCold();
      }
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
          } else if (Math.hypot(player.x - n.x, player.y - n.y) < 42) {
            if (playerGatherBlocked) {
              if (player.coldWarnCd <= 0) {
                const limC = getPlayerGatherMinTempC();
                const reason = gustActive > 0 ? 'Ventisca' : `${playerTempC}°C (< ${limC}°C)`;
                spawnFloat(n.x, n.y - 22, `❄ ${reason}`, '#0369A1', 10.5);
                showToast(`❄ ${reason}: no se pueden recoger recursos`);
                player.coldWarnCd = 2.6;
              }
            } else if (player.stack.length < cap) {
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
    }

    // 3. Entrega manual a Horno / Almacén / Muelle de exportación y pisado de casillas de obra
    player.dropCd = Math.max(0, player.dropCd - dt);
    player.buildCd = Math.max(0, player.buildCd - dt);
    const nearInfo = getNearestHub(player.x, player.y);
    const nearHub = nearInfo.hub;

    if (nearHub && nearInfo.dist < 420 && player.stack.length > 0 && player.dropCd <= 0 && canStartUnload) {
      // Horno del núcleo: solo descarga si el protagonista está parado (pasar por encima en movimiento no descarga)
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
      // Almacén Central: deposita cualquier recurso de la mochila estando parado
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

    // Reparto manual gratuito cuando el líder se detiene en una sede activa (vacía muelle / surte taller)
    if (nearHub && nearInfo.dist < 420 && player.dropCd <= 0 && canStartUnload) {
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

    if (!manualBuilding && player.buildCd <= 0 && canStartUnload) {
      // A) Obras al detenerse sobre el solar: cobran SOLO desde la bolsa del jugador (pasar por encima en marcha no descarga)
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
                const lockDisp = getHqDisplay(d, nearHub, nextLvl);
                showToast(`🔒 ${lockDisp.name} Nv.${nextLvl} requiere Escuela Nv.${reqSch} (arquitecto)`);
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
      const baseDrain = (0.58 + Math.abs(tempC + 6) * 0.025) * (gustActive > 0 ? 1.35 : 1) * (1 + coldHouses * 0.14);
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
          } else if ((p.hqId === 'scout_hq' || def.gatherBiomes) && getHqWeatherClosedReason(hub, p.hqId)) {
            // Refugiados en el campamento mientras la sede esté cerrada por clima/hielo/ventisca
            const ang = (p.id * 1.1) % TWO_PI;
            p.tx = hub.cx + Math.cos(ang) * 46;
            p.ty = hub.cy - 68 + Math.sin(ang) * 32;
          } else if (p.hqId === 'scout_hq') {
            const a = (p.id * 1.7 + elapsed * 0.25) % TWO_PI;
            p.tx = hub.cx + Math.cos(a) * 300;
            p.ty = Math.min(getMaxAllowedY() - 8, hub.cy + Math.sin(a) * 300);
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
                p.pocket = Math.min(32, Number(((p.pocket || 0) + pay).toFixed(2)));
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
                p.pocket = Math.min(32, Number(((p.pocket || 0) + tickWage).toFixed(2)));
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
          if (schTargetXp > 0 && schDef && p.deliveries < xpToDeliveries(schTargetXp)) {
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
                  p.pocket = Math.min(32, Number(((p.pocket || 0) + otWage).toFixed(2)));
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
                p.pocket = Math.min(32, Number(((p.pocket || 0) + otWage).toFixed(2)));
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
          wood: 14, coal: 8, food: 10, pelt: 2, iron: 0, clothes: 2, tools: 1, steel: 0, leisure: 2, beer: 0, coffee: 0, spices: 0
        });
        for (let c = 0; c < ep.colonists.length; c++) {
          const cd = ep.colonists[c];
          const per = createPerson(newHub.id, Number(cd.deliveries) || 0, Math.min(65, Number(cd.growth) || 0));
          per.stayDays = Math.max(0, Number(cd.stayDays) || 0);
          per.clothesDays = Math.max(1, Number(cd.clothesDays) || 2);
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

    // 7. Red entre asentamientos: almacenes en contacto (instantáneo) o trineos de perros con el campo base
    syncTouchingWarehouses();
    syncAutoCaravans();
    for (let i = 0; i < tradeRoutes.length; i++) {
      const r = tradeRoutes[i];
      const fromH = hubs[r.dir > 0 ? r.aId : r.bId];
      const toH = hubs[r.dir > 0 ? r.bId : r.aId];
      if (!fromH || !toH) continue;
      const secH = fromH.isMain ? toH : fromH;
      const mainH = fromH.isMain ? fromH : toH;
      const sledLvl = (secH.hqs.export_hq && secH.hqs.export_hq.level) || 0;
      const dockLvl = (mainH.hqs.export_hq && mainH.hqs.export_hq.level) || 0;
      const tx = toH.cx + 115;
      const ty = toH.cy - 55;
      const dx = tx - r.x;
      const dy = ty - r.y;
      const d = Math.hypot(dx, dy);
      const cSpeed = 62 + sledLvl * 18 + dockLvl * 8; // Más rápido según nivel de Trineos de perros
      if (d <= cSpeed * dt + 8) {
        if (r.amount > 0 && r.carrying) {
          toH.stock[r.carrying] = Number(((toH.stock[r.carrying] || 0) + r.amount).toFixed(2));
          const distBonus = Math.min(0.45, 0.18 + Math.hypot(toH.gx - fromH.gx, toH.gy - fromH.gy) * 0.08);
          const baseVal = RES_INFO[r.carrying].expVal || RES_INFO[r.carrying].importPrice || 2;
          const profit = Math.max(2, Math.round(r.amount * baseVal * distBonus));
          coins += profit;
          r.lastProfit = profit;
          stats.curDayTrade += profit;
          if (isNearCam(tx, ty)) spawnFloat(tx, ty - 28, `🛷 +${r.amount} ${RES_INFO[r.carrying].short}`, '#059669', 11);
        }
        r.dir *= -1;
        const src = toH;
        const dst = fromH;
        let pickK = null;
        let pickScore = 0;
        // Desde el campo base prioriza también llevar bienes importados exclusivos (cerveza, café, especias)
        const tradeKeys = src.isMain
          ? ['beer', 'coffee', 'spices', 'food', 'coal', 'wood', 'clothes', 'tools', 'steel', 'iron', 'pelt']
          : ['food', 'coal', 'wood', 'iron', 'pelt', 'clothes', 'tools', 'steel'];
        for (let k = 0; k < tradeKeys.length; k++) {
          const key = tradeKeys[k];
          const sAmt = src.stock[key] || 0;
          const dAmt = dst.stock[key] || 0;
          const diff = sAmt - dAmt;
          const minDiff = RES_INFO[key] && RES_INFO[key].exclusive ? 2 : 4;
          const minSrc = RES_INFO[key] && RES_INFO[key].exclusive ? 3 : 6;
          const score = RES_INFO[key] && RES_INFO[key].exclusive ? diff * 3.5 : diff;
          if (diff >= minDiff && sAmt >= minSrc && score > pickScore) {
            pickScore = score;
            pickK = key;
          }
        }
        if (pickK) {
          const cap = 6 + sledLvl * 4 + dockLvl * 2;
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
    if (!hub.isMain) {
      const base = getMainHub();
      showToast(`Solo los Muelles de carga de ${base ? base.name : 'el campo base'} exportan al exterior`);
      return 0;
    }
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
      spawnFloat(hub.cx + 115, hub.cy - 92, `+${earned}🪙 muelle`, '#0369A1', 13);
      apiRef && apiRef.audio.play('score');
      showToast(`⚓ Exportado en Muelles: +${earned}🪙 (${soldCount} uds.)`);
      checkMilestones();
      persistSave();
    } else {
      showToast(`Sin excedentes sobre reserva (${EXPORT_RESERVE_DAYS}d básicos · ${EXPORT_RESERVE_GOODS_DAYS}d bienes)`);
    }
    return earned;
  }

  function manualSledSync(hubId) {
    const hub = hubs[hubId];
    const main = getMainHub();
    if (!hub || !main || hub.isMain) return 0;
    const sledLvl = (hub.hqs.export_hq && hub.hqs.export_hq.level) || 0;
    const cap = 10 + sledLvl * 8;
    const res = runDogSledCourier(hub, main, cap);
    const total = res.sent + res.fetched;
    if (total > 0) {
      apiRef && apiRef.audio.play('score');
      const bits = [];
      if (res.sent > 0) bits.push(`${res.sent} al base`);
      if (res.fetched > 0) bits.push(`${res.fetched} traídas`);
      showToast(`🛷 Trineos de perros: ${bits.join(' · ')}`);
      if (isNearCam(hub.cx + 78, hub.cy + 248)) {
        spawnFloat(hub.cx + 78, hub.cy + 220, `🛷 ${total} uds.`, '#059669', 12);
      }
      persistSave();
    } else {
      showToast(`🛷 Sin excedentes ni faltas urgentes con ${main.name}`);
    }
    return total;
  }

  function manualImportResource(hubId, kind, qty = 2) {
    const hub = hubs[hubId];
    if (!hub || !RES_INFO[kind] || !Object.prototype.hasOwnProperty.call(hub.stock, kind)) return 0;
    if (!hub.isMain) {
      const base = getMainHub();
      showToast(`Solo los Muelles de carga de ${base ? base.name : 'el campo base'} importan del exterior`);
      return 0;
    }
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
    showToast(`Cargado +${qty} ${RES_INFO[kind].short} ${bagLvl > 0 ? 'al trineo' : 'a la mochila'}`);
    return qty;
  }

  function buyPlayerUpgrade(type) {
    const key = type === 'cart' ? 'bag' : type;
    const hub = hubs[panelHubId] || hubs[0];
    const cur = key === 'bag' ? bagLvl : key === 'boots' ? bootsLvl : rangeLvl;
    const list = PLAYER_UPGS[key];
    if (!list || cur + 1 >= list.length) return false;
    const spec = list[cur + 1];
    if (!spec || !canAffordCost(spec.cost, null, hub)) {
      showToast('Faltan materiales en este núcleo');
      return false;
    }
    payFullCost(spec.cost, null, hub, hub.cx + 115, hub.cy - 55);
    if (key === 'bag') bagLvl++;
    else if (key === 'boots') bootsLvl++;
    else if (key === 'range') rangeLvl++;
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
    clearAutoGather();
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
    if (isPlayerGatherBlocked(getAmbientTempAt(x, y))) {
      ctx.fillStyle = 'rgba(224, 242, 254, 0.72)';
      ctx.beginPath();
      ctx.arc(x + 10, y - 16, 7.5, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = '#0369A1';
      ctx.font = '800 9px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('❄', x + 10, y - 12.8);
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

    // Perímetro abrigado del campamento (fuera de aquí el líder pierde vida por frío)
    ctx.save();
    ctx.setLineDash([5, 6]);
    ctx.strokeStyle = hub.frozen || hub.heat <= 5
      ? 'rgba(56, 189, 248, 0.45)'
      : 'rgba(249, 115, 22, 0.28)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, CAMP_SAFE_RADIUS, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();

    // Plaza central nevada apisonada
    ctx.fillStyle = 'rgba(203, 213, 225, 0.55)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 8, 215, 148, 0, 0, TWO_PI);
    ctx.fill();

    // Puerto costero y embarcadero de madera saliendo hacia el mar polar (exclusivo del campo base)
    if (hub.isMain) {
      const dockLvl = (hub.hqs.export_hq && hub.hqs.export_hq.level) || 0;
      const pierX = cx + 78;
      const shoreAtPier = getCoastShoreY(pierX);
      const pierTop = cy + 262;
      const pierLen = Math.max(66, (shoreAtPier - pierTop) + 44);
      const pierBot = pierTop + pierLen;
      ctx.save();
      // Espigón de piedra en la orilla
      ctx.fillStyle = '#94A3B8';
      drawRRect(ctx, pierX - 24, shoreAtPier - 14, 48, 22, 5);
      ctx.fill();
      ctx.fillStyle = '#CBD5E1';
      drawRRect(ctx, pierX - 21, shoreAtPier - 12, 42, 16, 4);
      ctx.fill();

      // Sombra del muelle sobre el agua
      ctx.fillStyle = 'rgba(12, 74, 110, 0.35)';
      ctx.fillRect(pierX - 15, pierTop + 4, 34, pierLen);
      // Plataforma de madera
      ctx.fillStyle = '#5C2606';
      ctx.fillRect(pierX - 16, pierTop, 32, pierLen);
      ctx.fillStyle = dockLvl > 0 ? '#92400E' : 'rgba(146, 64, 14, 0.65)';
      ctx.fillRect(pierX - 14, pierTop, 28, pierLen - 2);
      ctx.fillStyle = '#B45309';
      const planks = Math.floor((pierLen - 6) / 6.5);
      for (let pl = 0; pl < planks; pl++) {
        ctx.fillRect(pierX - 13, pierTop + 3 + pl * 6.5, 26, 3);
      }
      // Pilotes / norays de amarre
      ctx.fillStyle = '#451A03';
      for (let py = pierTop + 18; py <= pierBot - 2; py += 22) {
        ctx.fillRect(pierX - 18, py, 5, 6);
        ctx.fillRect(pierX + 13, py, 5, 6);
      }
      // Extensión en T al mejorar el puerto (Nv.2+)
      if (dockLvl >= 2) {
        ctx.fillStyle = '#5C2606';
        ctx.fillRect(pierX - 38, pierBot - 16, 76, 16);
        ctx.fillStyle = '#92400E';
        ctx.fillRect(pierX - 36, pierBot - 15, 72, 13);
        ctx.fillStyle = '#D97706';
        ctx.fillRect(pierX - 31, pierBot - 13, 9, 8);
        ctx.fillRect(pierX - 20, pierBot - 12, 7, 7);
      }
      // Grúa portuaria en Nv.3
      if (dockLvl >= 3) {
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(pierX + 10, pierBot - 10);
        ctx.lineTo(pierX + 26, pierBot - 28);
        ctx.lineTo(pierX + 38, pierBot - 16);
        ctx.stroke();
      }

      // Barco mercante amarrado en aguas abiertas al construir Muelles de carga
      if (dockLvl > 0) {
        const bobY = Math.sin(elapsed * 2.2) * 2.1;
        const bx = pierX + 48 + dockLvl * 6;
        const by = pierBot + 4 + bobY;
        const bw = 24 + dockLvl * 6;
        // Cabos de amarre
        ctx.strokeStyle = '#78350F';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(pierX + 14, pierBot - 4);
        ctx.lineTo(bx - bw * 0.72, by - 2);
        ctx.stroke();
        // Estela suave
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.52)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(bx, by + 9, bw * 0.92, 5.5, 0, 0, TWO_PI);
        ctx.stroke();
        // Casco
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.moveTo(bx - bw, by - 5);
        ctx.lineTo(bx + bw * 0.72, by - 5);
        ctx.lineTo(bx + bw, by + 2);
        ctx.lineTo(bx + bw * 0.65, by + 11);
        ctx.lineTo(bx - bw * 0.85, by + 11);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#B91C1C';
        ctx.fillRect(bx - bw * 0.85, by + 6, bw * 1.5, 3);
        // Puente y bodega
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(bx - bw * 0.48, by - 13, bw * 0.62, 8);
        ctx.fillStyle = '#D97706';
        ctx.fillRect(bx + 4, by - 11, 9, 6);
        if (dockLvl >= 2) {
          ctx.fillStyle = '#DC2626';
          ctx.fillRect(bx - bw * 0.25, by - 19, 5, 6);
          ctx.fillStyle = '#0F172A';
          ctx.fillRect(bx - bw * 0.25, by - 21, 5, 2.5);
        }
        if (dockLvl >= 3) {
          ctx.fillStyle = '#0284C7';
          ctx.fillRect(bx + 15, by - 10, 8, 5);
        }
      }
      ctx.restore();
    }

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
      const disp = getHqDisplay(d, hub, hq.level);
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
        ctx.strokeStyle = hq.building ? (hq.noFunds ? '#DC2626' : '#2563EB') : (locked ? '#94A3B8' : disp.color);
        ctx.lineWidth = hq.building ? 2.5 : 1.8;
        ctx.stroke();
        ctx.restore();
        if (!hq.building) {
          if (!locked) drawCostProgressArc(qx, qy, 27, cost, hq.paid, disp.color);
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
        ctx.fillText(hq.building ? '🔨' : (locked ? '🔒' : disp.glyph), qx, qy - 1);
        ctx.font = '800 8.5px system-ui, -apple-system, sans-serif';
        ctx.fillText(disp.short, qx, qy + 10);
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
        ctx.strokeStyle = disp.color;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = disp.color;
        drawRRect(ctx, qx - 22, qy - 18, 44, 10, 4);
        ctx.fill();

        // Silueta distintiva de campanario para Capilla / Parroquia / Iglesia
        if (d.id === 'chapel_hq') {
          const spireH = 8 + hq.level * 5;
          ctx.fillStyle = disp.color;
          ctx.beginPath();
          ctx.moveTo(qx - 9, qy - 18);
          ctx.lineTo(qx, qy - 18 - spireH);
          ctx.lineTo(qx + 9, qy - 18);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#FDE047';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(qx, qy - 18 - spireH - 7);
          ctx.lineTo(qx, qy - 18 - spireH + 1);
          ctx.moveTo(qx - 3.5, qy - 18 - spireH - 4.5);
          ctx.lineTo(qx + 3.5, qy - 18 - spireH - 4.5);
          ctx.stroke();
          if (hq.level >= 3) {
            ctx.fillStyle = '#FDE68A';
            ctx.beginPath();
            ctx.arc(qx, qy - 23, 2.4, 0, TWO_PI);
            ctx.fill();
          }
        }

        if (hq.building) {
          const pct = (hq.workDone || 0) / Math.max(1, hq.workReq || 1);
          ctx.beginPath();
          ctx.arc(qx, qy, 29, -Math.PI * 0.5, -Math.PI * 0.5 + TWO_PI * pct);
          ctx.strokeStyle = hq.noFunds ? '#DC2626' : '#2563EB';
          ctx.lineWidth = 4;
          ctx.stroke();
        } else if (hq.level < 3 && isHqUnlockedBySchool(hub, d.id, hq.level + 1)) {
          drawCostProgressArc(qx, qy, 29, d.costs[hq.level + 1], hq.paid, disp.color);
        }

        // Pips de nivel
        for (let lv = 0; lv < hq.level; lv++) {
          ctx.fillStyle = '#FEF3C7';
          ctx.fillRect(qx - 10 + lv * 8, qy - 15, 5, 4);
        }

        ctx.fillStyle = '#0F172A';
        ctx.font = '700 13px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(disp.glyph, qx, qy + 7);

        // Insignia de muelle pendiente de reparto por desempleados o cierre por clima
        const outTot = Math.floor(sumBuf(hq.outBuf));
        const closedMsg = getHqWeatherClosedReason(hub, d.id);
        if (closedMsg) {
          drawRRect(ctx, qx - 24, qy - 31, 48, 11, 4);
          ctx.fillStyle = '#0284C7';
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 7px system-ui, -apple-system, sans-serif';
          ctx.fillText('❄ CERRADA', qx, qy - 23);
        } else if (outTot >= 1) {
          drawRRect(ctx, qx + 8, qy - 26, 22, 11, 4);
          ctx.fillStyle = outTot >= 14 ? '#DC2626' : '#0F766E';
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 7px system-ui, -apple-system, sans-serif';
          ctx.fillText(`📦${outTot}`, qx + 19, qy - 18);
        }

        ctx.fillStyle = '#0F172A';
        ctx.font = '800 8.5px system-ui, -apple-system, sans-serif';
        ctx.fillText(`${disp.short} ${wCount}/${wCap}`, qx, qy + 24);
        if (hq.building) {
          drawSiteWorkBar(qx, qy + 28, hq);
        } else {
          ctx.fillStyle = '#64748B';
          ctx.font = '700 7.5px system-ui, -apple-system, sans-serif';
          const subLbl = d.id === 'school_hq'
            ? `Arq. Nv.${hq.level} · XP ${SCHOOL_XP_CAPS[hq.level]}`
            : (d.id === 'chapel_hq'
              ? `−${Math.round(getHubChapelEffect(hub).growthSlow * 100)}% marcha`
              : `XP≤${HQ_XP_CAPS[hq.level]}`);
          ctx.fillText(subLbl, qx, qy + 33);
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

    // Rutas de trineos de perros hacia el depósito central
    for (let i = 0; i < tradeRoutes.length; i++) {
      const r = tradeRoutes[i];
      const hA = hubs[r.aId];
      const hB = hubs[r.bId];
      if (!hA || !hB) continue;
      ctx.save();
      ctx.setLineDash([7, 7]);
      ctx.strokeStyle = 'rgba(5, 150, 105, 0.36)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(hA.cx + 115, hA.cy - 55);
      ctx.lineTo(hB.cx + 115, hB.cy - 55);
      ctx.stroke();
      ctx.restore();

      if (isNearCam(r.x, r.y, 48)) {
        const tgt = hubs[r.dir > 0 ? r.bId : r.aId] || hB;
        const ang = Math.atan2((tgt.cy - 55) - r.y, (tgt.cx + 115) - r.x);
        ctx.save();
        ctx.translate(r.x, r.y);
        // Sombra
        ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
        ctx.beginPath();
        ctx.ellipse(0, 7, 13, 4.5, 0, 0, TWO_PI);
        ctx.fill();
        // Patines y tiro de dos perros orientados hacia el destino
        ctx.save();
        ctx.rotate(ang);
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(7, -2); ctx.lineTo(19, -3.5);
        ctx.moveTo(7, 2); ctx.lineTo(19, 3.5);
        ctx.stroke();
        // 2 perros de trineo con ligero trote
        const stride = Math.sin(elapsed * 14 + r.id) * 1.6;
        ctx.fillStyle = '#334155';
        ctx.beginPath(); ctx.ellipse(18 + stride, -3.6, 3.6, 2, 0, 0, TWO_PI); ctx.fill();
        ctx.beginPath(); ctx.ellipse(18 - stride, 3.6, 3.6, 2, 0, 0, TWO_PI); ctx.fill();
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(19 + stride, -4.4, 2, 1.6);
        ctx.fillRect(19 - stride, 2.8, 2, 1.6);
        // Trineo de madera
        ctx.fillStyle = '#92400E';
        drawRRect(ctx, -9, -5.5, 17, 11, 3);
        ctx.fill();
        ctx.fillStyle = '#059669';
        ctx.fillRect(-6, -3.5, 11, 7);
        ctx.restore();
        if (r.carrying && RES_INFO[r.carrying]) {
          drawResourceToken(ctx, r.carrying, 0, -9, 0.7);
        }
        ctx.restore();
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

  function drawSouthernCoast() {
    if (hasSouthLegacyHub()) return;
    const viewBottom = camY + vh * 0.5 + 140;
    if (viewBottom < COAST_Y - 30) return;

    const leftX = Math.floor((camX - vw * 0.5 - 120) / 40) * 40;
    const rightX = Math.ceil((camX + vw * 0.5 + 120) / 40) * 40;
    const bottomY = Math.max(viewBottom, COAST_Y + 620);
    const step = 40;

    ctx.save();
    // 1. Talud helado / orilla de nieve prensada
    ctx.fillStyle = '#E0F2FE';
    ctx.beginPath();
    ctx.moveTo(leftX, bottomY);
    for (let x = leftX; x <= rightX; x += step) {
      ctx.lineTo(x, getCoastShoreY(x) - 10);
    }
    ctx.lineTo(rightX, bottomY);
    ctx.closePath();
    ctx.fill();

    // 2. Plataforma costera turquesa poco profunda
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(leftX, bottomY);
    for (let x = leftX; x <= rightX; x += step) {
      ctx.lineTo(x, getCoastShoreY(x));
    }
    ctx.lineTo(rightX, bottomY);
    ctx.closePath();
    ctx.fill();

    // 3. Mar polar navegable (degradado hacia aguas profundas)
    const seaGrad = ctx.createLinearGradient(0, COAST_Y + 10, 0, COAST_Y + 340);
    seaGrad.addColorStop(0, '#0284C7');
    seaGrad.addColorStop(0.55, '#0369A1');
    seaGrad.addColorStop(1, '#0C4A6E');
    ctx.fillStyle = seaGrad;
    ctx.beginPath();
    ctx.moveTo(leftX, bottomY);
    for (let x = leftX; x <= rightX; x += step) {
      ctx.lineTo(x, getCoastShoreY(x) + 12);
    }
    ctx.lineTo(rightX, bottomY);
    ctx.closePath();
    ctx.fill();

    // Espuma blanca sutil rompiendo en la orilla
    ctx.strokeStyle = 'rgba(240, 249, 255, 0.85)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let x = leftX; x <= rightX; x += step) {
      const sy = getCoastShoreY(x) + Math.sin(elapsed * 2 + x * 0.015) * 1.5;
      if (x === leftX) ctx.moveTo(x, sy);
      else ctx.lineTo(x, sy);
    }
    ctx.stroke();

    // Témpanos y reflejos de oleaje deterministas a lo largo de toda la costa visible
    const chunkStart = Math.floor(leftX / 220) - 1;
    const chunkEnd = Math.ceil(rightX / 220) + 1;
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.36)';
    ctx.lineWidth = 2;
    for (let ci = chunkStart; ci <= chunkEnd; ci++) {
      const h = hash2(worldSeed + 91, ci, 7);
      const drift = Math.sin(elapsed * 0.7 + ci * 1.3) * 8;
      const rx = ci * 220 + (h % 140) + drift;
      const ry = COAST_Y + 46 + ((h >> 8) % 150);
      ctx.beginPath();
      ctx.moveTo(rx - 18, ry);
      ctx.lineTo(rx + 22, ry);
      ctx.stroke();

      // Témpano flotante ocasional (evitando la zona inmediata del embarcadero base)
      const fx = ci * 220 + ((h >> 4) % 160) - drift * 0.5;
      const fy = COAST_Y + 95 + ((h >> 12) % 180);
      if ((h % 3) === 0 && !(fx > 10 && fx < 240 && fy < COAST_Y + 135)) {
        const fw = 18 + (h % 20);
        const fh = 7 + ((h >> 6) % 8);
        ctx.fillStyle = 'rgba(224, 242, 254, 0.72)';
        ctx.beginPath();
        ctx.ellipse(fx, fy, fw, fh, ((h % 7) - 3) * 0.06, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.beginPath();
        ctx.ellipse(fx - fw * 0.12, fy - fh * 0.22, fw * 0.65, fh * 0.55, 0, 0, TWO_PI);
        ctx.fill();
      }
    }

    // Etiqueta discreta del límite costero
    ctx.fillStyle = 'rgba(224, 242, 254, 0.42)';
    ctx.font = '800 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    const labelStart = Math.floor(leftX / SECTOR_SIZE);
    const labelEnd = Math.ceil(rightX / SECTOR_SIZE);
    for (let gx = labelStart; gx <= labelEnd; gx++) {
      const lx = gx * SECTOR_SIZE;
      ctx.fillText(
        gx === 0 ? '⚓ MAR POLAR · PUERTO COSTERO (LÍMITE SUR)' : 'MAR POLAR · LÍMITE SUR',
        lx,
        COAST_Y + 168
      );
    }
    ctx.restore();
  }

  function drawPlayer() {
    const px = player.x;
    const py = player.y;
    const bobY = Math.abs(Math.sin(player.bob)) * 3.2;
    const count = player.stack.length;
    const dogCnt = getDogCount();
    const moving = Math.hypot(player.vx, player.vy) > 8;

    // 1. Trineo I (bagLvl=1) o Trineo II (bagLvl=2) remolcado detrás del líder
    if (bagLvl >= 1) {
      const sx = player.sledX;
      const sy = player.sledY;
      const ang = Math.atan2(py - sy, px - sx);
      // Cuerdas de tiro al trineo
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(px - Math.cos(ang) * 8, py + 2);
      ctx.lineTo(sx + Math.cos(ang) * 10, sy + 2);
      ctx.stroke();

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(ang);
      // Sombra del trineo
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 8, bagLvl >= 2 ? 17 : 13, 6.5, 0, 0, TWO_PI);
      ctx.fill();
      // Patines metálicos curvados
      ctx.strokeStyle = bagLvl >= 2 ? '#0F766E' : '#475569';
      ctx.lineWidth = bagLvl >= 2 ? 2.8 : 2.3;
      const ry = bagLvl >= 2 ? 8.5 : 7;
      ctx.beginPath();
      ctx.moveTo(bagLvl >= 2 ? -15 : -12, -ry); ctx.lineTo(bagLvl >= 2 ? 16 : 13, -ry);
      ctx.moveTo(bagLvl >= 2 ? -15 : -12, ry);  ctx.lineTo(bagLvl >= 2 ? 16 : 13, ry);
      ctx.stroke();
      // Plataforma de madera del trineo
      const cw = bagLvl >= 2 ? 26 : 20;
      const ch = bagLvl >= 2 ? 15 : 12;
      drawRRect(ctx, -cw * 0.5, -ch * 0.5, cw, ch, 3);
      ctx.fillStyle = bagLvl >= 2 ? '#78350F' : '#B45309';
      ctx.fill();
      ctx.strokeStyle = '#451A03';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      if (bagLvl >= 2) {
        // Barandillas y refuerzos de acero de Trineo II
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-cw * 0.42, -ch * 0.38, cw * 0.84, ch * 0.76);
      }
      ctx.restore();

      // Carga apilada sobre el trineo
      const sledItems = Math.min(count, bagLvl >= 2 ? 12 : 7);
      for (let i = 0; i < sledItems; i++) {
        const k = player.stack[Math.max(0, count - 1 - i)];
        const colOff = ((i % 2) - 0.5) * (bagLvl >= 2 ? 7 : 6);
        const rowOff = Math.floor(i / 2) * 3.4;
        drawResourceToken(ctx, k, sx + colOff, sy - 3 - rowOff, 0.6);
      }
    }

    // 2. Tiro de perros de trineo (Perros I = 1, Perros II = 2, Perros III = 3) delante del líder
    if (dogCnt > 0) {
      const ang = player.angle;
      const dogSlots = dogCnt === 1
        ? [{ fwd: 23, side: 0, phase: 0 }]
        : (dogCnt === 2
          ? [{ fwd: 24, side: -6.5, phase: 0 }, { fwd: 24, side: 6.5, phase: Math.PI }]
          : [{ fwd: 33, side: 0, phase: 0.7 }, { fwd: 21, side: -7.5, phase: 0 }, { fwd: 21, side: 7.5, phase: Math.PI }]);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      // Correas / arnés
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 1.3;
      for (let di = 0; di < dogSlots.length; di++) {
        const ds = dogSlots[di];
        const stride = moving ? Math.sin(elapsed * 16 + ds.phase) * 2.2 : 0;
        ctx.beginPath();
        ctx.moveTo(8, ds.side * 0.25);
        ctx.lineTo(ds.fwd + stride, ds.side);
        ctx.stroke();
      }
      // Siluetas de huskies
      for (let di = 0; di < dogSlots.length; di++) {
        const ds = dogSlots[di];
        const stride = moving ? Math.sin(elapsed * 16 + ds.phase) * 2.2 : 0;
        const dx = ds.fwd + stride;
        const dy = ds.side;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
        ctx.beginPath();
        ctx.ellipse(dx, dy + 3.2, 4.8, 2.2, 0, 0, TWO_PI);
        ctx.fill();
        // Cola enroscada
        ctx.fillStyle = '#CBD5E1';
        ctx.beginPath();
        ctx.arc(dx - 4.6, dy, 1.5, 0, TWO_PI);
        ctx.fill();
        // Cuerpo husky
        ctx.fillStyle = di === 0 && dogCnt === 3 ? '#1E293B' : '#334155';
        ctx.beginPath();
        ctx.ellipse(dx, dy, 4.8, 2.6, 0, 0, TWO_PI);
        ctx.fill();
        // Cabeza clara / máscara
        ctx.fillStyle = '#F1F5F9';
        ctx.beginPath();
        ctx.arc(dx + 3.8, dy, 2.0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(dx + 5.1, dy - 0.7, 1.3, 1.4);
      }
      ctx.restore();
    }

    // Sombra del líder
    ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
    ctx.beginPath();
    ctx.ellipse(px, py + 11, 13, 6, 0, 0, TWO_PI);
    ctx.fill();

    // Pila visual de recursos en la mochila (cuando lleva Mochila o excedente ligero)
    const bx = px - Math.cos(player.angle) * 6;
    const by = py - 9 - bobY;
    const showCount = bagLvl >= 1 ? Math.min(Math.max(0, count - (bagLvl >= 2 ? 12 : 7)), 5) : Math.min(count, 10);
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
    ctx.strokeStyle = !player.inCamp && player.hp < 50 ? '#38BDF8' : '#FFFFFF';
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

    // Barra de vida sobre el líder cuando pierde puntos de vida fuera del campamento
    if (player.hp < player.maxHp - 0.4) {
      const bw = 30;
      const bh = 4.5;
      const hpRatio = Math.max(0, Math.min(1, player.hp / player.maxHp));
      const hy = py + 17;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      drawRRect(ctx, px - bw * 0.5 - 1, hy - 1, bw + 2, bh + 2, 2);
      ctx.fill();
      ctx.fillStyle = hpRatio > 0.55 ? '#10B981' : (hpRatio > 0.28 ? '#F59E0B' : '#EF4444');
      if (hpRatio > 0) {
        drawRRect(ctx, px - bw * 0.5, hy, bw * hpRatio, bh, 1.5);
        ctx.fill();
      }
    }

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

    // Mar polar costero a todo lo ancho del límite sur
    drawSouthernCoast();

    // Rutas y expediciones
    drawTradeAndParties();

    // Núcleos
    for (let i = 0; i < hubs.length; i++) drawHub(hubs[i]);

    // Habitantes (máx. 32 dibujados)
    drawPeople();

    // Ruta y cola de vueltas automáticas (Trineo II + Perros III)
    if (player.gatherQueue.length > 0 && hasMaxSledAndDogs()) {
      const gs = player.gatherState || player.gatherQueue[0];
      const retHub = getNearestHub(player.x, player.y).hub || hubs[0];
      const destX = gs.phase === 'returning' && retHub ? retHub.cx + 115 : gs.wx;
      const destY = gs.phase === 'returning' && retHub ? retHub.cy - 55 : gs.wy;
      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.strokeStyle = 'rgba(2, 132, 199, 0.72)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(player.x, player.y);
      ctx.lineTo(destX, destY);
      ctx.stroke();
      ctx.setLineDash([]);
      const qCounts = new Map();
      for (let qi = 0; qi < player.gatherQueue.length; qi++) {
        const it = player.gatherQueue[qi];
        const k = skey(it.gx, it.gy);
        const prev = qCounts.get(k);
        if (prev) prev.cnt++;
        else qCounts.set(k, { wx: it.wx, wy: it.wy, cnt: 1 });
      }
      qCounts.forEach((m) => {
        ctx.fillStyle = 'rgba(2, 132, 199, 0.22)';
        ctx.beginPath();
        ctx.arc(m.wx, m.wy, 16, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = '#0284C7';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#0F172A';
        ctx.font = '800 11px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`🛷×${m.cnt}`, m.wx, m.wy - 21);
      });
      ctx.restore();
    }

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
      ctx.fillStyle = 'rgba(226, 232, 240, 0.2)';
      ctx.fillRect(0, 0, vw, vh);
    }
    if (phase === 'PLAYING' && !player.inCamp) {
      const pTemp = getAmbientTempAt(player.x, player.y);
      const severe = isPlayerGatherBlocked(pTemp) || player.hp < 65;
      if (severe) {
        const intensity = Math.min(0.42, (1 - player.hp / player.maxHp) * 0.35 + (isPlayerGatherBlocked(pTemp) ? 0.14 : 0));
        const g = ctx.createRadialGradient(vw * 0.5, vh * 0.5, Math.min(vw, vh) * 0.3, vw * 0.5, vh * 0.5, Math.max(vw, vh) * 0.65);
        g.addColorStop(0, 'rgba(56, 189, 248, 0)');
        g.addColorStop(1, player.hp < 35 ? `rgba(220, 38, 38, ${intensity.toFixed(3)})` : `rgba(56, 189, 248, ${intensity.toFixed(3)})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, vw, vh);
      }
    }

    // Nieve ligera (más suave en verano corto, más intensa en invierno polar)
    const sId = getSeasonInfo(day).id;
    const snowAlpha = gustActive > 0 ? 0.9 : (sId === 'winter' ? 0.86 : sId === 'summer' ? 0.42 : 0.7);
    ctx.fillStyle = `rgba(255, 255, 255, ${snowAlpha})`;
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
    let minX = -1, maxX = 1, minY = -1, maxY = COAST_MAX_GY;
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
    const showSeaBand = !hasSouthLegacyHub();
    const cols = b.maxX - b.minX + 1;
    const rows = b.maxY - b.minY + 1 + (showSeaBand ? 0.45 : 0);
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

    // Franja del mar polar en todo el borde sur del minimapa
    if (showSeaBand) {
      const seaY = oy + (COAST_MAX_GY - b.minY + 0.88) * cell;
      miniCtx.fillStyle = '#0284C7';
      miniCtx.fillRect(0, seaY, mw, Math.max(6, mh - seaY));
      miniCtx.fillStyle = '#BAE6FD';
      miniCtx.fillRect(0, seaY, mw, 2);
    }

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

    // Núcleos + alertas visuales (núcleo frío, casas sin combustible, muelles/depósitos llenos)
    for (let i = 0; i < hubs.length; i++) {
      const h = hubs[i];
      const hx = toMx(h.cx);
      const hy = toMy(h.cy);
      const alerts = getHubMinimapAlerts(h);
      const s = Math.max(5, cell * 0.34);

      if (alerts.coldHub) {
        const pulse = 0.55 + Math.sin(elapsed * 7) * 0.45;
        miniCtx.strokeStyle = `rgba(220, 38, 38, ${pulse.toFixed(2)})`;
        miniCtx.lineWidth = 2;
        miniCtx.beginPath();
        miniCtx.arc(hx, hy, s * 0.9, 0, TWO_PI);
        miniCtx.stroke();
      }

      miniCtx.fillStyle = alerts.coldHub ? '#DC2626' : '#F97316';
      miniCtx.fillRect(hx - s * 0.5, hy - s * 0.5, s, s);
      miniCtx.strokeStyle = '#FFFFFF';
      miniCtx.lineWidth = 1.2;
      miniCtx.strokeRect(hx - s * 0.5, hy - s * 0.5, s, s);

      if (alerts.fullOutBuf > 0) {
        miniCtx.fillStyle = '#F59E0B';
        miniCtx.beginPath();
        miniCtx.arc(hx + s * 0.55, hy - s * 0.55, 2.5, 0, TWO_PI);
        miniCtx.fill();
        miniCtx.strokeStyle = '#0F172A';
        miniCtx.lineWidth = 0.7;
        miniCtx.stroke();
      }
      if (alerts.coldHouses > 0) {
        miniCtx.fillStyle = '#38BDF8';
        miniCtx.beginPath();
        miniCtx.arc(hx - s * 0.55, hy + s * 0.55, 2.5, 0, TWO_PI);
        miniCtx.fill();
        miniCtx.strokeStyle = '#0F172A';
        miniCtx.lineWidth = 0.7;
        miniCtx.stroke();
      }
    }

    // Ruta automática en minimapa
    if (player.gatherQueue.length > 0 && hasMaxSledAndDogs()) {
      const gs = player.gatherState || player.gatherQueue[0];
      miniCtx.save();
      miniCtx.setLineDash([3, 2]);
      miniCtx.strokeStyle = '#0284C7';
      miniCtx.lineWidth = 1.6;
      miniCtx.beginPath();
      miniCtx.moveTo(toMx(player.x), toMy(player.y));
      miniCtx.lineTo(toMx(gs.wx), toMy(gs.wy));
      miniCtx.stroke();
      miniCtx.setLineDash([]);
      miniCtx.fillStyle = '#0284C7';
      miniCtx.beginPath();
      miniCtx.arc(toMx(gs.wx), toMy(gs.wy), 2.7, 0, TWO_PI);
      miniCtx.fill();
      miniCtx.restore();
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

  function getHubMinimapAlerts(h) {
    if (!h) return { coldHub: false, coldHouses: 0, fullOutBuf: 0 };
    const coldHub = Boolean(h.frozen || h.heat < 35);
    let coldHouses = 0;
    for (let i = 0; i < h.houses.length; i++) {
      if (h.houses[i].level > 0 && h.houses[i].cold) coldHouses++;
    }
    let fullOutBuf = 0;
    for (let i = 0; i < HQ_DEFS.length; i++) {
      const q = h.hqs[HQ_DEFS[i].id];
      if (!q || q.level <= 0) continue;
      if (sumBuf(q.outBuf) >= HQ_OUT_CAP_BASE * q.level * 0.85) fullOutBuf++;
    }
    return { coldHub, coldHouses, fullOutBuf };
  }

  function handleMinimapClick(clientX, clientY) {
    if (!miniCanvas || phase !== 'PLAYING') return;
    const rect = miniCanvas.getBoundingClientRect();
    const mx = (clientX - rect.left) * (miniCanvas.width / Math.max(1, rect.width));
    const my = (clientY - rect.top) * (miniCanvas.height / Math.max(1, rect.height));
    const b = getMinimapBounds();
    const cols = b.maxX - b.minX + 1;
    const rows = b.maxY - b.minY + 1 + (!hasSouthLegacyHub() ? 0.45 : 0);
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
    const season = getSeasonInfo(day);
    const hubAtt = computeHubAttractiveness(hub, day);

    if (ui.panelTitle) ui.panelTitle.textContent = `${hub.name}`;
    if (ui.panelSub) {
      ui.panelSub.textContent = `Año ${season.year} · D${day} (${season.icon} ${season.name}) · ${Math.floor(dayTime).toString().padStart(2, '0')}:00 · ${tempC}°C · ${Math.floor(coins)}🪙 · ${hubPpl.length}/${capNow} hab. (${freePpl} libres)`;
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
      const stripKeys = ['wood', 'coal', 'food', 'pelt', 'iron', 'tools', 'steel', 'clothes', 'leisure', 'beer', 'coffee', 'spices'];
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

    const needs = getHubDailyNeeds(hub);
    const coldSpec = getPlayerColdResistSpec();

    let html = '';
    if (panelTab === 'summary') {
      const pendingOut = Math.round(getHubPendingOut(hub));
      const schLvl = getHubSchoolLevel(hub);
      const avgSavings = hubPpl.length ? Math.round(hubPpl.reduce((a, pp) => a + (pp.savings || 0), 0) / hubPpl.length) : 0;
      const avgStayYears = hubPpl.length ? (hubPpl.reduce((a, pp) => a + (pp.stayDays || 0), 0) / hubPpl.length / YEAR_DAYS) : 0;
      const nearLeave = hubPpl.filter((pp) => (pp.savings || 0) >= SAVINGS_GOAL * 0.85).length;
      const chEff = getHubChapelEffect(hub);
      const closedHqs = [];
      for (let i = 0; i < HQ_DEFS.length; i++) {
        const d = HQ_DEFS[i];
        const q = hub.hqs[d.id];
        if (!q || q.level <= 0) continue;
        const cr = getHqWeatherClosedReason(hub, d.id);
        if (cr) closedHqs.push(`${d.short} (${cr})`);
      }
      const fc = getWeatherForecast(hub);
      html += `
        <div class="refugio-card">
          <div class="refugio-card-row">
            <div>
              <div class="refugio-card-title">${hub.isMain ? '⚓ Campo base (costa/río)' : '🛷 Puesto secundario'} · Radio ${getWarehouseRadius()}px</div>
              <div class="refugio-card-meta">Horno auto (0 trabajo): <strong>${Math.round(hub.heat)}%</strong>${hub.frozen ? ' (CONGELADO)' : ''} · Quema ${(hub.stock.coal || 0) > (hub.stock.wood || 0) ? 'carbón' : 'madera'} · Libres: <strong>${freePpl}</strong> · Muelles sede: <strong>${pendingOut}</strong></div>
              <div class="refugio-card-meta" style="color:#1d4ed8;">📚 Escuela Nv.${schLvl}${chEff.lvl > 0 ? ` · <span style="color:#6D28D9;">⛪ ${chEff.label} Nv.${chEff.lvl} (−${Math.round(chEff.growthSlow * 100)}% ahorro/marcha)</span>` : ''}</div>
              <div class="refugio-card-meta" style="color:${season.color};">${season.icon} <strong>${season.name}</strong> (d.${season.dayInYear}/${YEAR_DAYS}, quedan ${season.daysLeft}d) · Atractivo: <strong>${hubAtt.total}/100</strong> (${season.immigMult > 0 ? `+${Math.round(hubAtt.dailyGain * 100)}%/d emigr.` : `pasos cerrados, abre en ${season.daysUntilThaw}d`})</div>
              <div class="refugio-card-meta" style="color:${fc.level === 'storm' ? '#b45309' : '#0369a1'};">🌤 Previsión 2d: ${fc.detail}</div>
              <div class="refugio-card-meta">🧳 Bolsa media: <strong>${avgSavings}/${SAVINGS_GOAL}🪙</strong> · Estancia media: <strong>${formatDaysCompact(avgStayYears)} años</strong>${nearLeave > 0 ? ` · <strong style="color:#b45309;">${nearLeave} próximo${nearLeave > 1 ? 's' : ''} a retirarse</strong>` : ''}${stats.departed > 0 ? ` · Retirados: ${stats.departed}` : ''}</div>
            </div>
            <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;">
              <button type="button" class="refugio-btn-sm is-amber" data-action="stoke-hub">🔥 +Calor</button>
              ${hub.isMain
                ? `<button type="button" class="refugio-btn-sm is-accent" data-action="export-hub">⚓ Exportar +🪙</button>`
                : `<button type="button" class="refugio-btn-sm is-accent" data-action="sled-sync">🛷 Enviar al base</button>`}
              ${hubs.length > 1 ? `<button type="button" class="refugio-btn-sm is-ghost" data-action="travel-hub">Ir aquí</button>` : ''}
            </div>
          </div>
        </div>

        ${closedHqs.length > 0 ? `<div class="refugio-card is-warn"><strong>❄ Cierre por clima:</strong> ${closedHqs.join(' · ')}. La colonia consume reservas del Almacén hasta que mejore la temperatura.</div>` : ''}
        ${freePpl === 0 ? `<div class="refugio-card is-warn"><strong>Sin desempleados:</strong> el horno se alimenta solo y cada sede lleva su propia producción si se acumula; para surtir talleres y construir usa <strong>horas extra</strong> o tu bolsa.</div>` : ''}

        ${otBarHtml}

        ${activeSites.length > 0 ? `
          <div class="refugio-card">
            <div class="refugio-card-title">Obras activas (${activeSites.length}) · 0🪙 directas (solo salarios)</div>
            <div class="refugio-card-meta">${freePpl > 0 ? `${freePpl} desempleado(s) reparten materias primas y construyen a ${BUILDER_DAY_WAGE}🪙/8h.` : (otOn ? 'Sin libres: empleados harán 4h extra (reparto y obra).' : 'Sin libres y horas extra desactivadas: detente sobre el solar para avanzar.')}</div>
            ${activeSites.map((s) => formatBuildBarHtml(s.obj, s.label)).join('')}
          </div>
        ` : ''}

        <div class="refugio-card">
          <div class="refugio-card-title" style="margin-bottom:6px;">Stock en Almacén Central · mín. ${EXPORT_RESERVE_DAYS}d básicos · ${EXPORT_RESERVE_GOODS_DAYS}d bienes</div>
          <div class="refugio-grid-2">
            ${STOCK_KEYS.map((k) => {
              const info = RES_INFO[k];
              const qty = Math.floor(hub.stock[k] || 0);
              const minRes = getExportReserve(hub, k, needs);
              const surp = getExportSurplus(hub, k, needs);
              const resTag = info.expVal > 0
                ? `<span style="font-size:0.62rem;color:${surp > 0 ? '#047857' : '#64748B'};font-weight:${surp > 0 ? '800' : '600'};">/${minRes}${surp > 0 ? ` (+${surp}↗)` : ''}</span>`
                : '';
              return `<div class="refugio-stock-chip"><span><i class="refugio-stock-dot" style="background:${info.color}"></i>${info.label}</span><strong class="tabular">${qty}${resTag}</strong></div>`;
            }).join('')}
          </div>
          <div class="refugio-card-meta" style="margin-top:7px;">Tu ${getCargoTierInfo().name.toLowerCase()} (${player.stack.length}/${getBagCap()}): detente sobre sedes o solares para descargar o surtir.</div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:5px;">
            ${['wood', 'coal', 'iron', 'pelt', 'tools', 'steel'].map((k) => `<button type="button" class="refugio-btn-sm is-ghost" data-action="load-bag" data-kind="${k}">+4 ${RES_INFO[k].short}</button>`).join('')}
          </div>
        </div>
      `;
    } else if (panelTab === 'hero') {
      const cargoInfo = getCargoTierInfo();
      const mobInfo = getMobilityTierInfo();
      const slowPct = Math.round(getWeightSlowdown() * 100);
      const outInCold = !isPointInsideWarmCamp(player.x, player.y);
      const canManualGather = !isPlayerGatherBlocked(tempC);
      const bagCounts = {};
      for (let i = 0; i < player.stack.length; i++) {
        bagCounts[player.stack[i]] = (bagCounts[player.stack[i]] || 0) + 1;
      }
      const bagSummary = Object.keys(bagCounts).length > 0
        ? Object.keys(bagCounts).map((k) => `${RES_INFO[k].short} ×${bagCounts[k]}`).join(' · ')
        : 'Vacía';
      html += `
        <div class="refugio-card">
          <div class="refugio-card-row">
            <div>
              <div class="refugio-card-title">🧥 Líder de la expedición · ❤ ${Math.round(player.hp)}/${player.maxHp} HP</div>
              <div class="refugio-card-meta">${outInCold ? '<strong style="color:#DC2626;">❄ Fuera del calor: pierdes vida por frío</strong>' : '<strong style="color:#047857;">🔥 Al abrigo del núcleo</strong>'} · Recolección manual: <strong>${canManualGather ? `Activa (mín. ${coldSpec.minTempC}°C)` : `Bloqueada (${gustActive > 0 ? 'ventisca' : `${tempC}°C < ${coldSpec.minTempC}°C`})`}</strong></div>
            </div>
            <div class="refugio-stock-chip" style="padding:5px 8px;"><span>Abrigo</span><strong class="tabular">−${coldSpec.resistPct}% frío</strong></div>
          </div>
          <div class="refugio-grid-2 tabular" style="margin-top:6px;font-size:0.72rem;color:#334155;">
            <div>🎒 Transporte: <strong>${cargoInfo.name} (${player.stack.length}/${getBagCap()})</strong></div>
            <div>🐾 Movilidad: <strong>${mobInfo.name} (${getPlayerSpeed()} px/s)</strong></div>
            <div>⚖ Peso carga: <strong>${slowPct > 0 ? `−${slowPct}% vel.` : 'Sin lastre'}</strong></div>
            <div>📦 Red almacenes: <strong>R${getWarehouseRadius()}px (enlace ${getWarehouseRadius() * 2}px)</strong></div>
          </div>
          <div class="refugio-card-meta" style="margin-top:6px;">Para descargar o aportar materiales en sedes, casas o almacén debes <strong>detenerte encima</strong> (no descarga en movimiento).</div>
          <div class="refugio-card-meta" style="margin-top:4px;color:${hasMaxSledAndDogs() ? '#047857' : '#0369A1'};"><strong>🛷 Recolección automática (${hasMaxSledAndDogs() ? 'DESBLOQUEADA' : 'Trineo II + Perros III'}):</strong> ${hasMaxSledAndDogs() ? `Pulsa sobre cualquier territorio explorado en el mapa para enviar al tiro automáticamente; cada pulsación añade 1 vuelta (cola actual: ${player.gatherQueue.length}).` : 'Al mejorar al máximo Trineo II y Perros III, podrás pulsar sobre un sector para que recoja y descargue tantas vueltas como pulsaciones.'}</div>
        </div>

        <div class="refugio-card">
          <div class="refugio-card-title" style="margin-bottom:6px;">Mejoras exclusivas del protagonista</div>
          <div class="refugio-grid-3">
            ${['bag', 'boots', 'range'].map((tp) => {
              const cur = tp === 'bag' ? bagLvl : tp === 'boots' ? bootsLvl : rangeLvl;
              const list = PLAYER_UPGS[tp];
              const next = list[cur + 1];
              const curLabel = tp === 'bag'
                ? `${cargoInfo.name} (${getBagCap()})`
                : tp === 'boots'
                  ? `${mobInfo.name}`
                  : `R${getWarehouseRadius()}px`;
              const catTitle = tp === 'bag' ? 'Transporte' : tp === 'boots' ? 'Movilidad' : 'Almacén';
              if (!next) {
                return `<div class="refugio-card" style="background:#fff;text-align:center;"><div class="refugio-card-title" style="font-size:0.73rem;">${catTitle}: ${curLabel}</div><div class="refugio-card-meta" style="color:#059669;font-weight:700;margin-top:4px;">MÁXIMO</div></div>`;
              }
              const ok = canAffordCost(next.cost, null, hub);
              const bonusLine = tp === 'bag'
                ? `Cap. ${next.cap} · frío −${Math.round((next.coldResist || 0) * 100)}%`
                : tp === 'boots'
                  ? `Vel. ${next.sp} · frío −${Math.round((next.coldResist || 0) * 100)}% · ${EXTREME_COLD_C - (next.coldShift || 0)}°C`
                  : `Radio ${next.r}px`;
              return `<div class="refugio-card" style="background:#fff;">
                <div class="refugio-card-meta" style="font-size:0.65rem;color:#64748B;">Actual: <strong>${curLabel}</strong></div>
                <div class="refugio-card-title" style="font-size:0.73rem;">→ ${next.label}</div>
                <div class="refugio-card-meta" style="font-size:0.65rem;color:#0369A1;">${bonusLine}</div>
                <div class="refugio-cost">${formatCostStatusHtml(next.cost, null, hub, 0)}</div>
                <button type="button" class="refugio-btn-sm" style="width:100%;margin-top:6px;" data-action="buy-player" data-upg="${tp}" ${ok ? '' : 'disabled'}>Mejorar</button>
              </div>`;
            }).join('')}
          </div>
        </div>

        <div class="refugio-card">
          <div class="refugio-card-title">Carga actual en ${cargoInfo.name.toLowerCase()} (${player.stack.length}/${getBagCap()})</div>
          <div class="refugio-card-meta" style="margin-bottom:6px;">${bagSummary}</div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            ${['wood', 'coal', 'iron', 'pelt', 'tools', 'steel'].map((k) => `<button type="button" class="refugio-btn-sm is-ghost" data-action="load-bag" data-kind="${k}">+4 ${RES_INFO[k].short}</button>`).join('')}
          </div>
        </div>
      `;
    } else if (panelTab === 'economy') {
      const extInLast = stats.lastDayExports + stats.lastDayGold;
      const extOutLast = stats.lastDayImports + stats.lastDaySavings;
      const macroNetLast = Math.round(extInLast - extOutLast);
      const circInLast = stats.lastDaySales + stats.lastDayRent + stats.lastDayTaxes + stats.lastDayTrade + extInLast;
      const circOutLast = stats.lastDayWages + stats.lastDayMaint + stats.lastDayImports;
      const netLast = Math.round(circInLast - circOutLast);
      const curIn = Math.round(stats.curDaySales + stats.curDayRent + stats.curDayTaxes + stats.curDayGold + stats.curDayExports + stats.curDayTrade);
      const curOut = Math.round(stats.curDayWages + stats.curDayMaint + stats.curDayImports);
      const curNet = curIn - curOut;
      const allPop = people.length;
      let novices = 0;
      let officials = 0;
      let experts = 0;
      let savSum = 0;
      let staySum = 0;
      let soonRetire = 0;
      for (let i = 0; i < people.length; i++) {
        const pp = people[i];
        const xp = workerXp(pp, 3);
        if (xp < 100) novices++;
        else if (xp < 220) officials++;
        else experts++;
        savSum += (pp.savings || 0);
        staySum += (pp.stayDays || 0);
        if ((pp.savings || 0) >= SAVINGS_GOAL * 0.85) soonRetire++;
      }
      const avgSavAll = allPop ? Math.round(savSum / allPop) : 0;
      const avgStayYrs = allPop ? (staySum / allPop / YEAR_DAYS) : 0;
      let surpUnits = 0;
      let surpCoins = 0;
      for (let i = 0; i < EXPORT_ORDER.length; i++) {
        const k = EXPORT_ORDER[i];
        const su = getExportSurplus(hub, k, needs);
        surpUnits += su;
        surpCoins += su * (RES_INFO[k].expVal || 0);
      }
      const healthGood = macroNetLast >= -4 && hubAtt.foodDays >= 2.5 && hubAtt.fuelDays >= 2;
      const healthLabel = healthGood
        ? 'Economía sana (superávit exterior y reservas)'
        : (macroNetLast < -4 ? 'Déficit exterior: aumenta pieles, pesca u oro' : 'Reservas ajustadas para cierres de invierno');
      html += `
        <div class="refugio-card${healthGood ? '' : ' is-warn'}">
          <div class="refugio-card-row">
            <div>
              <div class="refugio-card-title">📊 Diagnóstico económico · ${Math.floor(coins)}🪙 en caja</div>
              <div class="refugio-card-meta">${healthLabel}</div>
            </div>
            <strong class="tabular" style="font-size:0.86rem;color:${macroNetLast >= 0 ? '#047857' : '#DC2626'};">Macro ${macroNetLast >= 0 ? '+' : ''}${macroNetLast}🪙/d</strong>
          </div>
          <div class="refugio-cost-list tabular" style="margin-top:6px;">
            <span class="refugio-cost-chip is-ok">Exp.+Oro (ayer): +${Math.round(extInLast)}🪙</span>
            <span class="refugio-cost-chip is-haul">Imp.+Ahorro (ayer): −${Math.round(extOutLast)}🪙</span>
            <span class="refugio-cost-chip ${hubAtt.foodDays >= 3 ? 'is-ok' : 'is-short'}">Reserva comida: ${hubAtt.foodDays}d</span>
            <span class="refugio-cost-chip ${hubAtt.fuelDays >= 2.5 ? 'is-ok' : 'is-short'}">Reserva calor: ${hubAtt.fuelDays}d</span>
          </div>
        </div>

        <div class="refugio-card">
          <div class="refugio-card-row">
            <div class="refugio-card-title">Flujo de tesorería (ayer vs hoy)</div>
            <strong class="tabular" style="color:${netLast >= 0 ? '#047857' : '#DC2626'};">Ayer ${netLast >= 0 ? '+' : ''}${netLast}🪙 · Hoy ${curNet >= 0 ? '+' : ''}${curNet}🪙</strong>
          </div>
          <div class="refugio-grid-2 tabular" style="margin-top:6px;font-size:0.72rem;color:#334155;">
            <div>Ventas almacén: <strong>+${Math.round(stats.lastDaySales)}🪙</strong></div>
            <div>Salarios (y obras): <strong>−${Math.round(stats.lastDayWages)}🪙</strong></div>
            <div>Alquileres: <strong>+${Math.round(stats.lastDayRent)}🪙</strong></div>
            <div>Mant. viviendas: <strong>−${Math.round(stats.lastDayMaint)}🪙</strong></div>
            <div>Impuestos trabajadores: <strong>+${Math.round(stats.lastDayTaxes)}🪙</strong></div>
            <div>Importaciones ext.: <strong>−${Math.round(stats.lastDayImports)}🪙</strong></div>
            <div>Exportaciones + oro: <strong>+${Math.round(extInLast)}🪙</strong></div>
            <div>Ahorro acumulado ayer: <strong>${Math.round(stats.lastDaySavings)}🪙</strong></div>
            <div>Comercio entre núcleos: <strong>+${Math.round(stats.lastDayTrade)}🪙</strong></div>
            <div>Hoy (ingresos / gastos): <strong>+${curIn} / −${curOut}🪙</strong></div>
          </div>
        </div>

        <div class="refugio-card">
          <div class="refugio-card-title">Escalafón laboral y jubilación (~10 años · meta ${SAVINGS_GOAL}🪙)</div>
          <div class="refugio-card-meta">Novatos (0% imp., 0 ahorro) → Oficiales (imp. 10%, poco ahorro) → Expertos (imp. 18%, completan bolsa de ${SAVINGS_GOAL}🪙 y se retiran).</div>
          <div class="refugio-cost-list tabular" style="margin-top:6px;">
            <span class="refugio-cost-chip is-work">Novatos: ${novices}</span>
            <span class="refugio-cost-chip is-haul">Oficiales: ${officials}</span>
            <span class="refugio-cost-chip is-ok">Expertos: ${experts}</span>
            <span class="refugio-cost-chip is-haul">Bolsa media: ${avgSavAll}/${SAVINGS_GOAL}🪙</span>
            <span class="refugio-cost-chip is-work">Estancia media: ${formatDaysCompact(avgStayYrs)} años</span>
            <span class="refugio-cost-chip ${soonRetire > 0 ? 'is-short' : 'is-ok'}">Próx. retiro: ${soonRetire} · Total: ${stats.departed || 0}</span>
          </div>
        </div>

        <div class="refugio-card">
          <div class="refugio-card-row">
            <div>
              <div class="refugio-card-title">Liquidez exportable en ${hub.name}</div>
              <div class="refugio-card-meta">Con las reglas actuales de Muelles hay <strong>${surpUnits} uds.</strong> listas para exportar (≈ <strong>${Math.round(surpCoins)}🪙</strong>).</div>
            </div>
            <button type="button" class="refugio-btn-sm is-ghost" data-action="panel-tab" data-tab="trade">Editar reglas</button>
          </div>
        </div>
      `;
    } else if (panelTab === 'hqs') {
      const schLvl = getHubSchoolLevel(hub);
      const autoOn = hub.autoReassign !== false;
      const pKey = hub.prioPreset && PRIO_PRESETS[hub.prioPreset] ? hub.prioPreset : 'balanced';
      const prioSpec = PRIO_PRESETS[pKey];
      const shiftedCount = hubPpl.filter((pp) => pp.tempFromHq).length;
      html += `<div class="refugio-card-meta" style="padding:0 2px;"><strong>Escuela Nv.${schLvl}</strong> (${SCHOOL_ARCH_INFO[schLvl]}). Los <strong>${freePpl} libres</strong> reparten materias primas y construyen (${BUILDER_DAY_WAGE}🪙/8h · mín. 3d en Nv.1).</div>`;
      html += `
        <div class="refugio-ot-bar" style="flex-wrap:wrap;gap:6px;">
          <span><strong>Relevo automático</strong> (retiros y cierres): ${shiftedCount > 0 ? `<strong style="color:#0369a1;">${shiftedCount} reubicado(s) por helada</strong>` : `reserva ${prioSpec.reserve} libre(s)`}</span>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <button type="button" class="refugio-ot-btn${autoOn ? ' is-on' : ''}" data-action="toggle-auto-assign">${autoOn ? 'Auto: SÍ' : 'Auto: NO'}</button>
            <button type="button" class="refugio-ot-btn" data-action="cycle-prio">Prioridad: ${prioSpec.label}</button>
          </div>
        </div>
      `;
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

        const disp = getHqDisplay(d, hub, hq.level);
        const nextDisp = hq.level < 3 ? getHqDisplay(d, hub, nextLvl) : disp;
        let extraMeta = '';
        if (d.id === 'school_hq' && hq.level > 0) {
          const tXp = SCHOOL_XP_CAPS[hq.level];
          const tDeliv = xpToDeliveries(tXp);
          const pupils = people.filter((p) => p.hubId === hub.id && !p.hqId && p.deliveries < tDeliv).length;
          extraMeta = ` · Meta XP ${tXp} · Alumnos: ${pupils}`;
        } else if (d.id === 'chapel_hq' && hq.level > 0) {
          const ce = getHubChapelEffect(hub);
          extraMeta = ` · +${ce.moralBonus} moral/d · −${Math.round(ce.growthSlow * 100)}% ahorro · +${ce.attractPts} atract.`;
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
          if (hub.isMain) {
            const needs = getHubDailyNeeds(hub);
            const totSurp = EXPORT_ORDER.reduce((acc, k) => acc + getExportSurplus(hub, k, needs), 0);
            const impList = getExternalImportNeeds(hub, needs);
            const topNeed = impList.length > 0 ? RES_INFO[impList[0].key].short : 'cubierto';
            extraMeta = ` · Excedente (${EXPORT_RESERVE_DAYS}/${EXPORT_RESERVE_GOODS_DAYS}d): ${totSurp} uds. · Importa: ${topNeed}`;
          } else {
            const base = getMainHub();
            const capDay = 6 + hq.level * 4;
            extraMeta = ` · Enlace con ${base ? base.name : 'base'} (cap. ${capDay} uds./viaje)`;
          }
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

        const avgEcon = wList.length ? workerEconSpec(avgXp) : null;
        const closedReason = hq.level > 0 ? getHqWeatherClosedReason(hub, d.id) : '';
        const isFocus = focusedHqId === d.id;
        html += `
          <div class="refugio-card${isFocus ? ' is-focus' : ''}${closedReason ? ' is-warn' : ''}" data-hq-card="${d.id}">
            <div class="refugio-card-row">
              <div>
                <div class="refugio-card-title">${disp.glyph} ${disp.name} ${hq.level > 0 ? `<span style="color:${disp.color};font-weight:800;">Nv.${hq.level}</span>` : '<span style="color:#64748B;">(Sin construir)</span>'}${closedReason ? ` <span style="color:#0284C7;font-size:0.72rem;font-weight:800;">· ❄ Cerrada: ${closedReason}</span>` : ''}</div>
                <div class="refugio-card-meta">${disp.role}${hq.level > 0 ? ` · Tope XP ${xpCap}${avgEcon ? ` · ${avgEcon.name} XP ${avgXp} (${avgEcon.wage}🪙 · imp. ${Math.round(avgEcon.taxRate * 100)}% · ahorro ${avgEcon.saveDay}🪙/d)` : ''}${extraMeta}` : ''}</div>
                ${disp.recipe ? `<div class="refugio-recipe">${disp.recipe}</div>` : ''}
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
                    ? `<button type="button" class="refugio-btn-sm" data-action="hq-upg" data-hq="${d.id}" ${canUpg ? '' : 'disabled'}>${!schOk ? `🔒 Esc. ${reqSch}` : (hq.level === 0 ? 'Iniciar obra' : (d.id === 'chapel_hq' ? `${nextDisp.short} Nv.${nextLvl}` : `Obra Nv.${nextLvl}`))}</button>`
                    : '<span style="font-size:0.68rem;font-weight:800;color:#059669;">MÁX</span>')}
              </div>
            </div>
            ${hq.building
              ? formatBuildBarHtml(hq, `${nextDisp.short} Nv.${nextLvl}`)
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
      const immPct = Math.min(99, Math.round((hub.immigProg || 0) * 100));
      const seasonRateTxt = season.immigMult > 0
        ? `×${Math.round(season.immigMult * 100)}% (${season.note}) → <strong>+${Math.round(hubAtt.dailyGain * 100)}%/día</strong>`
        : `<strong>pasos cerrados</strong> · abre en ${season.daysUntilThaw}d (progreso guardado)`;
      html += `
        <div class="refugio-card${season.immigMult === 0 ? ' is-warn' : ''}">
          <div class="refugio-card-row">
            <div style="width:100%;">
              <div class="refugio-card-title">🏕 Refugio Comunitario · ${shUsed}/${hub.shelterCap} plazas · Atractivo ${hubAtt.total}/100</div>
              <div class="refugio-card-meta">Gratis (0🪙 alquiler · 0🪙 mant.). En zona helada solo llegan emigrantes fuera del invierno polar si el calor ≥ 45% y hay comida.${getHubSchoolTargetXp(hub) > 0 ? ` <strong>Escuela activa: llegan con XP ${getHubSchoolTargetXp(hub)}.</strong>` : ''}</div>
              <div class="refugio-card-meta" style="color:${season.color};margin-top:3px;">${season.icon} <strong>${season.name}</strong> (quedan ${season.daysLeft}d): ${seasonRateTxt}</div>
              <div class="refugio-cost-list tabular" style="margin-top:5px;">
                <span class="refugio-cost-chip ${hubAtt.schoolPts >= 17 ? 'is-ok' : 'is-work'}">📚 Esc. Nv.${hubAtt.schLvl}: ${hubAtt.schoolPts}/25</span>
                <span class="refugio-cost-chip ${hubAtt.leisurePts >= 15 ? 'is-ok' : 'is-work'}">♪ Ocio+Imp.: ${hubAtt.leisurePts}/25</span>
                <span class="refugio-cost-chip ${hubAtt.foodPts >= 15 ? 'is-ok' : (hubAtt.foodPts < 6 ? 'is-short' : 'is-haul')}">🍖 Com. (${hubAtt.foodDays}d): ${hubAtt.foodPts}/25</span>
                <span class="refugio-cost-chip ${hubAtt.fuelPts >= 15 ? 'is-ok' : (hubAtt.fuelPts < 6 ? 'is-short' : 'is-haul')}">🔥 Comb. (${hubAtt.fuelDays}d): ${hubAtt.fuelPts}/25</span>
                <span class="refugio-cost-chip ${hubAtt.chapelPts >= 10 ? 'is-ok' : (hubAtt.chapelPts > 0 ? 'is-work' : 'is-haul')}">⛪ ${hubAtt.chapelLvl > 0 ? `${hubAtt.chapelLabel} Nv.${hubAtt.chapelLvl}` : 'Fe'}: +${hubAtt.chapelPts}</span>
              </div>
              ${(() => {
                const avgSav = hubPpl.length ? Math.round(hubPpl.reduce((a, pp) => a + (pp.savings || 0), 0) / hubPpl.length) : 0;
                const avgYr = hubPpl.length ? (hubPpl.reduce((a, pp) => a + (pp.stayDays || 0), 0) / hubPpl.length / YEAR_DAYS) : 0;
                const soon = hubPpl.filter((pp) => (pp.savings || 0) >= SAVINGS_GOAL * 0.85).length;
                return `<div class="refugio-card-meta" style="margin-top:4px;">🧳 Bolsa media de retiro: <strong>${avgSav}/${SAVINGS_GOAL}🪙</strong> (${formatDaysCompact(avgYr)} años)${soon > 0 ? ` · <strong style="color:#b45309;">${soon} próximo${soon > 1 ? 's' : ''} a retirarse</strong>` : ''}. Novatos 0% ahorro · Expertos ahorran hasta ${SAVINGS_GOAL}🪙 (~10 años).</div>`;
              })()}
              <div class="refugio-build-wrap">
                <div class="refugio-build-label tabular${season.immigMult === 0 ? ' is-daydone' : ''}">
                  <span>Próximo emigrante${hub.lastImmMsg ? ` · ${hub.lastImmMsg}` : ''}</span>
                  <span>${immPct}%</span>
                </div>
                <div class="refugio-build-track"><div class="refugio-build-fill${season.immigMult === 0 ? ' is-daydone' : ''}" style="width:${immPct}%"></div></div>
              </div>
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
        const isHouseFocus = focusedHouseIdx === i;
        html += `
          <div class="refugio-card${h.cold ? ' is-warn' : ''}${isHouseFocus ? ' is-focus' : ''}" data-house-card="${i}">
            <div class="refugio-card-row">
              <div>
                <div class="refugio-card-title">🏠 Solar ${i + 1}: ${cur ? `${cur.name} Nv.${h.level} (${ten}/${cur.cap})` : 'Vacío'}</div>
                ${cur
                  ? `<div class="refugio-card-meta">Alquiler: <strong>${cur.rent}🪙/día</strong>${cur.maintCoins > 0 ? ` · Mant.: <strong>${maintLabel}/día</strong>` : ''} · 🔥 Casa: <strong>${(h.fuel || 0).toFixed(1)}/${maxFuel}</strong>${cur.heatDisc > 0 ? ` (−${Math.round(cur.heatDisc * 100)}% gasto)` : ''}${h.cold ? ' · ❄ SIN COMBUSTIBLE' : ''}</div>`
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
              : (next ? `<div class="refugio-cost"><span style="font-size:0.66rem;color:#475569;">Siguiente (${next.name}, ${next.cap} pl., alq. ${next.rent}🪙):</span>${formatCostStatusHtml(next.cost, h.paid, hub, next.workHours, h.level + 1)}</div>` : '')}
          </div>
        `;
      }
      html += `<div class="refugio-card-meta" style="padding:0 2px;">Consumo diario directo en almacén: Comida ${PRICES.food}🪙 · Calor ${PRICES.heat}🪙 (0🪙 Refugio) · Traje ${PRICES.clothes}🪙/3d (2d en inv.) · Ocio ${PRICES.leisure}🪙 · Cerveza ${PRICES.beer}🪙 (+6 moral) · Café ${PRICES.coffee}🪙 (+8% prod. frío) · Especias ${PRICES.spices}🪙 (+4 moral).</div>`;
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
      const mainHub = getMainHub();
      const extHqLvl = hub.hqs.export_hq ? hub.hqs.export_hq.level : 0;
      if (hub.isMain) {
        let totSurpUnits = 0;
        let totSurpCoins = 0;
        const expRows = EXPORT_ORDER.map((k) => {
          const info = RES_INFO[k];
          const qty = Math.floor(hub.stock[k] || 0);
          const rule = (tradeRules.export && tradeRules.export[k]) ? tradeRules.export[k] : null;
          const isEnabled = !(rule && rule.enabled === false);
          const isManualRes = !!(rule && typeof rule.reserve === 'number');
          const keep = getExportReserve(hub, k, needs);
          const surp = getExportSurplus(hub, k, needs);
          const dayUse = needs[k] || 0;
          if (surp > 0) {
            totSurpUnits += surp;
            totSurpCoins += surp * info.expVal;
          }
          return `
            <div class="refugio-trade-row">
              <div>
                <div style="font-size:0.75rem;font-weight:700;color:#0F172A;"><i class="refugio-stock-dot" style="background:${info.color}"></i> ${info.label} <small style="color:#64748B;font-weight:600;">(${qty} · ${dayUse > 0 ? `${dayUse.toFixed(1)}/d` : `${info.expVal}🪙`})</small></div>
                <div style="font-size:0.67rem;color:${surp > 0 ? '#047857' : '#64748B'};font-weight:${surp > 0 ? '700' : '500'};">Reserva mín.: <strong>${keep}</strong> (${isManualRes ? 'manual' : 'auto'})${isEnabled ? (surp > 0 ? ` · Exportable: +${surp}` : ' · Sin excedente') : ' · <span style="color:#B45309;">Exportación pausada</span>'}</div>
              </div>
              <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;justify-content:flex-end;">
                <button type="button" class="refugio-btn-sm ${isEnabled ? 'is-accent' : 'is-ghost'}" data-action="exp-toggle" data-kind="${k}">${isEnabled ? 'Exp: Sí' : 'Exp: No'}</button>
                <div class="refugio-stepper">
                  <button type="button" data-action="exp-step" data-kind="${k}" data-delta="-5" ${keep > 0 ? '' : 'disabled'}>−5</button>
                  <span class="tabular">${keep}</span>
                  <button type="button" data-action="exp-step" data-kind="${k}" data-delta="5">+5</button>
                </div>
                <button type="button" class="refugio-btn-sm is-ghost" data-action="exp-auto" data-kind="${k}" ${isManualRes ? '' : 'disabled'}>Auto</button>
              </div>
            </div>
          `;
        }).join('');

        const impRows = IMPORT_ORDER.map((k) => {
          const info = RES_INFO[k];
          const qty = Math.floor(hub.stock[k] || 0);
          const rule = (tradeRules.import && tradeRules.import[k]) ? tradeRules.import[k] : null;
          const isEnabled = !(rule && rule.enabled === false);
          const isManualTgt = !!(rule && typeof rule.target === 'number');
          const autoTgt = getAutoImportTarget(hub, k, needs);
          const curTgt = isManualTgt ? rule.target : autoTgt;
          const unitPrice = getImportPrice(k);
          const packQty = 2;
          const packCost = unitPrice * packQty;
          const ownSurpCoins = info.expVal > 0 ? getExportSurplus(hub, k, needs) * info.expVal : 0;
          const availExcl = Math.max(0, Math.round(totSurpCoins - ownSurpCoins));
          const canBuy = availExcl + Math.floor(coins) >= packCost;
          const exMark = info.exclusive ? '★ ' : '';
          return `
            <div class="refugio-trade-row">
              <div>
                <div style="font-size:0.75rem;font-weight:700;color:#0F172A;"><i class="refugio-stock-dot" style="background:${info.color}"></i> ${exMark}${info.label} <small style="color:#64748B;font-weight:600;">(hay ${qty} · ${unitPrice}🪙/u)</small></div>
                <div style="font-size:0.67rem;color:#64748B;">Stock objetivo auto: <strong>${curTgt}</strong> (${isManualTgt ? 'manual' : 'auto'})${isEnabled ? '' : ' · <span style="color:#B45309;">Auto-imp. pausada</span>'}</div>
              </div>
              <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;justify-content:flex-end;">
                <button type="button" class="refugio-btn-sm ${isEnabled ? 'is-accent' : 'is-ghost'}" data-action="imp-toggle" data-kind="${k}">${isEnabled ? 'Auto: Sí' : 'Auto: No'}</button>
                <div class="refugio-stepper">
                  <button type="button" data-action="imp-step" data-kind="${k}" data-delta="-2" ${curTgt > 0 ? '' : 'disabled'}>−2</button>
                  <span class="tabular">${curTgt}</span>
                  <button type="button" data-action="imp-step" data-kind="${k}" data-delta="2">+2</button>
                </div>
                <button type="button" class="refugio-btn-sm is-ghost" data-action="imp-auto" data-kind="${k}" ${isManualTgt ? '' : 'disabled'}>Auto</button>
                <button type="button" class="refugio-btn-sm is-amber" data-action="import-res" data-kind="${k}" ${canBuy ? '' : 'disabled'}>+${packQty} (${packCost}🪙)</button>
              </div>
            </div>
          `;
        }).join('');
        const hasManualRules = Object.keys((tradeRules && tradeRules.export) || {}).length > 0 || Object.keys((tradeRules && tradeRules.import) || {}).length > 0;
        html += `
          <div class="refugio-card">
            <div class="refugio-card-row" style="margin-bottom:6px;">
              <div>
                <div class="refugio-card-title">⚓ Muelles de carga (reglas de exportación)</div>
                <div class="refugio-card-meta">${extHqLvl > 0 ? `Muelles Nv.${extHqLvl} activos: ` : 'Construye Muelles para automatizar: '}solo se exporta lo que supere tu reserva mínima (disponible: <strong>${totSurpUnits} uds. ≈ ${Math.round(totSurpCoins)}🪙</strong>).</div>
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;">
                ${hasManualRules ? `<button type="button" class="refugio-btn-sm is-ghost" data-action="trade-reset-all">Todo Auto</button>` : ''}
                <button type="button" class="refugio-btn-sm is-accent" data-action="export-hub" ${totSurpUnits > 0 || player.stack.length > 0 ? '' : 'disabled'}>⚓ Exportar</button>
              </div>
            </div>
            <div>${expRows}</div>
          </div>
          <div class="refugio-card">
            <div class="refugio-card-title" style="margin-bottom:3px;">↙ Reglas de importación / Trueque en Muelles</div>
            <div class="refugio-card-meta" style="margin-bottom:6px;">★ Exclusivos: <strong>Cerveza</strong> (+moral/atract.), <strong>Café</strong> (+8% prod. frío), <strong>Especias</strong> (+moral). Primero <strong>trueque</strong> (≈ ${Math.round(totSurpCoins)}🪙) y luego 🪙 (${Math.floor(coins)}🪙).</div>
            <div>${impRows}</div>
          </div>
        `;
      } else {
        const baseName = mainHub ? mainHub.name : 'Campo base';
        const touchingBase = mainHub ? areWarehousesTouching(hub, mainHub) : false;
        const routeBase = mainHub ? tradeRoutes.find((r) => (r.aId === hub.id && r.bId === mainHub.id) || (r.aId === mainHub.id && r.bId === hub.id)) : null;
        html += `
          <div class="refugio-card">
            <div class="refugio-card-row" style="margin-bottom:6px;">
              <div>
                <div class="refugio-card-title">🛷 Trineos de perros ↔ ${baseName}</div>
                <div class="refugio-card-meta">El comercio exterior se realiza únicamente desde los <strong>Muelles de carga</strong> de ${baseName}. Este puesto envía excedentes al depósito central y recibe suministros, cerveza, café y especias.</div>
                <div class="refugio-card-meta" style="margin-top:3px;color:${touchingBase ? '#0284C7' : (extHqLvl > 0 || routeBase ? '#059669' : '#B45309')};"><strong>Estado:</strong> ${touchingBase ? '⚡ Almacenes en contacto (reparto instantáneo)' : (extHqLvl > 0 ? `🛷 Sede Trineos Nv.${extHqLvl} activa${routeBase && routeBase.carrying && routeBase.amount > 0 ? ` · en ruta: ${routeBase.amount} ${RES_INFO[routeBase.carrying].short}` : ''}` : (routeBase ? '🛷 Enlace pasivo desde Muelles del base (construye Trineos para acelerar)' : 'Sin enlace · construye Trineos de perros en Sedes'))}</div>
              </div>
              <div style="display:flex;flex-direction:column;gap:5px;">
                <button type="button" class="refugio-btn-sm is-accent" data-action="sled-sync">🛷 Enviar/Traer</button>
                <button type="button" class="refugio-btn-sm is-ghost" data-action="open-base-trade">⚓ Ir a Muelles</button>
              </div>
            </div>
            <div class="refugio-grid-3">
              ${EXCLUSIVE_IMPORTS.map((k) => {
                const info = RES_INFO[k];
                const here = Math.floor(hub.stock[k] || 0);
                const inBase = mainHub ? Math.floor(mainHub.stock[k] || 0) : 0;
                return `<div class="refugio-stock-chip"><span><i class="refugio-stock-dot" style="background:${info.color}"></i>${info.short}</span><strong class="tabular">${here} <small style="color:#64748B;">(base ${inBase})</small></strong></div>`;
              }).join('')}
            </div>
          </div>
        `;
      }
      const others = hubs.filter((h) => h.id !== hub.id);
      html += `<div class="refugio-card"><div class="refugio-card-title" style="margin-bottom:3px;">🔗 Red de mensajería y almacenes</div>
        <div class="refugio-card-meta" style="margin-bottom:4px;">Almacenes que se tocan (≤ ${getWarehouseRadius() * 2}px) equilibran stock al <strong>instante</strong>. Los puestos lejanos se enlazan con el campo base mediante <strong>Trineos de perros</strong>.</div>`;
      if (others.length === 0) {
        html += `<div class="refugio-card-meta">Funda un segundo asentamiento en Expansión para abrir rutas de trineos de perros hacia ${hub.name}.</div>`;
      } else {
        for (let i = 0; i < others.length; i++) {
          const o = others[i];
          const touching = areWarehousesTouching(hub, o);
          const distPx = Math.round(Math.hypot(hub.cx - o.cx, hub.cy - o.cy));
          const route = tradeRoutes.find((r) => (r.aId === hub.id && r.bId === o.id) || (r.aId === o.id && r.bId === hub.id));
          const viaBase = !hub.isMain && !o.isMain && !touching;
          const statusHtml = touching
            ? `<span style="font-size:0.68rem;font-weight:800;color:#0284C7;">⚡ Instantáneo</span>`
            : (route
              ? `<span style="font-size:0.68rem;font-weight:800;color:#059669;">🛷 Trineos auto</span>`
              : (viaBase
                ? `<span style="font-size:0.68rem;font-weight:700;color:#64748B;">Vía base</span>`
                : `<span style="font-size:0.68rem;font-weight:700;color:#64748B;">Sin enlace</span>`));
          const subTxt = touching
            ? `Almacenes en contacto (${distPx}px) · equilibrio automático`
            : (route
              ? `Trineos de perros (${distPx}px)${route.carrying && route.amount > 0 ? ` · lleva ${route.amount} ${RES_INFO[route.carrying].short}` : ''} · último: +${route.lastProfit || 0}🪙`
              : (viaBase
                ? `Los puestos secundarios intercambian a través de ${mainHub ? mainHub.name : 'el campo base'}`
                : `A ${distPx}px · construye Trineos de perros o amplía el Almacén`));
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
    if (ui.hpVal) {
      const hpInt = Math.max(0, Math.min(player.maxHp, Math.round(player.hp)));
      ui.hpVal.textContent = `${hpInt}`;
      if (ui.hpWrap) {
        ui.hpWrap.classList.toggle('is-cold', !player.inCamp);
        ui.hpWrap.classList.toggle('is-warn', hpInt < 60 && hpInt >= 30);
        ui.hpWrap.classList.toggle('is-danger', hpInt < 30);
      }
    }
    if (ui.bagLabel) ui.bagLabel.textContent = getCargoTierInfo().short;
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
    const hudSeason = getSeasonInfo(day);
    if (ui.dayVal) ui.dayVal.textContent = `${hudSeason.icon} D${day} · ${String(Math.floor(dayTime)).padStart(2, '0')}h`;
    const curTempC = getAmbientTempAt(player.x, player.y);
    const coldSpec = getPlayerColdResistSpec();
    const extremeWeather = isPlayerGatherBlocked(curTempC);
    if (ui.tempVal) {
      ui.tempVal.textContent = gustActive > 0 ? `🌬 ${curTempC}°C` : (extremeWeather ? `❄ ${curTempC}°C` : `${curTempC}°C`);
    }
    if (ui.tempWrap) {
      ui.tempWrap.classList.toggle('is-extreme', extremeWeather);
      ui.tempWrap.setAttribute(
        'title',
        extremeWeather
          ? `Ventisca o < ${coldSpec.minTempC}°C: sin recolección (equipo reduce frío −${coldSpec.resistPct}%)`
          : `Temperatura exterior · equipo reduce frío −${coldSpec.resistPct}% (tol. ${coldSpec.minTempC}°C)`
      );
    }
    const fc = getWeatherForecast(near);
    if (ui.forecastVal) {
      ui.forecastVal.textContent = fc.shortText;
    }
    if (ui.forecastWrap) {
      ui.forecastWrap.classList.toggle('is-storm', fc.level === 'storm');
      ui.forecastWrap.classList.toggle('is-frost', fc.level === 'frost');
      ui.forecastWrap.setAttribute('title', fc.detail);
    }
    if (ui.autoGatherWrap && ui.autoGatherVal) {
      const qLen = player.gatherQueue.length;
      ui.autoGatherWrap.classList.toggle('is-hidden', qLen === 0);
      if (qLen > 0) {
        const curPhase = player.gatherState && player.gatherState.phase === 'returning' ? '↩' : '⛏';
        ui.autoGatherVal.textContent = `🛷 ${curPhase} ×${qLen}`;
      }
    }
    if (ui.hubsVal) ui.hubsVal.textContent = String(hubs.length);
    if (ui.miniCap) {
      let totColdH = 0;
      let totFullBuf = 0;
      let totFrozen = 0;
      for (let i = 0; i < hubs.length; i++) {
        const al = getHubMinimapAlerts(hubs[i]);
        if (al.coldHub) totFrozen++;
        totColdH += al.coldHouses;
        totFullBuf += al.fullOutBuf;
      }
      const alertParts = [];
      if (totFrozen > 0) alertParts.push(`🔥${totFrozen} frío`);
      if (totColdH > 0) alertParts.push(`❄${totColdH} casa${totColdH > 1 ? 's' : ''}`);
      if (totFullBuf > 0) alertParts.push(`📦${totFullBuf}`);
      ui.miniCap.textContent = pickingSite
        ? 'Toca solar verde'
        : (alertParts.length > 0 ? `⚠ ${alertParts.join(' · ')}` : `${near.name} (${hubs.length} núcl.)`);
    }
    if (miniCanvas) {
      miniCanvas.setAttribute(
        'title',
        'Leyenda minimapa: 🔴 anillo = núcleo frío · 🔵 punto = casa sin combustible · 🟠 punto = muelle lleno · clic en núcleo = viaje rápido'
      );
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

  function tryOpenStructureAtCanvas(clientX, clientY) {
    if (!canvas || phase !== 'PLAYING' || pickingSite) return false;
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const wx = sx - vw * 0.5 + camX;
    const wy = sy - vh * 0.5 + camY;
    let bestDist = Infinity;
    let pick = null;
    for (let h = 0; h < hubs.length; h++) {
      const hub = hubs[h];
      for (let i = 0; i < HQ_DEFS.length; i++) {
        const d = HQ_DEFS[i];
        const dist = Math.hypot((hub.cx + d.dx) - wx, (hub.cy + d.dy) - wy);
        if (dist < 36 && dist < bestDist) {
          bestDist = dist;
          pick = { tab: 'hqs', hubId: hub.id, hqId: d.id, houseIdx: null };
        }
      }
      for (let i = 0; i < hub.houses.length; i++) {
        const hs = hub.houses[i];
        const dist = Math.hypot((hub.cx + hs.dx) - wx, (hub.cy + hs.dy) - wy);
        if (dist < 36 && dist < bestDist) {
          bestDist = dist;
          pick = { tab: 'houses', hubId: hub.id, hqId: null, houseIdx: i };
        }
      }
      const whDist = Math.hypot((hub.cx + 115) - wx, (hub.cy - 55) - wy);
      if (whDist < 42 && whDist < bestDist) {
        bestDist = whDist;
        pick = { tab: 'trade', hubId: hub.id, hqId: null, houseIdx: null };
      }
      const fDist = Math.hypot(hub.cx - wx, hub.cy - wy);
      if (fDist < 38 && fDist < bestDist) {
        bestDist = fDist;
        pick = { tab: 'summary', hubId: hub.id, hqId: null, houseIdx: null };
      }
    }
    if (!pick) return false;
    focusedHqId = pick.hqId;
    focusedHouseIdx = pick.houseIdx;
    openPanel(pick.tab, pick.hubId);
    if (ui.panelBody && ui.panelBody.querySelector) {
      const focusEl = ui.panelBody.querySelector('.is-focus');
      if (focusEl && typeof focusEl.scrollIntoView === 'function') {
        focusEl.scrollIntoView({ block: 'center' });
      }
    }
    apiRef && apiRef.audio.play('click');
    return true;
  }

  function tryQueueAutoGatherAtCanvas(clientX, clientY) {
    if (!canvas || phase !== 'PLAYING' || pickingSite || !hasMaxSledAndDogs()) return false;
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const wx = sx - vw * 0.5 + camX;
    const wy = sy - vh * 0.5 + camY;
    const gx = Math.round(wx / SECTOR_SIZE);
    const gy = Math.round(wy / SECTOR_SIZE);
    const sec = sectors.get(skey(gx, gy));
    if (!sec || !sec.explored || sec.biome === 'valley' || !sec.nodes || !sec.nodes.length) return false;

    const curT = getAmbientTempAt(wx, wy);
    if (isPlayerGatherBlocked(curT)) {
      const limC = getPlayerGatherMinTempC();
      showToast(gustActive > 0 ? '🌬 Ventisca: espera a que amaine para enviar el trineo' : `❄ ${curT}°C (< ${limC}°C): demasiado frío`);
      return true;
    }
    if (player.gatherQueue.length >= 12) {
      showToast('Máx. 12 vueltas en cola');
      return true;
    }
    player.gatherQueue.push({ gx: sec.gx, gy: sec.gy, wx: sec.cx, wy: sec.cy });
    if (!player.gatherState) {
      player.gatherState = Object.assign({ phase: player.stack.length >= getBagCap() ? 'returning' : 'to_sector', waitSec: 0 }, player.gatherQueue[0]);
    }
    const bName = (BIOME_DEFS[sec.biome] && BIOME_DEFS[sec.biome].name) || 'Sector';
    spawnFloat(sec.cx, sec.cy - 20, `🛷 ${bName} ×${player.gatherQueue.length}`, '#0284C7', 12);
    apiRef && apiRef.audio.play('click');
    syncHUD();
    return true;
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
            <span class="refugio-metric is-hp" data-el="hpWrap" aria-label="Vida del líder" title="Fuera del campamento pierdes vida por frío">❤ <strong data-el="hpVal">100</strong></span>
            <span class="refugio-metric is-coins"><strong data-el="coinsVal">95🪙</strong></span>
            <span class="refugio-metric is-pop" data-el="popWrap">Hab. <strong data-el="popVal">4/10</strong></span>
            <span class="refugio-metric is-free" data-el="freeWrap" aria-label="Trabajadores libres" title="Trabajadores libres en el núcleo cercano">Lib. <strong data-el="freeVal">4</strong></span>
            <span class="refugio-metric"><span data-el="bagLabel">Moch.</span> <strong data-el="bagVal">0/8</strong></span>
            <span class="refugio-metric hide-mobile"><strong data-el="dayVal">D1 · 02h</strong></span>
            <span class="refugio-metric is-temp hide-mobile" data-el="tempWrap"><strong data-el="tempVal">-14°C</strong></span>
            <span class="refugio-metric is-forecast hide-mobile" data-el="forecastWrap"><strong data-el="forecastVal">Prev.</strong></span>
            <span class="refugio-auto-badge is-hidden" data-el="autoGatherWrap"><span data-el="autoGatherVal">🛷 ×1</span><button type="button" class="refugio-auto-cancel" data-action="cancel-auto-gather" aria-label="Cancelar vueltas automáticas">✕</button></span>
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

      <div class="refugio-hint" data-el="hint">WASD/Arrastra para mover · Detente en obras o almacén para descargar · Pulsa una sede en el mapa para abrirla · E abre Pueblo</div>

      <div class="game-modal-backdrop is-open" data-el="readyOverlay" role="dialog" aria-modal="true" aria-label="Refugio">
        <div class="game-modal refugio-intro-modal">
          <h2 style="margin:0 0 6px;">Refugio</h2>
          <p class="refugio-intro-desc">
            Economía circular invernal sin fin. Mantén vivo el <strong>Horno Central</strong>, gestiona turnos de <strong>8h trabajo · 8h consumo · 8h sueño</strong> y expande núcleos hacia el Norte, Oeste y Este.
          </p>
          <div class="refugio-legend">
            <div class="refugio-legend-item"><strong>Puerto costero y trineos</strong>El mar polar cierra el sur: los Muelles de carga del base negocian con el exterior y los puestos lejanos enlazan con trineos de perros.</div>
            <div class="refugio-legend-item"><strong>Clima cíclico y reservas</strong>El clima oscila por estaciones: ganadería y pesca cierran en hielo extremo, dependiendo del Almacén.</div>
            <div class="refugio-legend-item"><strong>Parada, equipo y gestión</strong>Detente encima para descargar o surtir; pulsa cualquier sede del mapa o usa Héroe, Economía y Comercio.</div>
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
            <button type="button" class="refugio-tab" data-action="panel-tab" data-tab="hero">Héroe</button>
            <button type="button" class="refugio-tab" data-action="panel-tab" data-tab="economy">Economía</button>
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
      hpVal: q('hpVal'),
      hpWrap: q('hpWrap'),
      coinsVal: q('coinsVal'),
      popVal: q('popVal'),
      popWrap: q('popWrap'),
      freeVal: q('freeVal'),
      freeWrap: q('freeWrap'),
      bagLabel: q('bagLabel'),
      bagVal: q('bagVal'),
      dayVal: q('dayVal'),
      tempVal: q('tempVal'),
      tempWrap: q('tempWrap'),
      forecastVal: q('forecastVal'),
      forecastWrap: q('forecastWrap'),
      autoGatherWrap: q('autoGatherWrap'),
      autoGatherVal: q('autoGatherVal'),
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
        focusedHqId = null;
        focusedHouseIdx = null;
        openPanel('summary');
      } else if (act === 'close-panel') {
        closePanel();
      } else if (act === 'panel-hub') {
        panelHubId = Number(btn.getAttribute('data-hub')) || 0;
        focusedHqId = null;
        focusedHouseIdx = null;
        renderPanel();
      } else if (act === 'panel-tab') {
        panelTab = btn.getAttribute('data-tab') || 'summary';
        focusedHqId = null;
        focusedHouseIdx = null;
        renderPanel();
      } else if (act === 'stoke-hub') {
        manualStokeFromWarehouse(panelHubId);
        renderPanel();
        syncHUD();
      } else if (act === 'export-hub') {
        manualExportSurplus(panelHubId);
        renderPanel();
        syncHUD();
      } else if (act === 'sled-sync') {
        manualSledSync(panelHubId);
        renderPanel();
        syncHUD();
      } else if (act === 'open-base-trade') {
        const base = getMainHub();
        if (base) panelHubId = base.id;
        panelTab = 'trade';
        renderPanel();
      } else if (act === 'import-res') {
        manualImportResource(panelHubId, btn.getAttribute('data-kind'), 2);
        renderPanel();
        syncHUD();
      } else if (act === 'exp-toggle') {
        const rk = btn.getAttribute('data-kind');
        if (rk && EXPORT_ORDER.includes(rk)) {
          const prev = tradeRules.export[rk] || {};
          const nextEn = prev.enabled === false;
          if (nextEn && typeof prev.reserve !== 'number') delete tradeRules.export[rk];
          else tradeRules.export[rk] = { ...prev, enabled: nextEn };
          apiRef && apiRef.audio.play('click');
          renderPanel();
        }
      } else if (act === 'exp-step') {
        const rk = btn.getAttribute('data-kind');
        const delta = Number(btn.getAttribute('data-delta')) || 0;
        const hCur = hubs[panelHubId];
        if (rk && EXPORT_ORDER.includes(rk) && hCur) {
          const prev = tradeRules.export[rk] || {};
          const curKeep = typeof prev.reserve === 'number' ? prev.reserve : getAutoExportReserve(hCur, rk);
          const nextKeep = Math.max(0, Math.min(250, curKeep + delta));
          tradeRules.export[rk] = { ...prev, reserve: nextKeep };
          apiRef && apiRef.audio.play('click');
          renderPanel();
        }
      } else if (act === 'exp-auto') {
        const rk = btn.getAttribute('data-kind');
        if (rk && tradeRules.export[rk]) {
          if (tradeRules.export[rk].enabled === false) delete tradeRules.export[rk].reserve;
          else delete tradeRules.export[rk];
          apiRef && apiRef.audio.play('click');
          renderPanel();
        }
      } else if (act === 'imp-toggle') {
        const rk = btn.getAttribute('data-kind');
        if (rk && IMPORT_ORDER.includes(rk)) {
          const prev = tradeRules.import[rk] || {};
          const nextEn = prev.enabled === false;
          if (nextEn && typeof prev.target !== 'number') delete tradeRules.import[rk];
          else tradeRules.import[rk] = { ...prev, enabled: nextEn };
          apiRef && apiRef.audio.play('click');
          renderPanel();
        }
      } else if (act === 'imp-step') {
        const rk = btn.getAttribute('data-kind');
        const delta = Number(btn.getAttribute('data-delta')) || 0;
        const hCur = hubs[panelHubId];
        if (rk && IMPORT_ORDER.includes(rk) && hCur) {
          const prev = tradeRules.import[rk] || {};
          const curTgt = typeof prev.target === 'number' ? prev.target : getAutoImportTarget(hCur, rk);
          const nextTgt = Math.max(0, Math.min(120, curTgt + delta));
          tradeRules.import[rk] = { ...prev, target: nextTgt };
          apiRef && apiRef.audio.play('click');
          renderPanel();
        }
      } else if (act === 'imp-auto') {
        const rk = btn.getAttribute('data-kind');
        if (rk && tradeRules.import[rk]) {
          if (tradeRules.import[rk].enabled === false) delete tradeRules.import[rk].target;
          else delete tradeRules.import[rk];
          apiRef && apiRef.audio.play('click');
          renderPanel();
        }
      } else if (act === 'trade-reset-all') {
        tradeRules = { export: {}, import: {} };
        apiRef && apiRef.audio.play('click');
        renderPanel();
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
      } else if (act === 'toggle-auto-assign') {
        const th = hubs[panelHubId];
        if (th) {
          th.autoReassign = !(th.autoReassign !== false);
          if (th.autoReassign) runSeasonalAndAutoReassign(th, null);
          apiRef && apiRef.audio.play('click');
          renderPanel();
          syncHUD();
        }
      } else if (act === 'cycle-prio') {
        const th = hubs[panelHubId];
        if (th) {
          const idx = PRIO_KEYS.indexOf(th.prioPreset || 'balanced');
          th.prioPreset = PRIO_KEYS[(idx + 1) % PRIO_KEYS.length];
          if (th.autoReassign !== false) runSeasonalAndAutoReassign(th, null);
          apiRef && apiRef.audio.play('click');
          renderPanel();
          syncHUD();
        }
      } else if (act === 'cancel-auto-gather') {
        clearAutoGather();
        apiRef && apiRef.audio.play('click');
        syncHUD();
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
      if (dist < 14) {
        if (pickingSite) {
          tryPickSiteAtCanvas(clientX, clientY);
        } else if (!tryOpenStructureAtCanvas(clientX, clientY)) {
          tryQueueAutoGatherAtCanvas(clientX, clientY);
        }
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
