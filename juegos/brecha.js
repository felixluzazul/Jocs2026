"use strict";

/* ===================================================================
   JUEGO 2: BRECHA (Puertas y Hordas — Niveles aleatorios infinitos)
   =================================================================== */

function createBrechaGame() {
  const SAVE_KEY = 'trazo_arcade_brecha_save';
  const ROAD_W = 420;
  const LANE_W = ROAD_W / 2;
  const MAX_VISIBLE_SOLDIERS = 32;
  const MAX_BULLETS = 96;
  const MAX_ENEMIES = 75;
  const MAX_PARTICLES = 150;
  const BULLET_SPEED = 740;
  const SQUAD_KEY_SPEED = 360;
  const SPEED_MIN = 0.65;
  const SPEED_MAX = 1.55;
  const BARRIER_MIN_LEVEL = 41; // Bloqueos físicos a partir de >40
  const BONUS_EVERY = 3; // Pantalla bonus cada 3 niveles superados
  const LASER_SPS_THRESHOLD = 60; // Láseres continuos al superar 60 disp./s
  const GATE_BLAST_X = 62; // Alcance lateral de la onda al cruzar una puerta
  const GATE_BLAST_Y = 128; // Alcance frontal/trasero de la onda al cruzar una puerta

  // Armas equipables para los líderes (1/10 del batallón, últimos en morir)
  const WEAPON_KEYS = ['shotgun', 'sniper', 'cannon', 'laser'];
  const WEAPON_DEFS = {
    shotgun: { id: 'shotgun', name: 'Escopeta', short: 'ESC', glyph: '❖', color: '#059669', dark: '#065F46', cd: 0.78 },
    sniper: { id: 'sniper', name: 'Rifle', short: 'RFL', glyph: '⌖', color: '#0284C7', dark: '#075985', cd: 1.02 },
    cannon: { id: 'cannon', name: 'Cañón', short: 'CÑN', glyph: '●', color: '#EA580C', dark: '#9A3412', cd: 1.32 },
    laser: { id: 'laser', name: 'Láser', short: 'LSR', glyph: '║', color: '#9333EA', dark: '#581C87', cd: 0 }
  };

  const TACTICS_PRESETS = [
    { id: 'front', label: 'Recto', fanDeg: 6, pctFront: 100, pctNear: 0, pctStrong: 0 },
    { id: 'balanced', label: 'Equilibrado', fanDeg: 16, pctFront: 50, pctNear: 30, pctStrong: 20 },
    { id: 'defense', label: 'Defensa', fanDeg: 28, pctFront: 25, pctNear: 65, pctStrong: 10 },
    { id: 'boss', label: 'Cazajefes', fanDeg: 10, pctFront: 20, pctNear: 15, pctStrong: 65 }
  ];

  function normalizeTactics(raw) {
    const fanDeg = Math.max(0, Math.min(45, Math.round(Number(raw && raw.fanDeg !== undefined ? raw.fanDeg : 16))));
    let f = Math.max(0, Math.round(Number(raw && raw.pctFront !== undefined ? raw.pctFront : 50)));
    let n = Math.max(0, Math.round(Number(raw && raw.pctNear !== undefined ? raw.pctNear : 30)));
    let s = Math.max(0, Math.round(Number(raw && raw.pctStrong !== undefined ? raw.pctStrong : 20)));
    const sum = f + n + s;
    if (sum <= 0) {
      f = 50; n = 30; s = 20;
    } else if (sum !== 100) {
      f = Math.round((f / sum) * 100);
      n = Math.round((n / sum) * 100);
      s = Math.max(0, 100 - f - n);
      if (f + n + s !== 100) f = Math.max(0, 100 - n - s);
    }
    return { fanDeg, pctFront: f, pctNear: n, pctStrong: s };
  }

  // Generador procedural infinito: cada nivel es más largo y distinto en cada partida
  const MAX_LEVEL = 9999;
  const MAX_UPG_DMG = 30;
  const MAX_UPG_RATE = 22;
  const MAX_UPG_SQUAD = 30;

  const BASE_LEVELS = [
    { name: 'Primer avance', bossName: 'Centinela I', speed: 128, enemyHp: 1.6, gateBase: 4.5, bossHp: 68, reward: 26, escort: 0 },
    { name: 'Doble paso', bossName: 'Coloso II', speed: 134, enemyHp: 2.2, gateBase: 5.5, bossHp: 115, reward: 34, escort: 0 },
    { name: 'Cruce blindado', bossName: 'Molino III', speed: 138, enemyHp: 2.9, gateBase: 6.8, bossHp: 175, reward: 44, escort: 0 },
    { name: 'Corredor rojo', bossName: 'Quebrador IV', speed: 144, enemyHp: 3.7, gateBase: 8.2, bossHp: 255, reward: 56, escort: 0 },
    { name: 'Puente sitiado', bossName: 'Bastión V', speed: 148, enemyHp: 4.7, gateBase: 9.8, bossHp: 360, reward: 70, escort: 3 },
    { name: 'Fuego cruzado', bossName: 'Verdugo VI', speed: 152, enemyHp: 5.9, gateBase: 11.5, bossHp: 490, reward: 86, escort: 4 },
    { name: 'Marea densa', bossName: 'Acorazado VII', speed: 156, enemyHp: 7.4, gateBase: 13.5, bossHp: 660, reward: 105, escort: 4 },
    { name: 'Compuerta sur', bossName: 'Leviatán VIII', speed: 160, enemyHp: 9.2, gateBase: 16.0, bossHp: 880, reward: 128, escort: 5 },
    { name: 'Última línea', bossName: 'Soberano IX', speed: 164, enemyHp: 11.4, gateBase: 18.8, bossHp: 1160, reward: 155, escort: 6 },
    { name: 'Ciudadela final', bossName: 'Emperador X', speed: 168, enemyHp: 14.0, gateBase: 22.0, bossHp: 1540, reward: 220, escort: 7 }
  ];

  const SECTOR_NOUNS = [
    'Pasarela', 'Baluarte', 'Muralla', 'Viaducto', 'Fortaleza', 'Trinchera',
    'Calzada', 'Bastión', 'Garganta', 'Ciudadela', 'Compuerta', 'Frontera'
  ];
  const SECTOR_ADJS = [
    'férrea', 'austral', 'roja', 'sitiada', 'blindada', 'alta',
    'oculta', 'helada', 'eterna', 'brava', 'norte', 'imperial'
  ];
  const BOSS_TITLES = [
    'Titán', 'Centinela', 'Coloso', 'Acorazado', 'Leviatán', 'Verdugo',
    'Soberano', 'Quebrador', 'Guardián', 'Emperador', 'Ariete', 'Gólem'
  ];

  function toRoman(n) {
    if (n > 399) return `#${n}`;
    const vals = [
      [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
      [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']
    ];
    let rem = n;
    let out = '';
    for (let i = 0; i < vals.length; i++) {
      while (rem >= vals[i][0]) {
        out += vals[i][1];
        rem -= vals[i][0];
      }
    }
    return out;
  }

  function calcLevelLength(L) {
    if (L <= 10) return 3300 + (L - 1) * 340;
    let len = 6360;
    const extra = Math.min(L - 10, 90);
    for (let i = 1; i <= extra; i++) {
      len += Math.round(350 * Math.pow(0.978, i - 1));
    }
    if (L > 100) len += Math.min(4000, (L - 100) * 40);
    return Math.min(22000, len);
  }

  function getLevelConfig(levelNum) {
    const L = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(levelNum) || 1)));
    const length = calcLevelLength(L);
    // Las filas con puertas crecen mucho más despacio que el recorrido (curva sublineal)
    const gateRowBudget = Math.max(6, Math.round(4.6 + Math.pow(L, 0.45) * 2.1));
    // Enemigos progresivamente más rápidos en cada nivel (subida suave logarítmica desde Nv. 35)
    const enemySpeedMult = Number((1 + Math.min(0.85, (L - 1) * 0.025) + Math.log1p(Math.max(0, L - 35)) * 0.075).toFixed(3));
    const hasBarriers = L >= BARRIER_MIN_LEVEL;
    if (L <= BASE_LEVELS.length) {
      const b = BASE_LEVELS[L - 1];
      return {
        num: L,
        name: b.name,
        bossName: b.bossName,
        speed: b.speed,
        length,
        estSec: Math.round(length / b.speed),
        gateRowBudget,
        enemySpeedMult,
        hasBarriers,
        enemyHp: b.enemyHp,
        gateBase: b.gateBase,
        bossHp: b.bossHp,
        reward: b.reward,
        escort: b.escort
      };
    }
    const over = L - 10;
    const overA = Math.min(over, 25);
    const overB = Math.max(0, Math.min(over - 25, 120));
    const speed = Math.min(212, Math.round(168 + Math.sqrt(over) * 7.2));
    const enemyHp = Math.min(1e7, Number((14 * Math.pow(1.14, overA) * Math.pow(1.07, overB)).toFixed(1)));
    const gateBase = Math.min(1e6, Number((22 * Math.pow(1.11, overA) * Math.pow(1.055, overB)).toFixed(1)));
    const bossHp = Math.min(1e9, Math.round(1540 * Math.pow(1.16, overA) * Math.pow(1.08, overB)));
    const reward = Math.round(220 + over * 42 + Math.pow(over, 1.35) * 14);
    const escort = Math.min(10, 7 + Math.floor(over / 5));
    const noun = SECTOR_NOUNS[(L * 5 + 3) % SECTOR_NOUNS.length];
    const adj = SECTOR_ADJS[(L * 7 + 1) % SECTOR_ADJS.length];
    const bossTitle = BOSS_TITLES[(L * 5 + 2) % BOSS_TITLES.length];
    return {
      num: L,
      name: `${noun} ${adj}`,
      bossName: `${bossTitle} ${toRoman(L)}`,
      speed,
      length,
      estSec: Math.round(length / speed),
      gateRowBudget,
      enemySpeedMult,
      hasBarriers,
      enemyHp,
      gateBase,
      bossHp,
      reward,
      escort
    };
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

  function generateRunSeed() {
    return ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 1;
  }

  // Posiciones precalculadas en espiral compacta (filotaxis) para la escuadra
  const FORMATION = [];
  for (let i = 0; i < MAX_VISIBLE_SOLDIERS; i++) {
    if (i === 0) {
      FORMATION.push({ x: 0, y: 0 });
    } else {
      const angle = i * 2.3999632; // ángulo áureo
      const radius = 11.5 * Math.sqrt(i);
      FORMATION.push({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius * 0.72 });
    }
  }

  function loadSave() {
    const def = {
      coins: 0,
      unlockedLevel: 1,
      bestLevelCleared: 0,
      upgDamage: 0,
      upgRate: 0,
      upgSquad: 0,
      tactics: normalizeTactics(null),
      bonusReady: false,
      pendingBonus: { squad: 0, rate: 0, power: 0, weapon: null }
    };
    try {
      const raw = Storage.get(SAVE_KEY, '');
      if (!raw) return def;
      const parsed = JSON.parse(raw);
      const best = Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(parsed.bestLevelCleared) || 0)));
      let unlocked = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(parsed.unlockedLevel) || 1)));
      // Si el jugador ya había completado el antiguo nivel 10, desbloquea automáticamente el 11
      if (best >= unlocked && unlocked < MAX_LEVEL) {
        unlocked = best + 1;
      }
      const pb = parsed.pendingBonus && typeof parsed.pendingBonus === 'object' ? parsed.pendingBonus : {};
      const weaponOk = typeof pb.weapon === 'string' && WEAPON_DEFS[pb.weapon] ? pb.weapon : null;
      return {
        coins: Math.max(0, Math.floor(Number(parsed.coins) || 0)),
        unlockedLevel: unlocked,
        bestLevelCleared: best,
        upgDamage: Math.max(0, Math.min(MAX_UPG_DMG, Math.floor(Number(parsed.upgDamage) || 0))),
        upgRate: Math.max(0, Math.min(MAX_UPG_RATE, Math.floor(Number(parsed.upgRate) || 0))),
        upgSquad: Math.max(0, Math.min(MAX_UPG_SQUAD, Math.floor(Number(parsed.upgSquad) || 0))),
        tactics: normalizeTactics(parsed.tactics),
        bonusReady: Boolean(parsed.bonusReady),
        pendingBonus: {
          squad: Math.max(0, Math.min(45, Math.floor(Number(pb.squad) || 0))),
          rate: Math.max(0, Math.min(70, Math.floor(Number(pb.rate) || 0))),
          power: Math.max(0, Math.min(70, Math.floor(Number(pb.power) || 0))),
          weapon: weaponOk
        }
      };
    } catch {
      return def;
    }
  }

  function persistSave(s) {
    Storage.set(SAVE_KEY, JSON.stringify(s));
  }

  function upgradeCost(kind, lvl) {
    const base = kind === 'damage' ? 16 : kind === 'rate' ? 18 : 20;
    const earlyExp = kind === 'damage' ? 1.48 : kind === 'rate' ? 1.52 : 1.46;
    const lateExp = kind === 'rate' ? 1.32 : 1.28;
    if (lvl <= 12) return Math.round(base * Math.pow(earlyExp, lvl));
    return Math.round(base * Math.pow(earlyExp, 12) * Math.pow(lateExp, lvl - 12));
  }

  function getBaseStats(s) {
    return {
      damage: 1 + s.upgDamage * 0.28 + Math.max(0, s.upgDamage - 12) * 0.16,
      fireRate: 4.2 * (1 + s.upgRate * 0.13), // ráfagas por segundo base
      startSquad: 5 + s.upgSquad * 2 + Math.max(0, s.upgSquad - 12)
    };
  }

  // Estado de la instancia
  let apiRef = null;
  let rootEl = null;
  let canvas = null;
  let ctx = null;
  let ui = {};
  let rafId = 0;
  let lastTime = 0;
  let unsubMute = null;
  const bound = {};

  // Geometría responsive del camino
  let viewW = 800;
  let viewH = 600;
  let dpr = 1;
  let roadScale = 1;
  let roadOffsetX = 0;
  let logicalH = 720;
  let squadY = 580;

  // Progreso persistente y fase: 'READY' | 'PLAYING' | 'BOSS' | 'BONUS' | 'PAUSED' | 'VICTORY' | 'DEFEAT' | 'BONUS_END'
  let save = loadSave();
  let selectedLevelIdx = Math.min(save.unlockedLevel - 1, MAX_LEVEL - 1);
  let phase = 'READY';

  // Estado de partida activa
  let levelCfg = getLevelConfig(1);
  let runSeed = 1;
  let isBonusMode = false;
  let distance = 0;
  let scrollOffset = 0;
  let speedMult = 1;
  let squadX = ROAD_W / 2;
  let squadCount = 5;
  let rateBonusPct = 0; // bono acumulado de cadencia en el nivel
  let powerBonusPct = 0; // bono acumulado de potencia/daño en el nivel
  let fireCooldown = 0;
  let muzzleFlash = 0;
  let marchPhase = 0;
  let squadHurtFlash = 0;
  let nextPairId = 1;

  // Acumuladores de cuota para reparto exacto de disparos (frente / cercano / fuerte)
  let quotaFront = 0;
  let quotaNear = 0;
  let quotaStrong = 0;

  // Líderes equipados (1/10 del total de tropas, últimos en morir)
  let leaderWeapons = [];
  let activeBeams = [];
  let bonusEarned = { squad: 0, rate: 0, power: 0, coins: 0, gates: 0, weapon: null };
  let bonusStreak = 0;

  let bullets = [];
  let gates = [];
  let barriers = [];
  let enemies = [];
  let events = [];
  let boss = null;
  let bossEscortTimer = 0;
  let bossBiteTimer = 0;
  const particles = [];
  const floats = [];
  const gateWaves = [];

  // Estadísticas de la ronda
  let runStats = {
    coinsEarned: 0,
    enemiesKilled: 0,
    gatesFlipped: 0,
    maxSquad: 5
  };

  // Control de sonido (evita saturación)
  let lastShootSfx = 0;
  let lastHitSfx = 0;
  let lastPopSfx = 0;

  // Temblor y controles
  let shakeTime = 0;
  let shakeMag = 0;
  let hudTimer = 0;
  let dragActive = false;
  let dragLastX = 0;
  let touchSpeed = 0; // -1 frenar | 0 normal | 1 acelerar
  const keys = { left: false, right: false, up: false, down: false };
  let clouds = [];
  let laserPulseTime = 0;

  function addShake(mag, dur) {
    if (REDUCED_MOTION) return;
    shakeMag = Math.max(shakeMag, mag);
    shakeTime = Math.max(shakeTime, dur);
  }

  function drawRoundedRect(c, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.arcTo(x + w, y, x + w, y + h, rad);
    c.arcTo(x + w, y + h, x, y + h, rad);
    c.arcTo(x, y + h, x, y, rad);
    c.arcTo(x, y, x + w, y, rad);
    c.closePath();
  }

  function spawnParticles(x, y, color, count, speed = 150, size = 5.5) {
    if (REDUCED_MOTION) return;
    for (let i = 0; i < count; i++) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.85);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 25,
        size: size * (0.65 + Math.random() * 0.7),
        color,
        life: 0,
        maxLife: 0.3 + Math.random() * 0.25
      });
    }
  }

  function spawnFloat(x, y, text, color = '#0F172A', size = 18) {
    floats.push({ x, y, text, color, size, life: 0, maxLife: 0.95 });
  }

  function getSquadRadius() {
    const vis = Math.min(squadCount, MAX_VISIBLE_SOLDIERS);
    if (vis <= 1) return 15;
    return Math.min(62, 14 + 10.5 * Math.sqrt(vis));
  }

  /* -------------------- Líderes, armas y escala de láser -------------------- */

  function getLeaderCap() {
    if (squadCount <= 0) return 0;
    return Math.max(1, Math.floor(squadCount / 10));
  }

  // Los líderes son el último 1/10 del batallón en morir: solo caen cuando squadCount baja de su número
  function syncLeadersOnLoss() {
    if (squadCount <= 0) {
      leaderWeapons.length = 0;
      return;
    }
    if (leaderWeapons.length > squadCount) {
      // Conservar los líderes de mayor nivel
      leaderWeapons.sort((a, b) => b.tier - a.tier);
      leaderWeapons.length = squadCount;
    }
  }

  function equipLeaderWeapon(weaponId, tierGain) {
    const def = WEAPON_DEFS[weaponId] || WEAPON_DEFS.shotgun;
    const gain = Math.max(1, Math.floor(Number(tierGain) || 1));
    const cap = getLeaderCap();
    if (leaderWeapons.length < cap) {
      leaderWeapons.push({ type: def.id, tier: gain, cd: 0.08 + Math.random() * 0.15 });
      return { mode: 'new', def, tier: gain };
    }
    // Todos los huecos de líder ocupados: mejorar el líder de menor nivel
    let bestIdx = 0;
    for (let i = 1; i < leaderWeapons.length; i++) {
      if (leaderWeapons[i].tier < leaderWeapons[bestIdx].tier) bestIdx = i;
    }
    const target = leaderWeapons[bestIdx];
    if (target.type === def.id) {
      target.tier += gain;
    } else {
      target.type = def.id;
      target.tier = Math.max(target.tier + 1, gain);
      target.cd = 0.08;
    }
    return { mode: 'up', def, tier: target.tier };
  }

  function getEffectiveDmgMult() {
    return 1 + powerBonusPct / 100;
  }

  function getEffectiveSoldiers(cnt) {
    return cnt <= 20 ? cnt : 20 + Math.pow(cnt - 20, 0.86);
  }

  function getApproxSquadDps() {
    const base = getBaseStats(save);
    const rate = base.fireRate * (1 + rateBonusPct / 100);
    const eff = getEffectiveSoldiers(Math.max(1, squadCount));
    return eff * base.damage * getEffectiveDmgMult() * 0.27 * rate;
  }

  // Color y grosor del láser continuo SIN LÍMITE superior al crecer su potencia
  function getLaserStyle(powerDps) {
    const ratio = Math.max(0.4, powerDps / 16);
    const width = 3.2 + Math.pow(ratio, 0.5) * 3.8; // Sin tope máximo
    const tier = Math.log2(1 + ratio);
    const hue = (195 + tier * 62) % 360;
    const light = Math.min(82, 54 + Math.min(20, tier * 2.1));
    return {
      width,
      outer: `hsla(${hue.toFixed(0)}, 95%, ${light.toFixed(0)}%, 0.28)`,
      mid: `hsla(${hue.toFixed(0)}, 96%, ${Math.min(88, light + 8).toFixed(0)}%, 0.88)`,
      core: tier >= 4.5 ? '#FEF9C3' : '#FFFFFF',
      spark: `hsl(${hue.toFixed(0)}, 95%, 70%)`
    };
  }

  /* -------------------- Generación de oleadas, puertas y bloqueos -------------------- */

  function makeGate(spec, cfg, y, pairId = 0) {
    const isBonusGate = Boolean(spec.isBonusGate);
    let x, w, h;
    if (isBonusGate) {
      const cols = spec.cols || 4;
      const gap = 8;
      const pad = 10;
      w = (ROAD_W - pad * 2 - gap * (cols - 1)) / cols;
      x = pad + (spec.col || 0) * (w + gap);
      h = 46;
    } else {
      const span = spec.span || 1; // 1 = un carril, 2 = puente completo
      const pad = 10;
      w = span === 2 ? ROAD_W - pad * 2 : LANE_W - pad * 1.6;
      x = span === 2 ? pad : spec.lane === 0 ? pad : LANE_W + pad * 0.6;
      h = 64;
    }

    const base = cfg.gateBase;
    let val = spec.value;
    let chargeMax = base;

    // Monopuesto negativo: entre 1/3 y 2/3 de la escuadra actual al entrar en pantalla
    if (!isBonusGate && spec.kind === 'sub' && spec.dynamicFrac > 0) {
      if (squadCount <= 3) {
        val = 1;
      } else {
        val = Math.max(1, Math.min(squadCount - 1, Math.round(squadCount * spec.dynamicFrac)));
      }
      // Ajustar chargeMax para que dispararle permita rebajarla o voltearla de forma justa
      const estDps = getApproxSquadDps();
      const targetPerPoint = (estDps * 2.75) / Math.max(2, val);
      chargeMax = Math.max(base * 0.22, Math.min(base * 1.15, targetPerPoint));
    } else if (spec.kind === 'mul') {
      chargeMax = base * 3.4;
    } else if (spec.kind === 'div') {
      chargeMax = base * 2.3;
    } else if (spec.kind === 'rate') {
      chargeMax = base * 1.45;
    } else if (spec.kind === 'power') {
      chargeMax = base * 1.5;
    } else if (spec.kind === 'weapon') {
      chargeMax = base * 2.6;
    } else if (spec.kind === 'sub') {
      chargeMax = base * 0.92;
    }

    return {
      x,
      y,
      w,
      h,
      span: spec.span || 1,
      lane: spec.lane || 0,
      pairId: isBonusGate ? 0 : pairId,
      isBonusGate,
      kind: spec.kind, // 'add' | 'sub' | 'mul' | 'div' | 'rate' | 'power' | 'weapon' | 'coin'
      weaponId: spec.weaponId || null,
      value: val,
      charge: 0,
      chargeMax,
      hitFlash: 0,
      recoil: 0,
      triggered: false,
      disabled: false,
      wasRed: spec.kind === 'sub' || spec.kind === 'div'
    };
  }

  function makeBarrier(spec, y) {
    return {
      x: spec.x,
      y,
      w: spec.w,
      h: spec.h || 34,
      hitFlash: 0
    };
  }

  function spawnWaveGroup(lane, count, bruteCount, hpScale, startY) {
    const isFull = lane === -1;
    const minX = isFull ? 32 : lane === 0 ? 28 : LANE_W + 24;
    const maxX = isFull ? ROAD_W - 32 : lane === 0 ? LANE_W - 24 : ROAD_W - 28;
    const total = count + bruteCount;

    for (let i = 0; i < total; i++) {
      if (enemies.length >= MAX_ENEMIES) break;
      const isBrute = i < bruteCount;
      const cols = isFull ? Math.min(6, Math.max(3, Math.ceil(total / 2))) : Math.min(4, Math.max(2, Math.ceil(total / 2)));
      const col = i % cols;
      const row = Math.floor(i / cols);
      const t = cols === 1 ? 0.5 : col / (cols - 1);
      const jitterX = (Math.random() - 0.5) * 20;
      const jitterY = (Math.random() - 0.5) * 16;
      const ex = Math.max(minX, Math.min(maxX, minX + (maxX - minX) * t + jitterX));
      const ey = startY - row * (isBrute ? 36 : 28) + jitterY;
      const maxHp = (isBrute ? 4.2 : 1) * hpScale;
      const lvlSpeedAdd = Math.min(54, Math.max(0, (levelCfg.num - 1) * 1.4));

      enemies.push({
        x: ex,
        y: ey,
        r: isBrute ? 17 : 11.5,
        isBrute,
        hp: maxHp,
        maxHp,
        speedExtra: (isBrute ? -6 : 14 + Math.random() * 14) + lvlSpeedAdd * (isBrute ? 0.65 : 1),
        damage: isBrute ? 2 : 1,
        coin: isBrute ? 3 : 1,
        hitFlash: 0,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  function buildLevelEvents(cfg, seed) {
    const list = [];
    const L = cfg.num;
    const rand = makePrng(seed);
    const randInt = (min, max) => min + Math.floor(rand() * (max - min + 1));
    const pickWeapon = () => WEAPON_KEYS[Math.floor(rand() * WEAPON_KEYS.length)];
    const pickWeighted = (pool) => {
      let total = 0;
      for (let i = 0; i < pool.length; i++) total += pool[i].w;
      let r = rand() * total;
      for (let i = 0; i < pool.length; i++) {
        r -= pool[i].w;
        if (r <= 0) return pool[i].id;
      }
      return pool[pool.length - 1].id;
    };

    // 1. Generar todas las distancias de encuentro (oleadas + puertas + bloqueos)
    const baseSpacing = Math.max(255, Math.round(360 - Math.min(L, 24) * 4.2));
    const endMargin = 430;
    const slots = [];
    let d = 180 + randInt(0, 26);
    while (d < cfg.length - endMargin) {
      slots.push(d);
      const jitter = Math.round((rand() - 0.5) * baseSpacing * 0.16);
      d += Math.max(225, baseSpacing + jitter);
    }

    // 2. Repartir el presupuesto SUBLINEAL de filas con puertas de forma equilibrada
    const midGateSlots = new Set();
    const midCount = Math.max(0, slots.length - 1);
    // Reservamos apertura (slot 0) y empuje final (fuera de slots) -> resto en medio
    const midBudget = Math.min(midCount, Math.max(2, cfg.gateRowBudget - 2));
    if (midCount > 0 && midBudget > 0) {
      for (let k = 0; k < midBudget; k++) {
        const ideal = 1 + Math.floor(((k + 0.5) / midBudget) * midCount);
        const off = midCount > midBudget * 1.4 ? randInt(-1, 1) : 0;
        let idx = Math.max(1, Math.min(slots.length - 1, ideal + off));
        while (midGateSlots.has(idx) && idx < slots.length - 1) idx++;
        while (midGateSlots.has(idx) && idx > 1) idx--;
        midGateSlots.add(idx);
      }
    }

    // Elegir 1-2 huecos de puerta para ofrecer armas de líder
    const midGateArr = [...midGateSlots].sort((a, b) => a - b);
    const weaponSlotSet = new Set();
    if (midGateArr.length >= 2) {
      const firstW = midGateArr[Math.min(midGateArr.length - 1, Math.max(0, Math.floor(midGateArr.length * (0.28 + rand() * 0.18))))];
      weaponSlotSet.add(firstW);
      if (L >= 4 && midGateArr.length >= 6) {
        const secondW = midGateArr[Math.min(midGateArr.length - 1, Math.floor(midGateArr.length * (0.7 + rand() * 0.16)))];
        if (secondW !== firstW) weaponSlotSet.add(secondW);
      }
    }

    let lastGateType = '';
    let lastWaveType = '';
    let lastGoodLane = rand() < 0.5 ? 0 : 1;
    let lastBarrierSide = -1;
    let mul3Count = 0;
    const maxMul3 = L >= 18 ? 3 : L >= 7 ? 2 : 0;
    let nextEliteAt = L >= 4 ? Math.round(2400 + rand() * 550) : Infinity;
    let nextBarrierAt = cfg.hasBarriers ? Math.round(820 + rand() * 340) : Infinity;

    for (let s = 0; s < slots.length; s++) {
      const at = slots[s];
      const progress = Math.min(1, at / cfg.length);
      const flip = rand() < 0.62 ? 1 - lastGoodLane : lastGoodLane;
      const other = 1 - flip;

      const addScale = Math.min(18, Math.floor(L * 0.58) + Math.floor(progress * Math.min(8, 2 + L * 0.3)));
      const subScale = Math.min(14, Math.floor(L * 0.5) + Math.floor(progress * 4));
      const gruntBase = Math.min(14, Math.max(3, 3 + Math.floor(Math.min(L, 18) * 0.44) + Math.floor(progress * 5)));
      const bruteChance = L >= 3 ? Math.min(0.88, 0.22 + (L - 3) * 0.055 + progress * 0.3) : 0;
      const bruteBase = L >= 3 && s >= 1 && rand() < bruteChance
        ? Math.min(4, 1 + Math.floor((L - 2) / 4) + (progress > 0.7 && rand() < 0.45 ? 1 : 0))
        : 0;
      const dynFrac = () => Number((0.334 + rand() * 0.332).toFixed(3)); // Entre 1/3 y 2/3 del equipo

      if (s === 0) {
        // Apertura justa: puerta positiva o cadencia vs negativa
        const openKind = L >= 2 && rand() < 0.25 ? 'rate' : (L >= 3 && rand() < 0.18 ? 'power' : 'add');
        list.push({
          at,
          gates: [
            openKind === 'add'
              ? { lane: flip, kind: 'add', value: randInt(2, 4) + Math.min(5, Math.floor(L / 3)) }
              : { lane: flip, kind: openKind, value: 15 },
            { lane: other, kind: 'sub', value: randInt(1, 2) + Math.min(4, Math.floor(L / 4)) }
          ]
        });
        lastGoodLane = flip;
        continue;
      }

      if (midGateSlots.has(s)) {
        // Fila CON puerta (presupuesto sublineal)
        if (weaponSlotSet.has(s)) {
          const wA = pickWeapon();
          let wB = pickWeapon();
          if (wB === wA) wB = WEAPON_KEYS[(WEAPON_KEYS.indexOf(wA) + 1) % WEAPON_KEYS.length];
          const pairWithWeapon = rand() < 0.58;
          const baseTier = L >= 20 && rand() < 0.35 ? 2 : 1;
          list.push({
            at,
            gates: [
              { lane: flip, kind: 'weapon', weaponId: wA, value: baseTier },
              pairWithWeapon
                ? { lane: other, kind: 'weapon', weaponId: wB, value: baseTier }
                : { lane: other, kind: rand() < 0.5 ? 'add' : 'power', value: rand() < 0.5 ? randInt(3, 5) + addScale : 15 }
            ],
            waves: L >= 3 && rand() < 0.55
              ? [{ lane: flip, grunts: Math.max(2, Math.floor(gruntBase * 0.48)), brutes: 0, hpMul: 0.9, yOffset: -102 }]
              : []
          });
          lastGateType = 'weapon';
          lastGoodLane = flip;
          continue;
        }

        const isEarly = progress < 0.26;
        const isClimax = progress >= 0.72;
        const gatePool = [
          { id: 'twin_gates', w: isEarly ? 2.8 : 2.3 },
          { id: 'dilemma', w: isEarly ? 2.6 : 2.2 },
          { id: 'boost_choice', w: isEarly ? 1.6 : 1.9 },
          { id: 'shielded_solo', w: isEarly ? 1.1 : 2.0 },
          { id: 'wide_gate', w: isEarly ? 0.9 : (isClimax ? 2.2 : 1.7) },
          { id: 'ambush_choice', w: isEarly ? 0.7 : (isClimax ? 2.6 : 1.8) }
        ].filter((c) => c.w > 0 && c.id !== lastGateType);

        const chosen = pickWeighted(gatePool);
        lastGateType = chosen;

        if (chosen === 'twin_gates') {
          // Par excluyente: cruzar uno desactiva el otro
          const useMul3 = isClimax && mul3Count < maxMul3 && rand() < 0.24;
          if (useMul3) mul3Count++;
          const leftSpec = useMul3
            ? { lane: flip, kind: 'mul', value: 3 }
            : rand() < 0.46
              ? { lane: flip, kind: 'mul', value: 2 }
              : rand() < 0.5
                ? { lane: flip, kind: 'rate', value: rand() < 0.5 ? 15 : 20 }
                : { lane: flip, kind: 'add', value: randInt(3, 6) + addScale };
          const rr = rand();
          const rightSpec = L >= 2 && rr < 0.36
            ? { lane: other, kind: 'div', value: 2 }
            : rr < 0.66
              ? { lane: other, kind: 'sub', value: randInt(2, 4) + Math.min(6, subScale) }
              : { lane: other, kind: rand() < 0.35 ? 'power' : 'add', value: rand() < 0.35 ? 15 : randInt(2, 5) + addScale };
          list.push({ at, gates: [leftSpec, rightSpec] });
          lastGoodLane = flip;
        } else if (chosen === 'dilemma') {
          // Monopuesto en un carril + horda en el otro (si es negativo -> 1/3 a 2/3 del equipo)
          const r = rand();
          const gate = r < 0.28
            ? { lane: flip, kind: 'rate', value: L >= 6 && rand() < 0.4 ? 20 : 15 }
            : r < 0.48
              ? { lane: flip, kind: 'power', value: L >= 8 && rand() < 0.4 ? 20 : 12 }
              : r < 0.72
                ? { lane: flip, kind: 'add', value: randInt(2, 4) + addScale }
                : { lane: flip, kind: 'sub', value: 2, dynamicFrac: dynFrac() };
          list.push({
            at,
            gates: [gate],
            waves: [{ lane: other, grunts: gruntBase, brutes: bruteBase, hpMul: 1 }]
          });
          lastGoodLane = flip;
        } else if (chosen === 'boost_choice') {
          // Puerta dorada (cadencia) o violeta (potencia) custodiada vs puerta azul segura
          const boostKind = rand() < 0.55 ? 'rate' : 'power';
          const boostVal = L >= 8 && rand() < 0.4 ? 25 : 18;
          list.push({
            at,
            gates: [
              { lane: flip, kind: boostKind, value: boostVal },
              { lane: other, kind: 'add', value: randInt(2, 4) + Math.floor(addScale * 0.7) }
            ],
            waves: [{ lane: flip, grunts: Math.max(3, Math.floor(gruntBase * 0.55)), brutes: 0, hpMul: 0.9, yOffset: -96 }]
          });
          lastGoodLane = flip;
        } else if (chosen === 'shielded_solo') {
          // Monopuesto negativo (1/3 a 2/3) delante de enemigos
          const isNeg = rand() < 0.74;
          list.push({
            at,
            gates: [
              isNeg
                ? { lane: flip, kind: 'sub', value: 2, dynamicFrac: dynFrac() }
                : { lane: flip, kind: 'add', value: randInt(2, 4) + addScale }
            ],
            waves: [
              { lane: flip, grunts: Math.max(3, Math.floor(gruntBase * 0.58)), brutes: 0, hpMul: 0.94, yOffset: -96 },
              { lane: other, grunts: Math.max(3, Math.floor(gruntBase * 0.68)), brutes: bruteBase > 0 ? 1 : 0, hpMul: 1 }
            ]
          });
          lastGoodLane = flip;
        } else if (chosen === 'wide_gate') {
          // Monopuesto ancho de doble carril negativo: 1/3 a 2/3 del equipo (¡dispárale!)
          list.push({
            at,
            gates: [{ lane: 0, span: 2, kind: 'sub', value: 3, dynamicFrac: dynFrac() }],
            waves: L >= 4 && rand() < 0.55
              ? [{ lane: other, grunts: Math.max(3, Math.floor(gruntBase * 0.5)), brutes: 0, hpMul: 0.9, yOffset: -124 }]
              : []
          });
        } else {
          // ambush_choice: gran premio protegido por brutos vs penalización
          const isMul3 = mul3Count < maxMul3 && rand() < (isClimax ? 0.35 : 0.2);
          if (isMul3) mul3Count++;
          const bigGate = isMul3
            ? { lane: flip, kind: 'mul', value: 3 }
            : rand() < 0.45
              ? { lane: flip, kind: 'mul', value: 2 }
              : { lane: flip, kind: 'add', value: randInt(4, 7) + addScale };
          list.push({
            at,
            gates: [
              bigGate,
              { lane: other, kind: L >= 3 && rand() < 0.55 ? 'div' : 'sub', value: L >= 3 && rand() < 0.55 ? 2 : randInt(2, 4) + Math.min(5, subScale) }
            ],
            waves: [{
              lane: flip,
              grunts: Math.max(2, Math.floor(gruntBase * 0.52)),
              brutes: bruteBase > 0 ? Math.min(2, bruteBase) : 0,
              hpMul: 1,
              yOffset: -105
            }]
          });
          lastGoodLane = flip;
        }
      } else {
        // Fila SIN puerta (oleadas puras, élites y bloqueos físicos en nv. > 40)
        const canPlaceBarrier = cfg.hasBarriers && at >= nextBarrierAt && progress < 0.9 && !midGateSlots.has(s + 1);
        const isElite = at >= nextEliteAt && progress < 0.88;

        if (canPlaceBarrier) {
          // Siempre deja un paso cómodo (>= 172 px en lateral o >= 142 px a cada lado en pilar central)
          let side = Math.floor(rand() * 3); // 0 izq | 1 der | 2 centro
          if (side === lastBarrierSide) side = (side + 1 + Math.floor(rand() * 2)) % 3;
          lastBarrierSide = side;
          let bar;
          let waveLane = -1;
          if (side === 0) {
            const w = randInt(175, 228); // hueco der: 192..245 px
            bar = { x: 0, w, h: 36 };
            waveLane = 1;
          } else if (side === 1) {
            const w = randInt(175, 228); // hueco izq: 192..245 px
            bar = { x: ROAD_W - w, w, h: 36 };
            waveLane = 0;
          } else {
            const w = randInt(106, 134); // huecos: 143..157 px por ambos lados
            bar = { x: Math.round((ROAD_W - w) / 2), w, h: 36 };
            waveLane = flip;
          }
          list.push({
            at,
            barriers: [bar],
            waves: rand() < 0.78
              ? [{ lane: waveLane, grunts: Math.max(3, Math.floor(gruntBase * 0.75)), brutes: bruteBase > 0 ? 1 : 0, hpMul: 1, yOffset: -92 }]
              : []
          });
          nextBarrierAt = at + Math.round(920 + rand() * 520);
          lastWaveType = 'barrier';
        } else if (isElite) {
          const eliteBrutes = Math.min(5, 2 + Math.floor(L / 6));
          const eliteGrunts = Math.min(12, Math.max(4, gruntBase));
          list.push({
            at,
            waves: [{ lane: -1, grunts: eliteGrunts, brutes: eliteBrutes, hpMul: 1.08 }]
          });
          nextEliteAt = at + Math.round(2550 + rand() * 750);
          lastWaveType = 'elite';
        } else {
          const wPool = [
            { id: 'wide', w: 2.0 },
            { id: 'staggered', w: 2.2 },
            { id: 'flank', w: 1.7 }
          ].filter((x) => x.id !== lastWaveType);
          const wt = pickWeighted(wPool);
          lastWaveType = wt;
          if (wt === 'wide') {
            list.push({
              at,
              waves: [{ lane: -1, grunts: Math.min(15, gruntBase + randInt(1, 3)), brutes: bruteBase, hpMul: progress > 0.7 ? 1.07 : 1.01 }]
            });
          } else if (wt === 'staggered') {
            list.push({
              at,
              waves: [
                { lane: flip, grunts: Math.max(3, Math.floor(gruntBase * 0.72)), brutes: bruteBase > 0 ? 1 : 0, hpMul: 0.96 },
                { lane: other, grunts: Math.max(3, Math.floor(gruntBase * 0.74)), brutes: bruteBase > 1 ? 1 : 0, hpMul: 1.02, yOffset: -125 }
              ]
            });
            lastGoodLane = other;
          } else {
            list.push({
              at,
              waves: [{ lane: flip, grunts: Math.min(14, gruntBase + 2), brutes: Math.min(3, bruteBase + (L >= 5 ? 1 : 0)), hpMul: 1.03 }]
            });
            lastGoodLane = other;
          }
        }
      }
    }

    // Puerta de impulso aleatoria justo antes del jefe
    const finalLane = rand() < 0.5 ? 0 : 1;
    const finalKind = rand() < 0.5 ? 'rate' : (rand() < 0.65 ? 'power' : 'mul');
    const finalVal = finalKind === 'mul' ? 2 : (L >= 8 && rand() < 0.4 ? 25 : 20);
    const finalAdd = randInt(3, 5) + Math.min(18, Math.floor(L * 0.7));
    list.push({
      at: cfg.length - 295,
      gates: [
        { lane: finalLane, kind: finalKind, value: finalVal },
        { lane: 1 - finalLane, kind: 'add', value: finalAdd }
      ]
    });

    list.sort((a, b) => a.at - b.at);
    return list;
  }

  // Pantalla BONUS: muchas puertas pequeñas seguidas que empiezan en 1 y NO suben con disparos
  function buildBonusEvents(seed) {
    const list = [];
    const rand = makePrng(seed);
    const bonusLen = 3000;
    const cols = 4;
    const kinds = ['add', 'rate', 'power', 'coin'];
    let d = 140;
    let row = 0;

    while (d < bonusLen - 340) {
      // Empiezan estrictamente en 1 y suben suavemente al final
      const val = row < 6 ? 1 : row < 12 ? (rand() < 0.65 ? 1 : 2) : (rand() < 0.5 ? 2 : 3);
      const gatesPerRow = row % 3 === 0 ? 3 : 2;
      const used = new Set();
      const rowGates = [];
      for (let i = 0; i < gatesPerRow; i++) {
        let col = Math.floor(rand() * cols);
        while (used.has(col)) col = (col + 1) % cols;
        used.add(col);
        const k = kinds[(row + i + Math.floor(rand() * kinds.length)) % kinds.length];
        rowGates.push({
          isBonusGate: true,
          cols,
          col,
          kind: k,
          value: val
        });
      }
      list.push({ at: d, gates: rowGates });
      d += 152 + Math.floor(rand() * 22);
      row++;
    }

    // Remate bonus: 2 mini-puertas de arma para líder
    const wA = WEAPON_KEYS[Math.floor(rand() * WEAPON_KEYS.length)];
    const wB = WEAPON_KEYS[(WEAPON_KEYS.indexOf(wA) + 1 + Math.floor(rand() * 3)) % WEAPON_KEYS.length];
    list.push({
      at: bonusLen - 220,
      gates: [
        { isBonusGate: true, cols: 2, col: 0, kind: 'weapon', weaponId: wA, value: 1 },
        { isBonusGate: true, cols: 2, col: 1, kind: 'weapon', weaponId: wB, value: 1 }
      ]
    });

    return { list, length: bonusLen };
  }

  function initClouds() {
    clouds = Array.from({ length: 10 }, (_, i) => ({
      side: i % 2 === 0 ? -1 : 1,
      offset: 40 + Math.random() * 240,
      y: Math.random() * 900,
      w: 42 + Math.random() * 58,
      h: 24 + Math.random() * 28,
      speed: 0.25 + Math.random() * 0.3
    }));
  }

  function setupLevel(idx, nextPhase) {
    selectedLevelIdx = Math.max(0, Math.min(MAX_LEVEL - 1, idx));
    levelCfg = getLevelConfig(selectedLevelIdx + 1);
    runSeed = generateRunSeed();
    isBonusMode = false;
    const base = getBaseStats(save);

    distance = 0;
    scrollOffset = 0;
    speedMult = 1;
    touchSpeed = 0;
    squadX = ROAD_W / 2;
    squadCount = base.startSquad;
    rateBonusPct = 0;
    powerBonusPct = 0;
    leaderWeapons = [];
    activeBeams = [];
    quotaFront = 0;
    quotaNear = 0;
    quotaStrong = 0;
    nextPairId = 1;

    // Aplicar bonificación acumulada de pantalla Bonus al iniciar un nivel real
    const pb = save.pendingBonus;
    if (nextPhase === 'PLAYING' && pb && (pb.squad > 0 || pb.rate > 0 || pb.power > 0 || pb.weapon)) {
      squadCount = Math.min(999, squadCount + pb.squad);
      rateBonusPct += pb.rate;
      powerBonusPct += pb.power;
      if (pb.weapon && WEAPON_DEFS[pb.weapon]) {
        equipLeaderWeapon(pb.weapon, 1);
      }
      save.pendingBonus = { squad: 0, rate: 0, power: 0, weapon: null };
      persistSave(save);
      spawnFloat(ROAD_W / 2, squadY - 72, '¡Bonus aplicado!', '#B45309', 18);
    }

    fireCooldown = 0.08;
    muzzleFlash = 0;
    squadHurtFlash = 0;

    bullets = [];
    gates = [];
    barriers = [];
    enemies = [];
    particles.length = 0;
    floats.length = 0;
    gateWaves.length = 0;
    events = buildLevelEvents(levelCfg, runSeed);
    levelCfg.eventCount = events.length;
    boss = null;
    bossEscortTimer = BOSS_HORDE_INTERVAL;
    bossBiteTimer = 0;
    shakeTime = 0;
    shakeMag = 0;

    runStats = {
      coinsEarned: 0,
      enemiesKilled: 0,
      gatesFlipped: 0,
      maxSquad: squadCount
    };

    setPhase(nextPhase);
    updateHUD(true);
  }

  function setupBonusStage() {
    isBonusMode = true;
    runSeed = generateRunSeed();
    const built = buildBonusEvents(runSeed);
    levelCfg = {
      num: selectedLevelIdx + 1,
      name: 'Carrera Bonus',
      bossName: '',
      speed: 192,
      length: built.length,
      estSec: Math.round(built.length / 192),
      gateRowBudget: built.list.length,
      enemySpeedMult: 1,
      hasBarriers: false,
      enemyHp: 1,
      gateBase: 9999,
      bossHp: 1,
      reward: 0,
      escort: 0
    };
    const base = getBaseStats(save);
    distance = 0;
    scrollOffset = 0;
    speedMult = 1;
    touchSpeed = 0;
    squadX = ROAD_W / 2;
    squadCount = base.startSquad;
    rateBonusPct = 0;
    powerBonusPct = 0;
    leaderWeapons = [];
    activeBeams = [];
    bonusEarned = { squad: 0, rate: 0, power: 0, coins: 0, gates: 0, weapon: null };
    bonusStreak = 0;
    fireCooldown = 0.14;
    muzzleFlash = 0;
    squadHurtFlash = 0;

    bullets = [];
    gates = [];
    barriers = [];
    enemies = [];
    particles.length = 0;
    floats.length = 0;
    gateWaves.length = 0;
    events = built.list;
    boss = null;
    shakeTime = 0;
    shakeMag = 0;

    save.bonusReady = false;
    persistSave(save);
    setPhase('BONUS');
    updateHUD(true);
  }

  /* -------------------- Lógica de puertas, puntería, láser y disparo -------------------- */

  function gateLabel(g) {
    if (g.kind === 'add') return `+${g.value}`;
    if (g.kind === 'sub') return `−${g.value}`;
    if (g.kind === 'mul') return `×${g.value}`;
    if (g.kind === 'div') return `÷${g.value}`;
    if (g.kind === 'rate') return g.isBonusGate ? `⚡+${g.value}%` : `⚡ +${g.value}%`;
    if (g.kind === 'power') return g.isBonusGate ? `✦+${g.value}%` : `✦ +${g.value}%`;
    if (g.kind === 'coin') return `+${g.value}🪙`;
    if (g.kind === 'weapon') {
      const def = WEAPON_DEFS[g.weaponId] || WEAPON_DEFS.shotgun;
      return g.isBonusGate ? `${def.glyph} ${def.name}` : `${def.glyph} ${def.name}`;
    }
    return `+${g.value}`;
  }

  const GATE_MAX = { add: 999, mul: 4, rate: 80, power: 90, weapon: 5 };
  const BOSS_HORDE_INTERVAL = 5;

  function isGateMaxed(g) {
    if (g.isBonusGate || g.kind === 'coin') return true;
    const cap = GATE_MAX[g.kind];
    return cap !== undefined && g.value >= cap;
  }

  function hasUnpassedGates() {
    for (let i = 0; i < events.length; i++) {
      if (events[i].gates && events[i].gates.length > 0) return true;
    }
    for (let i = 0; i < gates.length; i++) {
      const g = gates[i];
      if (!g.triggered && !g.disabled && g.y <= squadY + 14) return true;
    }
    return false;
  }

  function getBossHordeSpec(levelNum) {
    const L = Math.max(1, levelNum);
    const grunts = Math.min(24, Math.max(2, Math.round(2 + L * 0.9)));
    const brutes = L >= 3 ? Math.min(6, Math.floor((L + 1) / 4)) : 0;
    const hpMul = 0.68 + Math.min(0.45, (L - 1) * 0.012);
    return { grunts, brutes, hpMul };
  }

  function spawnBossHorde(isInitial = false) {
    if (!boss || boss.hp <= 0) return;
    const spec = getBossHordeSpec(levelCfg.num);
    const grunts = isInitial ? Math.max(2, Math.round(spec.grunts * 0.65)) : spec.grunts;
    const brutes = isInitial ? Math.floor(spec.brutes * 0.5) : spec.brutes;
    const startY = Math.max(-52, boss.y - 26);
    spawnWaveGroup(-1, grunts, brutes, levelCfg.enemyHp * spec.hpMul, startY);
    if (!isInitial) {
      spawnFloat(ROAD_W / 2, Math.max(46, boss.y - boss.r - 44), `¡Horda +${grunts + brutes}!`, '#DC2626', 15);
    }
  }

  function announceGateMaxed(g) {
    g.charge = g.chargeMax;
    spawnFloat(g.x + g.w / 2, g.y - 24, 'MÁX · PERMEABLE', '#F59E0B', 12);
    spawnParticles(g.x + g.w / 2, g.y + g.h / 2, '#FDE047', 10, 145, 4.5);
  }

  function hitGate(g, dmg, nowMs, isBeam = false) {
    // Las puertas Bonus, deshabilitadas o ya en su máximo son permeables y no absorben disparos
    if (g.triggered || g.disabled || isGateMaxed(g)) return;
    g.hitFlash = isBeam ? Math.max(g.hitFlash, 0.45) : 1;
    if (!isBeam) g.recoil = 5;
    g.charge += dmg;

    if (nowMs - lastHitSfx > 65) {
      lastHitSfx = nowMs;
      apiRef.audio.play('gateHit', Math.min(1, g.charge / g.chargeMax));
    }

    let safety = 0;
    while (g.charge >= g.chargeMax && safety < 12) {
      safety++;
      g.charge -= g.chargeMax;
      if (g.kind === 'add') {
        if (g.value < GATE_MAX.add) {
          g.value += 1;
          g.chargeMax *= 1.07;
          apiRef.audio.play('gateUp');
          spawnFloat(g.x + g.w / 2, g.y - 8, '+1', '#1D4ED8', 15);
          spawnParticles(g.x + g.w / 2, g.y + g.h / 2, '#60A5FA', 5, 105, 4.2);
          if (g.value >= GATE_MAX.add) { announceGateMaxed(g); break; }
        } else {
          g.charge = g.chargeMax;
          break;
        }
      } else if (g.kind === 'sub') {
        g.value -= 1;
        if (g.value <= 0) {
          // ¡La puerta roja se convierte en azul positiva!
          g.kind = 'add';
          g.value = 1;
          g.chargeMax = levelCfg.gateBase;
          runStats.gatesFlipped++;
          runStats.coinsEarned += 2;
          apiRef.audio.play('gateFlip');
          spawnFloat(g.x + g.w / 2, g.y - 12, '¡+1! +2🪙', '#2563EB', 16);
          spawnParticles(g.x + g.w / 2, g.y + g.h / 2, '#3B82F6', 14, 165, 5.5);
        } else {
          if (safety === 1) {
            apiRef.audio.play('gateUp');
            spawnFloat(g.x + g.w / 2, g.y - 8, '+1', '#DC2626', 13);
            spawnParticles(g.x + g.w / 2, g.y + g.h / 2, '#FCA5A5', 4, 90, 3.6);
          }
        }
      } else if (g.kind === 'mul') {
        if (g.value < GATE_MAX.mul) {
          g.value += 1;
          g.chargeMax *= 1.55;
          apiRef.audio.play('gateFlip');
          spawnFloat(g.x + g.w / 2, g.y - 10, `×${g.value}!`, '#1D4ED8', 17);
          spawnParticles(g.x + g.w / 2, g.y + g.h / 2, '#93C5FD', 12, 145, 5);
          if (g.value >= GATE_MAX.mul) { announceGateMaxed(g); break; }
        } else {
          g.charge = g.chargeMax;
          break;
        }
      } else if (g.kind === 'div') {
        if (g.value > 2) {
          g.value -= 1;
          apiRef.audio.play('gateUp');
          spawnFloat(g.x + g.w / 2, g.y - 10, `÷${g.value}`, '#DC2626', 15);
        } else {
          // ÷2 se rompe en −2 para poder seguir convirtiéndola a azul
          g.kind = 'sub';
          g.value = 2;
          g.chargeMax = levelCfg.gateBase * 0.95;
          apiRef.audio.play('gateFlip');
          spawnFloat(g.x + g.w / 2, g.y - 10, '¡−2!', '#EA580C', 16);
          spawnParticles(g.x + g.w / 2, g.y + g.h / 2, '#FDBA74', 12, 145, 5);
        }
      } else if (g.kind === 'rate') {
        if (g.value < GATE_MAX.rate) {
          g.value = Math.min(GATE_MAX.rate, g.value + 5);
          g.chargeMax *= 1.15;
          apiRef.audio.play('gateUp');
          spawnFloat(g.x + g.w / 2, g.y - 8, '+5%', '#B45309', 15);
          spawnParticles(g.x + g.w / 2, g.y + g.h / 2, '#FDE68A', 6, 115, 4.2);
          if (g.value >= GATE_MAX.rate) { announceGateMaxed(g); break; }
        } else {
          g.charge = g.chargeMax;
          break;
        }
      } else if (g.kind === 'power') {
        if (g.value < GATE_MAX.power) {
          g.value = Math.min(GATE_MAX.power, g.value + 5);
          g.chargeMax *= 1.16;
          apiRef.audio.play('gateUp');
          spawnFloat(g.x + g.w / 2, g.y - 8, '+5% pot.', '#7C3AED', 14);
          spawnParticles(g.x + g.w / 2, g.y + g.h / 2, '#DDD6FE', 6, 115, 4.2);
          if (g.value >= GATE_MAX.power) { announceGateMaxed(g); break; }
        } else {
          g.charge = g.chargeMax;
          break;
        }
      } else if (g.kind === 'weapon') {
        if (g.value < GATE_MAX.weapon) {
          g.value += 1;
          g.chargeMax *= 1.45;
          apiRef.audio.play('gateFlip');
          spawnFloat(g.x + g.w / 2, g.y - 10, `Arma Nv.${g.value}!`, '#059669', 15);
          spawnParticles(g.x + g.w / 2, g.y + g.h / 2, '#6EE7B7', 10, 140, 4.8);
          if (g.value >= GATE_MAX.weapon) { announceGateMaxed(g); break; }
        } else {
          g.charge = g.chargeMax;
          break;
        }
      } else {
        break;
      }
    }
  }

  function getGateBlastColor(g) {
    if (g.kind === 'add' || g.kind === 'mul') return '#2563EB';
    if (g.kind === 'rate') return '#D97706';
    if (g.kind === 'power') return '#7C3AED';
    if (g.kind === 'weapon') return (WEAPON_DEFS[g.weaponId] || WEAPON_DEFS.shotgun).color;
    return '#DC2626';
  }

  function clearEnemiesNearGate(g, nowMs) {
    if (enemies.length === 0) return 0;
    let killed = 0;
    const gx0 = g.x;
    const gx1 = g.x + g.w;
    const gy0 = g.y;
    const gy1 = g.y + g.h;

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      const clx = Math.max(gx0, Math.min(gx1, e.x));
      const cly = Math.max(gy0, Math.min(gy1, e.y));
      const dx = Math.max(0, Math.abs(e.x - clx) - e.r);
      const dy = Math.max(0, Math.abs(e.y - cly) - e.r);
      const nx = dx / GATE_BLAST_X;
      const ny = dy / GATE_BLAST_Y;
      if (nx * nx + ny * ny <= 1) {
        if (damageEnemyAt(i, e.hp + 1, nowMs)) killed++;
      }
    }

    if (killed > 0) {
      const col = getGateBlastColor(g);
      const cx = g.x + g.w / 2;
      const cy = g.y + g.h / 2;
      gateWaves.push({
        x: g.x,
        y: g.y,
        w: g.w,
        h: g.h,
        padX: GATE_BLAST_X,
        padY: GATE_BLAST_Y,
        color: col,
        life: 0,
        maxLife: REDUCED_MOTION ? 0.18 : 0.34
      });
      spawnParticles(cx, cy, col, Math.min(20, 8 + killed * 2), 205, 5.2);
      addShake(Math.min(6, 2.4 + killed * 0.35), 0.14);
      spawnFloat(cx, Math.max(48, squadY - 76), `💥 ${killed} elimin.`, col, 15);
    }
    return killed;
  }

  function applyGate(g, nowMs = performance.now()) {
    if (g.triggered || g.disabled) return;
    g.triggered = true;

    // Puestos de dos: al pasar por uno, deshabilitar inmediatamente el otro
    if (g.pairId > 0) {
      for (let i = 0; i < gates.length; i++) {
        const other = gates[i];
        if (other !== g && other.pairId === g.pairId && !other.triggered) {
          other.disabled = true;
        }
      }
    }

    const prev = squadCount;
    const cx = g.x + g.w / 2;

    if (isBonusMode) {
      bonusEarned.gates++;
      bonusStreak++;
      apiRef.audio.play('pickup', Math.min(12, bonusStreak));
      if (g.kind === 'add') {
        bonusEarned.squad += g.value;
        squadCount = Math.min(999, squadCount + g.value);
        spawnFloat(cx, squadY - 40, `+${g.value} sold.`, '#2563EB', 16);
        spawnParticles(cx, squadY - 12, '#60A5FA', 8, 125, 4);
      } else if (g.kind === 'rate') {
        bonusEarned.rate += g.value;
        spawnFloat(cx, squadY - 40, `⚡+${g.value}%`, '#B45309', 16);
        spawnParticles(cx, squadY - 12, '#FBBF24', 8, 125, 4);
      } else if (g.kind === 'power') {
        bonusEarned.power += g.value;
        spawnFloat(cx, squadY - 40, `✦+${g.value}%`, '#7C3AED', 16);
        spawnParticles(cx, squadY - 12, '#A78BFA', 8, 125, 4);
      } else if (g.kind === 'coin') {
        bonusEarned.coins += g.value;
        spawnFloat(cx, squadY - 40, `+${g.value}🪙`, '#CA8A04', 16);
        spawnParticles(cx, squadY - 12, '#FDE047', 8, 125, 4);
      } else if (g.kind === 'weapon') {
        const def = WEAPON_DEFS[g.weaponId] || WEAPON_DEFS.shotgun;
        bonusEarned.weapon = def.id;
        equipLeaderWeapon(def.id, 1);
        spawnFloat(cx, squadY - 46, `${def.glyph} ${def.name}!`, def.color, 18);
        spawnParticles(cx, squadY - 12, def.color, 14, 155, 5);
      }
      return;
    }

    if (g.kind === 'add') {
      squadCount = Math.min(999, squadCount + g.value);
      apiRef.audio.play('gateGood');
      spawnFloat(squadX, squadY - 46, `+${g.value}`, '#2563EB', 22);
      spawnParticles(cx, squadY - 12, '#3B82F6', 14, 160, 5.5);
    } else if (g.kind === 'mul') {
      squadCount = Math.min(999, squadCount * g.value);
      apiRef.audio.play('gateGood');
      addShake(3.5, 0.14);
      spawnFloat(squadX, squadY - 48, `×${g.value} (+${squadCount - prev})`, '#1D4ED8', 22);
      spawnParticles(cx, squadY - 12, '#60A5FA', 20, 190, 6);
    } else if (g.kind === 'rate') {
      rateBonusPct = Math.min(400, rateBonusPct + g.value);
      apiRef.audio.play('gateGood');
      spawnFloat(squadX, squadY - 48, `⚡ +${g.value}% cadencia`, '#B45309', 18);
      spawnParticles(cx, squadY - 12, '#FBBF24', 18, 175, 5.5);
    } else if (g.kind === 'power') {
      // Sin límite estricto: impulsa también el tamaño y color del láser continuo
      powerBonusPct += g.value;
      apiRef.audio.play('gateGood');
      spawnFloat(squadX, squadY - 48, `✦ +${g.value}% potencia`, '#7C3AED', 18);
      spawnParticles(cx, squadY - 12, '#A78BFA', 18, 175, 5.5);
    } else if (g.kind === 'weapon') {
      const res = equipLeaderWeapon(g.weaponId, g.value);
      apiRef.audio.play('upgrade');
      addShake(3, 0.12);
      const txt = res.mode === 'new'
        ? `★ Líder: ${res.def.name} Nv.${res.tier}`
        : `★ ${res.def.name} → Nv.${res.tier}`;
      spawnFloat(squadX, squadY - 52, txt, res.def.color, 17);
      spawnParticles(cx, squadY - 12, res.def.color, 20, 180, 5.5);
    } else if (g.kind === 'sub') {
      squadCount = Math.max(0, squadCount - g.value);
      syncLeadersOnLoss();
      squadHurtFlash = 1;
      apiRef.audio.play('gateBad');
      addShake(4.5, 0.16);
      spawnFloat(squadX, squadY - 46, `−${g.value}`, '#DC2626', 22);
      spawnParticles(squadX, squadY, '#EF4444', 14, 160, 5.5);
    } else if (g.kind === 'div') {
      const next = Math.floor(squadCount / g.value);
      const lost = squadCount - next;
      squadCount = next;
      syncLeadersOnLoss();
      squadHurtFlash = 1;
      apiRef.audio.play('gateBad');
      addShake(5.5, 0.2);
      spawnFloat(squadX, squadY - 48, `÷${g.value} (−${lost})`, '#DC2626', 21);
      spawnParticles(squadX, squadY, '#EF4444', 18, 180, 6);
    }

    if (squadCount > runStats.maxSquad) runStats.maxSquad = squadCount;
    if (squadCount <= 0) {
      finishRun(false);
      return;
    }

    // Onda expansiva al cruzar la puerta: elimina enemigos cercanos
    clearEnemiesNearGate(g, nowMs);
  }

  // Selección de modo por acumulador de cuotas (mantiene el % real exacto con 1-7 chorros)
  function chooseShotMode() {
    const t = save.tactics;
    quotaFront += t.pctFront;
    quotaNear += t.pctNear;
    quotaStrong += t.pctStrong;
    if (quotaFront >= quotaNear && quotaFront >= quotaStrong) {
      quotaFront -= 100;
      return 'front';
    }
    if (quotaNear >= quotaStrong) {
      quotaNear -= 100;
      return 'near';
    }
    quotaStrong -= 100;
    return 'strong';
  }

  function findNearestTarget(ox, oy) {
    let best = null;
    let bestD2 = Infinity;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.y < -24 || e.y > squadY + 18) continue;
      const dx = e.x - ox;
      const dy = e.y - oy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = e; }
    }
    if (boss && boss.hp > 0 && boss.y > -boss.r) {
      const dx = boss.x - ox;
      const dy = boss.y - oy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) best = boss;
    }
    return best;
  }

  function findStrongestTarget() {
    if (boss && boss.hp > 0 && boss.y > -boss.r) return boss;
    let best = null;
    let bestHp = -1;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.y < -24 || e.y > squadY + 18) continue;
      if (e.hp > bestHp) { bestHp = e.hp; best = e; }
    }
    return best;
  }

  function computeAimDir(mode, ox, oy, fanAngleRad) {
    let target = null;
    if (mode === 'near') target = findNearestTarget(ox, oy);
    else if (mode === 'strong') target = findStrongestTarget();
    if (target) {
      const dx = target.x - ox;
      const dy = target.y - oy;
      const len = Math.hypot(dx, dy) || 1;
      // Evitar disparar hacia atrás (solo hemisferio delantero/lateral)
      const baseAng = Math.atan2(dx / len, -dy / len);
      const clamped = Math.max(-1.05, Math.min(1.05, baseAng + fanAngleRad * 0.14));
      return { dx: Math.sin(clamped), dy: -Math.cos(clamped) };
    }
    // Sin enemigos visibles: dispara al frente dentro del abanico para cargar puertas
    return { dx: Math.sin(fanAngleRad), dy: -Math.cos(fanAngleRad) };
  }

  function damageEnemyAt(idx, dmg, nowMs) {
    const e = enemies[idx];
    if (!e) return false;
    e.hp -= dmg;
    e.hitFlash = 1;
    if (e.hp <= 0) {
      runStats.enemiesKilled++;
      runStats.coinsEarned += e.coin;
      spawnParticles(e.x, e.y, e.isBrute ? '#8B5CF6' : '#4D7C0F', e.isBrute ? 9 : 5, 130, e.isBrute ? 5.6 : 4.2);
      if (nowMs - lastPopSfx > 55) {
        lastPopSfx = nowMs;
        apiRef.audio.play('enemyPop');
      }
      enemies[idx] = enemies[enemies.length - 1];
      enemies.pop();
      return true;
    }
    return false;
  }

  function damageBoss(dmg, hitX, hitY, nowMs, isBeam = false) {
    if (!boss || boss.hp <= 0) return false;
    boss.hp -= dmg;
    boss.hitFlash = isBeam ? Math.max(boss.hitFlash, 0.35) : 1;
    if (!isBeam) {
      spawnParticles(hitX, Math.max(boss.y, hitY), '#FDE68A', 2, 95, 3.5);
      addShake(1.4, 0.05);
    }
    if (nowMs - lastHitSfx > 70) {
      lastHitSfx = nowMs;
      apiRef.audio.play('bossHit');
    }
    if (boss.hp <= 0) {
      boss.hp = 0;
      addShake(11, 0.35);
      spawnParticles(boss.x, boss.y, '#EF4444', 28, 250, 8);
      spawnParticles(boss.x, boss.y, '#FBBF24', 24, 210, 6.5);
      spawnFloat(boss.x, boss.y - 20, `+${levelCfg.reward} monedas`, '#B45309', 22);
      enemies.length = 0;
      finishRun(true);
      return true;
    }
    return false;
  }

  function fireVolley(nowMs, bulletShare = 1) {
    if (squadCount <= 0 || bullets.length >= MAX_BULLETS) return;
    const base = getBaseStats(save);
    const dmgMult = getEffectiveDmgMult();
    // Comprimir disparos en 1..7 columnas para mantener 60 FPS incluso con 300+ soldados
    const streams = squadCount <= 1 ? 1 : squadCount <= 3 ? 2 : squadCount <= 7 ? 3 : squadCount <= 14 ? 4 : squadCount <= 28 ? 5 : squadCount <= 55 ? 6 : 7;
    const effectiveSoldiers = getEffectiveSoldiers(squadCount);
    const perBulletDmg = (effectiveSoldiers * base.damage * dmgMult * 0.27 * bulletShare) / streams;
    const powered = perBulletDmg >= base.damage * 1.45;
    const spread = Math.min(getSquadRadius() * 1.35, (streams - 1) * 14);
    const halfFanRad = ((save.tactics.fanDeg || 0) * Math.PI) / 180;

    for (let i = 0; i < streams; i++) {
      if (bullets.length >= MAX_BULLETS) break;
      const t = streams === 1 ? 0.5 : i / (streams - 1);
      const bx = squadX - spread / 2 + spread * t;
      const by = squadY - 14 - (i % 2) * 5;
      const fanAng = streams === 1
        ? (Math.random() - 0.5) * halfFanRad * 0.35
        : (t - 0.5) * 2 * halfFanRad;
      const mode = isBonusMode ? 'front' : chooseShotMode();
      const dir = computeAimDir(mode, bx, by, fanAng);
      const col = isBonusMode
        ? '#F59E0B'
        : mode === 'near'
          ? '#059669'
          : mode === 'strong'
            ? '#7C3AED'
            : (rateBonusPct >= 30 ? '#F59E0B' : powered ? '#0284C7' : '#2563EB');

      bullets.push({
        x: bx,
        y: by,
        vx: dir.dx * BULLET_SPEED,
        vy: dir.dy * BULLET_SPEED,
        r: powered ? 4.6 : 3.6,
        dmg: perBulletDmg,
        pierce: 0,
        splash: 0,
        color: col
      });
    }

    muzzleFlash = 1;
    if (nowMs - lastShootSfx > 95) {
      lastShootSfx = nowMs;
      apiRef.audio.play('shoot');
    }
  }

  function fireLeaderWeapons(dt, nowMs) {
    if (leaderWeapons.length === 0 || isBonusMode) return;
    const base = getBaseStats(save);
    const dmgMult = getEffectiveDmgMult();
    const rateScale = 1 + rateBonusPct / 140;

    for (let i = 0; i < leaderWeapons.length; i++) {
      const lw = leaderWeapons[i];
      if (lw.type === 'laser') continue; // Los líderes láser se procesan en updateContinuousLasers
      const def = WEAPON_DEFS[lw.type];
      if (!def) continue;
      lw.cd -= dt * rateScale;
      if (lw.cd > 0) continue;
      lw.cd = def.cd;
      if (bullets.length >= MAX_BULLETS) continue;

      const form = FORMATION[i % FORMATION.length];
      const ox = squadX + form.x;
      const oy = squadY + form.y - 12;
      const tierScale = 1 + (lw.tier - 1) * 0.65;
      const powerBase = base.damage * dmgMult * tierScale * (1 + Math.log1p(squadCount) * 0.22);

      if (lw.type === 'shotgun') {
        const pellets = Math.min(6, 3 + lw.tier);
        const dirBase = computeAimDir('near', ox, oy, 0);
        const baseAng = Math.atan2(dirBase.dx, -dirBase.dy);
        for (let p = 0; p < pellets; p++) {
          if (bullets.length >= MAX_BULLETS) break;
          const ang = baseAng + ((p / (pellets - 1)) - 0.5) * 0.42;
          bullets.push({
            x: ox,
            y: oy,
            vx: Math.sin(ang) * (BULLET_SPEED * 0.92),
            vy: -Math.cos(ang) * (BULLET_SPEED * 0.92),
            r: 4.1,
            dmg: powerBase * 0.62,
            pierce: 0,
            splash: 0,
            color: def.color
          });
        }
      } else if (lw.type === 'sniper') {
        const dir = computeAimDir('strong', ox, oy, 0);
        bullets.push({
          x: ox,
          y: oy,
          vx: dir.dx * (BULLET_SPEED * 1.38),
          vy: dir.dy * (BULLET_SPEED * 1.38),
          r: 5.2,
          dmg: powerBase * 2.55,
          pierce: 2 + Math.min(3, lw.tier),
          splash: 0,
          color: '#0EA5E9'
        });
      } else if (lw.type === 'cannon') {
        const dir = computeAimDir('near', ox, oy, 0);
        bullets.push({
          x: ox,
          y: oy,
          vx: dir.dx * (BULLET_SPEED * 0.72),
          vy: dir.dy * (BULLET_SPEED * 0.72),
          r: 7.4,
          dmg: powerBase * 2.4,
          pierce: 0,
          splash: 54 + Math.min(28, lw.tier * 6),
          color: def.color
        });
      }
    }
  }

  // Intersección rayo vs rectángulo (bloqueos físicos y puertas)
  function rayRectHit(ox, oy, dx, dy, rx, ry, rw, rh, maxT) {
    let tmin = 0;
    let tmax = maxT;
    if (Math.abs(dx) < 1e-6) {
      if (ox < rx || ox > rx + rw) return -1;
    } else {
      const inv = 1 / dx;
      let t1 = (rx - ox) * inv;
      let t2 = (rx + rw - ox) * inv;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return -1;
    }
    if (Math.abs(dy) < 1e-6) {
      if (oy < ry || oy > ry + rh) return -1;
    } else {
      const inv = 1 / dy;
      let t1 = (ry - oy) * inv;
      let t2 = (ry + rh - oy) * inv;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return -1;
    }
    return tmin >= 0 && tmin <= maxT ? tmin : -1;
  }

  // Intersección rayo vs círculo (enemigos y jefe)
  function rayCircleHit(ox, oy, dx, dy, cx, cy, cr, maxT) {
    const fx = ox - cx;
    const fy = oy - cy;
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - cr * cr;
    const disc = b * b - 4 * c;
    if (disc < 0) return -1;
    const t = (-b - Math.sqrt(disc)) * 0.5;
    return t >= 0 && t <= maxT ? t : -1;
  }

  function updateContinuousLasers(dt, nowMs, overdriveCount, overdriveEachDps) {
    activeBeams.length = 0;
    if (isBonusMode || squadCount <= 0) return;
    const base = getBaseStats(save);
    const dmgMult = getEffectiveDmgMult();
    const halfFanRad = ((save.tactics.fanDeg || 0) * Math.PI) / 180;
    const beamSpecs = [];

    // 1. Solo unos pocos soldados selectos emiten láser continuo al superar 60 disparos/seg
    for (let i = 0; i < overdriveCount; i++) {
      const t = overdriveCount === 1 ? 0.5 : i / (overdriveCount - 1);
      const formIdx = Math.min(FORMATION.length - 1, i);
      const ox = squadX + (overdriveCount === 1 ? 0 : (t - 0.5) * Math.min(48, getSquadRadius() * 0.95));
      const oy = squadY + FORMATION[formIdx].y - 12;
      const mode = i === 0
        ? (save.tactics.pctStrong >= save.tactics.pctFront && save.tactics.pctStrong >= save.tactics.pctNear ? 'strong' : save.tactics.pctNear > save.tactics.pctFront ? 'near' : 'front')
        : (i % 3 === 1 ? (save.tactics.pctNear > 0 ? 'near' : 'front') : (save.tactics.pctStrong > 0 ? 'strong' : 'front'));
      const fanAng = overdriveCount === 1 ? 0 : (t - 0.5) * 1.4 * halfFanRad;
      beamSpecs.push({ ox, oy, mode, fanAng, dps: overdriveEachDps });
    }

    // 2. Líderes equipados con arma Láser
    for (let i = 0; i < leaderWeapons.length; i++) {
      const lw = leaderWeapons[i];
      if (lw.type !== 'laser') continue;
      const form = FORMATION[i % FORMATION.length];
      const tierScale = 1 + (lw.tier - 1) * 0.85;
      const dps = base.damage * dmgMult * tierScale * (5.2 + Math.log1p(squadCount) * 2.2) * (1 + rateBonusPct / 110);
      const mode = save.tactics.pctStrong >= 25 ? 'strong' : (save.tactics.pctNear >= 35 ? 'near' : 'front');
      beamSpecs.push({ ox: squadX + form.x, oy: squadY + form.y - 12, mode, fanAng: 0, dps });
    }

    const maxDist = logicalH + 140;
    for (let i = 0; i < beamSpecs.length; i++) {
      const sp = beamSpecs[i];
      const dir = computeAimDir(sp.mode, sp.ox, sp.oy, sp.fanAng);
      const style = getLaserStyle(sp.dps);
      let bestT = maxDist;
      let hitKind = 'none';
      let hitRef = null;
      let hitIdx = -1;

      // Bloqueos físicos detienen el láser
      for (let j = 0; j < barriers.length; j++) {
        const bar = barriers[j];
        const t = rayRectHit(sp.ox, sp.oy, dir.dx, dir.dy, bar.x, bar.y, bar.w, bar.h, bestT);
        if (t >= 0 && t < bestT) { bestT = t; hitKind = 'barrier'; hitRef = bar; }
      }

      // Puertas activas (las que llegaron a su máximo son permeables y dejan pasar el láser)
      for (let j = 0; j < gates.length; j++) {
        const g = gates[j];
        if (g.triggered || g.disabled || isGateMaxed(g)) continue;
        const t = rayRectHit(sp.ox, sp.oy, dir.dx, dir.dy, g.x, g.y, g.w, g.h, bestT);
        if (t >= 0 && t < bestT) { bestT = t; hitKind = 'gate'; hitRef = g; }
      }

      // Enemigos
      const extraR = Math.min(18, style.width * 0.25);
      for (let j = 0; j < enemies.length; j++) {
        const e = enemies[j];
        const t = rayCircleHit(sp.ox, sp.oy, dir.dx, dir.dy, e.x, e.y, e.r + extraR, bestT);
        if (t >= 0 && t < bestT) { bestT = t; hitKind = 'enemy'; hitIdx = j; hitRef = e; }
      }

      // Jefe
      if (boss && boss.hp > 0) {
        const t = rayCircleHit(sp.ox, sp.oy, dir.dx, dir.dy, boss.x, boss.y, boss.r + extraR * 0.6, bestT);
        if (t >= 0 && t < bestT) { bestT = t; hitKind = 'boss'; hitRef = boss; }
      }

      const ex = sp.ox + dir.dx * bestT;
      const ey = sp.oy + dir.dy * bestT;
      activeBeams.push({ x1: sp.ox, y1: sp.oy, x2: ex, y2: ey, style, hit: hitKind !== 'none' });

      const tickDmg = sp.dps * dt;
      if (hitKind === 'barrier' && hitRef) {
        hitRef.hitFlash = Math.max(hitRef.hitFlash, 0.35);
        if (Math.random() < 0.35) spawnParticles(ex, ey, '#CBD5E1', 1, 80, 2.8);
      } else if (hitKind === 'gate' && hitRef) {
        hitGate(hitRef, tickDmg, nowMs, true);
        if (Math.random() < 0.28) spawnParticles(ex, ey, style.spark, 1, 70, 2.8);
      } else if (hitKind === 'enemy' && hitIdx >= 0) {
        damageEnemyAt(hitIdx, tickDmg, nowMs);
        if (Math.random() < 0.25) spawnParticles(ex, ey, style.spark, 1, 75, 2.8);
      } else if (hitKind === 'boss') {
        if (Math.random() < 0.35) spawnParticles(ex, ey, style.spark, 1, 95, 3.2);
        if (damageBoss(tickDmg, ex, ey, nowMs, true)) return true;
      }
    }
    return false;
  }

  // Deslizar suavemente la escuadra hacia el hueco libre al tocar un bloqueo físico (Nv. > 40)
  function resolveBarrierCollision() {
    const coreR = Math.min(26, Math.max(14, getSquadRadius() * 0.42));
    const margin = Math.min(54, Math.max(22, coreR + 6));
    for (let i = 0; i < barriers.length; i++) {
      const bar = barriers[i];
      if (bar.y + bar.h < squadY - coreR || bar.y > squadY + coreR) continue;
      const leftBound = bar.x - coreR;
      const rightBound = bar.x + bar.w + coreR;
      if (squadX > leftBound && squadX < rightBound) {
        const canGoLeft = leftBound >= margin - 4;
        const canGoRight = rightBound <= ROAD_W - margin + 4;
        if (canGoLeft && canGoRight) {
          const dL = Math.abs(squadX - leftBound);
          const dR = Math.abs(rightBound - squadX);
          squadX = dL <= dR ? leftBound : rightBound;
        } else if (canGoRight) {
          squadX = rightBound;
        } else if (canGoLeft) {
          squadX = leftBound;
        }
      }
    }
    squadX = Math.max(margin, Math.min(ROAD_W - margin, squadX));
  }

  function finishBonusStage() {
    if (phase !== 'BONUS') return;
    save.coins += bonusEarned.coins;
    const pb = save.pendingBonus || { squad: 0, rate: 0, power: 0, weapon: null };
    save.pendingBonus = {
      squad: Math.min(45, (pb.squad || 0) + bonusEarned.squad),
      rate: Math.min(70, (pb.rate || 0) + bonusEarned.rate),
      power: Math.min(70, (pb.power || 0) + bonusEarned.power),
      weapon: bonusEarned.weapon || pb.weapon || null
    };
    save.bonusReady = false;
    persistSave(save);
    apiRef.audio.play('victory');
    setPhase('BONUS_END');
    updateHUD(true);
  }

  function finishRun(won) {
    if (phase === 'VICTORY' || phase === 'DEFEAT') return;
    activeBeams.length = 0;
    if (won) {
      runStats.coinsEarned += levelCfg.reward;
      save.coins += runStats.coinsEarned;
      if (levelCfg.num > save.bestLevelCleared) save.bestLevelCleared = levelCfg.num;
      if (levelCfg.num < MAX_LEVEL && levelCfg.num + 1 > save.unlockedLevel) {
        save.unlockedLevel = levelCfg.num + 1;
      }
      // Desbloquear pantalla Bonus cada BONUS_EVERY niveles superados (3, 6, 9, ...)
      if (levelCfg.num % BONUS_EVERY === 0) {
        save.bonusReady = true;
      }
      persistSave(save);
      apiRef.audio.play('victory');
      setPhase('VICTORY');
    } else {
      // En derrota conservas las monedas recogidas para poder mejorar
      save.coins += runStats.coinsEarned;
      persistSave(save);
      apiRef.audio.play('death');
      addShake(9, 0.3);
      setPhase('DEFEAT');
    }
    updateHUD(true);
  }

  /* -------------------- Update (60 FPS) -------------------- */

  function update(dt, nowMs) {
    if (phase === 'PAUSED') return;

    laserPulseTime += dt * 16;

    // Control suave de aceleración / freno (0.65× – 1.55×, vuelve a 1.0× al soltar)
    const inScrollPhase = phase === 'PLAYING' || phase === 'BONUS';
    const speedDir = (keys.up || touchSpeed > 0) ? 1 : (keys.down || touchSpeed < 0) ? -1 : 0;
    const targetMult = !inScrollPhase ? 1 : speedDir > 0 ? SPEED_MAX : speedDir < 0 ? SPEED_MIN : 1;
    speedMult += (targetMult - speedMult) * Math.min(1, dt * 8);
    if (Math.abs(speedMult - 1) < 0.008 && speedDir === 0) speedMult = 1;

    const roadSpeed = inScrollPhase
      ? levelCfg.speed * speedMult
      : phase === 'BOSS'
        ? levelCfg.speed * 0.22
        : levelCfg.speed * 0.45;
    scrollOffset = (scrollOffset + roadSpeed * dt) % 64;
    marchPhase += dt * (inScrollPhase ? 11 * (0.75 + 0.25 * speedMult) : 6);

    // Nubes decorativas laterales
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      c.y += roadSpeed * c.speed * dt;
      if (c.y > logicalH + 60) c.y = -60;
    }

    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - dt);
      if (shakeTime === 0) shakeMag = 0;
    }
    if (muzzleFlash > 0) muzzleFlash = Math.max(0, muzzleFlash - dt * 14);
    if (squadHurtFlash > 0) squadHurtFlash = Math.max(0, squadHurtFlash - dt * 4.5);

    // Actualizar partículas y textos flotantes siempre
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        particles[i] = particles[particles.length - 1];
        particles.pop();
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-5 * dt);
      p.vy *= Math.exp(-5 * dt);
    }
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      f.life += dt;
      f.y -= 44 * dt;
      if (f.life >= f.maxLife) floats.splice(i, 1);
    }
    for (let i = gateWaves.length - 1; i >= 0; i--) {
      const w = gateWaves[i];
      w.life += dt;
      if (w.life >= w.maxLife) gateWaves.splice(i, 1);
    }

    if (phase !== 'PLAYING' && phase !== 'BOSS' && phase !== 'BONUS') {
      activeBeams.length = 0;
      return;
    }

    // Movimiento lateral con teclado + colisión suave con bloqueos físicos
    const margin = Math.min(54, Math.max(24, getSquadRadius() * 0.7));
    if (keys.left) squadX -= SQUAD_KEY_SPEED * dt;
    if (keys.right) squadX += SQUAD_KEY_SPEED * dt;
    squadX = Math.max(margin, Math.min(ROAD_W - margin, squadX));
    if (barriers.length > 0) resolveBarrierCollision();

    // Disparo automático + transición a láseres continuos al superar 60 disp./s
    const base = getBaseStats(save);
    const rateMult = 1 + rateBonusPct / 100;
    const effectiveRate = base.fireRate * rateMult;
    const totalShotsPerSec = effectiveRate * squadCount;
    let bulletShare = 1;
    let overdriveCount = 0;
    let overdriveEachDps = 0;

    if (!isBonusMode && totalShotsPerSec >= LASER_SPS_THRESHOLD) {
      // Solo unos pocos soldados selectos disparan láser continuo (1..4)
      overdriveCount = Math.min(4, 1 + Math.floor(Math.log2(totalShotsPerSec / LASER_SPS_THRESHOLD)));
      const totalDps = getEffectiveSoldiers(squadCount) * base.damage * getEffectiveDmgMult() * 0.27 * effectiveRate;
      const rawLaserFrac = Math.max(0.28, 1 - LASER_SPS_THRESHOLD / totalShotsPerSec);
      const laserFrac = Math.min(0.76, rawLaserFrac);
      bulletShare = 1 - laserFrac;
      overdriveEachDps = (totalDps * laserFrac) / overdriveCount;
    }

    fireCooldown -= dt;
    if (fireCooldown <= 0) {
      fireVolley(nowMs, bulletShare);
      fireCooldown = isBonusMode
        ? 0.22
        : Math.max(0.068, 1 / effectiveRate);
    }

    // Armas especiales de líderes (escopeta, rifle perforante, cañón explosivo)
    fireLeaderWeapons(dt, nowMs);

    // Láseres continuos (por superar 60 disp./s o por líder equipado con Láser)
    if (overdriveCount > 0 || leaderWeapons.some((lw) => lw.type === 'laser')) {
      const bossDead = updateContinuousLasers(dt, nowMs, overdriveCount, overdriveEachDps);
      if (bossDead) return;
    } else {
      activeBeams.length = 0;
    }

    // Avance del nivel y aparición de eventos
    if (inScrollPhase) {
      distance += roadSpeed * dt;
      while (events.length > 0 && distance >= events[0].at) {
        const ev = events.shift();
        if (ev.gates && ev.gates.length > 0) {
          // Si hay 2+ puertas normales en la misma fila, asignar pairId excluyente
          const pid = (!isBonusMode && ev.gates.length >= 2) ? nextPairId++ : 0;
          for (let i = 0; i < ev.gates.length; i++) {
            gates.push(makeGate(ev.gates[i], levelCfg, -85, pid));
          }
        }
        if (ev.barriers) {
          for (let i = 0; i < ev.barriers.length; i++) {
            barriers.push(makeBarrier(ev.barriers[i], -60));
          }
        }
        if (ev.waves) {
          for (let i = 0; i < ev.waves.length; i++) {
            const w = ev.waves[i];
            spawnWaveGroup(w.lane, w.grunts, w.brutes || 0, levelCfg.enemyHp * (w.hpMul || 1), -60 + (w.yOffset || 0));
          }
        }
      }

      if (distance >= levelCfg.length) {
        distance = levelCfg.length;
        if (!hasUnpassedGates()) {
          if (isBonusMode) {
            finishBonusStage();
            return;
          }
          phase = 'BOSS';
          speedMult = 1;
          touchSpeed = 0;
          barriers.length = 0;
          bossEscortTimer = BOSS_HORDE_INTERVAL;
          boss = {
            x: ROAD_W / 2,
            y: -70,
            r: 50,
            hp: levelCfg.bossHp,
            maxHp: levelCfg.bossHp,
            name: levelCfg.bossName,
            speed: Math.min(72, 38 + levelCfg.num * 1.4),
            hitFlash: 0,
            stomp: 0
          };
          spawnBossHorde(true);
          updateHUD(true);
        }
      }
    }

    // Mover bloqueos físicos (Nv. > 40) y deslizar la escuadra si coincide
    for (let i = barriers.length - 1; i >= 0; i--) {
      const bar = barriers[i];
      bar.y += roadSpeed * dt;
      if (bar.hitFlash > 0) bar.hitFlash = Math.max(0, bar.hitFlash - dt * 8);
      if (bar.y > logicalH + 70) barriers.splice(i, 1);
    }
    if (barriers.length > 0) resolveBarrierCollision();

    // Mover puertas y detectar cruce
    const crossedCandidates = [];
    for (let i = gates.length - 1; i >= 0; i--) {
      const g = gates[i];
      g.y += roadSpeed * dt;
      if (g.hitFlash > 0) g.hitFlash = Math.max(0, g.hitFlash - dt * 8);
      if (g.recoil > 0) g.recoil = Math.max(0, g.recoil - dt * 28);

      if (!g.triggered && !g.disabled && g.y + g.h >= squadY - 12 && g.y <= squadY + 12) {
        const hitPad = g.isBonusGate ? 18 : 10;
        if (squadX >= g.x - hitPad && squadX <= g.x + g.w + hitPad) {
          crossedCandidates.push(g);
        }
      }

      if (g.y > logicalH + 90 || (g.triggered && g.y > squadY + 40) || (g.disabled && g.y > squadY + 95)) {
        gates.splice(i, 1);
      }
    }

    if (crossedCandidates.length > 0 && phase !== 'DEFEAT') {
      if (isBonusMode) {
        // En Bonus puedes recoger cualquier mini-puerta que toques
        for (let i = 0; i < crossedCandidates.length; i++) {
          applyGate(crossedCandidates[i], nowMs);
        }
      } else {
        // En nivel normal, elegir la más cercana al centro (y applyGate deshabilita su pareja por pairId)
        let chosen = crossedCandidates[0];
        if (crossedCandidates.length > 1) {
          let bestD = Infinity;
          for (let i = 0; i < crossedCandidates.length; i++) {
            const d = Math.abs(squadX - (crossedCandidates[i].x + crossedCandidates[i].w / 2));
            if (d < bestD) { bestD = d; chosen = crossedCandidates[i]; }
          }
        }
        applyGate(chosen, nowMs);
        if (phase === 'DEFEAT') return;
      }
    }

    // Mover balas y comprobar impactos (bloqueos -> puertas -> enemigos -> jefe)
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -36 || b.y > logicalH + 36 || b.x < -30 || b.x > ROAD_W + 30) {
        bullets[i] = bullets[bullets.length - 1];
        bullets.pop();
        continue;
      }

      let consumed = false;

      // 1. Bloqueos físicos detienen las balas
      for (let j = 0; j < barriers.length; j++) {
        const bar = barriers[j];
        if (b.x + b.r >= bar.x && b.x - b.r <= bar.x + bar.w && b.y - b.r <= bar.y + bar.h && b.y + b.r >= bar.y) {
          bar.hitFlash = 0.7;
          spawnParticles(b.x, bar.y + bar.h, '#CBD5E1', 2, 75, 2.8);
          consumed = true;
          break;
        }
      }

      // 2. Impacto contra puertas (las de Bonus o ya en su máximo son permeables)
      if (!consumed && !isBonusMode) {
        for (let j = 0; j < gates.length; j++) {
          const g = gates[j];
          if (g.triggered || g.disabled || isGateMaxed(g)) continue;
          if (b.x >= g.x && b.x <= g.x + g.w && b.y <= g.y + g.h && b.y >= g.y) {
            hitGate(g, b.dmg, nowMs, false);
            spawnParticles(b.x, g.y + g.h, '#FFFFFF', 2, 70, 3);
            consumed = true;
            break;
          }
        }
      }

      // 3. Impacto contra enemigos (con soporte de perforación y explosión de cañón)
      if (!consumed) {
        for (let j = enemies.length - 1; j >= 0; j--) {
          const e = enemies[j];
          const dx = b.x - e.x;
          const dy = b.y - e.y;
          const rr = e.r + b.r;
          if (dx * dx + dy * dy <= rr * rr) {
            const hitX = e.x;
            const hitY = e.y;
            damageEnemyAt(j, b.dmg, nowMs);
            if (b.splash > 0) {
              spawnParticles(hitX, hitY, '#FB923C', 9, 155, 5.2);
              const sr2 = b.splash * b.splash;
              for (let k = enemies.length - 1; k >= 0; k--) {
                const oe = enemies[k];
                const sx = oe.x - hitX;
                const sy = oe.y - hitY;
                if (sx * sx + sy * sy <= sr2) {
                  damageEnemyAt(k, b.dmg * 0.55, nowMs);
                }
              }
            }
            if (b.pierce > 0) {
              b.pierce--;
              b.dmg *= 0.8;
            } else {
              consumed = true;
              break;
            }
          }
        }
      }

      // 4. Impacto contra el jefe
      if (!consumed && boss && boss.hp > 0) {
        const dx = b.x - boss.x;
        const dy = b.y - boss.y;
        const rr = boss.r + b.r;
        if (dx * dx + dy * dy <= rr * rr) {
          if (b.splash > 0) spawnParticles(b.x, b.y, '#FB923C', 7, 130, 4.8);
          consumed = true;
          if (damageBoss(b.dmg, b.x, b.y, nowMs, false)) return;
        }
      }

      if (consumed) {
        bullets[i] = bullets[bullets.length - 1];
        bullets.pop();
      }
    }

    // Mover enemigos: más rápidos cada nivel y NO se frenan al desacelerar el puente
    const sqR = Math.max(18, getSquadRadius() * 0.78);
    const boostAdd = speedMult > 1 ? (speedMult - 1) * levelCfg.speed * 0.55 : 0;
    const enemyBaseVel = levelCfg.speed * 0.84 * levelCfg.enemySpeedMult + boostAdd;
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      e.y += (enemyBaseVel + e.speedExtra) * dt;
      e.phase += dt * (8.5 + levelCfg.enemySpeedMult * 2.2);
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 9);

      // Rodear suavemente bloqueos físicos
      for (let j = 0; j < barriers.length; j++) {
        const bar = barriers[j];
        if (e.y + e.r >= bar.y && e.y - e.r <= bar.y + bar.h && e.x + e.r > bar.x && e.x - e.r < bar.x + bar.w) {
          const mid = bar.x + bar.w / 2;
          if (bar.x <= 2) e.x = bar.x + bar.w + e.r + 1;
          else if (bar.x + bar.w >= ROAD_W - 2) e.x = bar.x - e.r - 1;
          else e.x += (e.x < mid ? -1 : 1) * 140 * dt;
        }
      }

      // Ligera persecución cuando se acercan a la escuadra
      if (e.y > squadY - 190 && e.y < squadY + 12) {
        const pull = squadX - e.x;
        e.x += Math.max(-62, Math.min(62, pull * 0.95)) * dt;
      }
      e.x = Math.max(e.r + 4, Math.min(ROAD_W - e.r - 4, e.x));

      const dx = e.x - squadX;
      const dy = e.y - squadY;
      const rr = sqR + e.r;
      if (dx * dx + dy * dy <= rr * rr) {
        squadCount = Math.max(0, squadCount - e.damage);
        syncLeadersOnLoss();
        squadHurtFlash = 1;
        addShake(3.2, 0.11);
        spawnParticles(e.x, e.y, '#EF4444', 6, 130, 4.5);
        spawnFloat(e.x, e.y - 12, `−${e.damage}`, '#DC2626', 14);
        apiRef.audio.play('gateBad');
        enemies[i] = enemies[enemies.length - 1];
        enemies.pop();
        if (squadCount <= 0) {
          finishRun(false);
          return;
        }
        continue;
      }

      if (e.y > logicalH + 50) {
        enemies[i] = enemies[enemies.length - 1];
        enemies.pop();
      }
    }

    // Jefe final
    if (phase === 'BOSS' && boss && boss.hp > 0) {
      boss.stomp += dt * 4.5;
      if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt * 10);

      const stopY = squadY - boss.r - 12;
      if (boss.y < stopY) {
        boss.y += boss.speed * dt;
      }
      boss.x += (squadX - boss.x) * Math.min(1, dt * 1.15);
      boss.x = Math.max(boss.r + 12, Math.min(ROAD_W - boss.r - 12, boss.x));

      // Hordas de enemigos junto al jefe cada 5 segundos, proporcionales al nivel
      bossEscortTimer -= dt;
      if (bossEscortTimer <= 0) {
        bossEscortTimer += BOSS_HORDE_INTERVAL;
        spawnBossHorde(false);
      }

      // Cuerpo a cuerpo si el jefe alcanza la escuadra
      const dx = boss.x - squadX;
      const dy = boss.y - squadY;
      if (dx * dx + dy * dy <= Math.pow(boss.r + sqR * 0.65, 2)) {
        bossBiteTimer -= dt;
        if (bossBiteTimer <= 0) {
          bossBiteTimer = 0.14;
          const loss = Math.max(1, Math.min(squadCount, Math.min(25, Math.ceil(levelCfg.num / 3))));
          squadCount -= loss;
          syncLeadersOnLoss();
          boss.hp -= loss * base.damage * getEffectiveDmgMult() * 2.1;
          boss.hitFlash = 1;
          squadHurtFlash = 1;
          addShake(5.5, 0.14);
          spawnParticles(squadX, squadY - 12, '#EF4444', 6, 150, 5);
          apiRef.audio.play('bossHit');

          if (boss.hp <= 0) {
            boss.hp = 0;
            addShake(11, 0.35);
            spawnParticles(boss.x, boss.y, '#EF4444', 28, 250, 8);
            spawnParticles(boss.x, boss.y, '#FBBF24', 24, 210, 6.5);
            finishRun(true);
            return;
          }
          if (squadCount <= 0) {
            finishRun(false);
            return;
          }
        }
      }
    }

    hudTimer += dt;
    if (hudTimer >= 0.12) {
      hudTimer = 0;
      updateHUD(false);
    }
  }

  /* -------------------- Renderizado en un único <canvas> -------------------- */

  function render() {
    // 1. Fondo lateral (cielo/cañón limpio; cálido dorado en pantalla Bonus)
    ctx.fillStyle = isBonusMode ? '#FDE68A' : '#D5DFEB';
    ctx.fillRect(0, 0, viewW, viewH);

    let sx = 0;
    let sy = 0;
    if (shakeTime > 0) {
      const damp = Math.min(1, shakeTime * 5);
      sx = (Math.random() - 0.5) * 2 * shakeMag * damp;
      sy = (Math.random() - 0.5) * 2 * shakeMag * damp;
    }

    ctx.save();
    ctx.translate(roadOffsetX + sx, sy);
    ctx.scale(roadScale, roadScale);

    // Bloques/nubes parallax a los lados del puente
    ctx.fillStyle = isBonusMode ? 'rgba(255, 251, 235, 0.58)' : 'rgba(255, 255, 255, 0.45)';
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      const cx = c.side < 0 ? -c.offset - c.w : ROAD_W + c.offset;
      drawRoundedRect(ctx, cx, c.y, c.w, c.h, 12);
      ctx.fill();
    }

    // 2. Puente vertical con sombra lateral 2.5D y barandillas
    ctx.fillStyle = isBonusMode ? 'rgba(146, 64, 14, 0.16)' : 'rgba(15, 23, 42, 0.14)';
    ctx.fillRect(-14, 0, 14, logicalH);
    ctx.fillRect(ROAD_W, 0, 20, logicalH);

    ctx.fillStyle = isBonusMode ? '#FEFCE8' : '#F3F6FA';
    ctx.fillRect(0, 0, ROAD_W, logicalH);

    // Carriles con sutil contraste
    if (isBonusMode) {
      const colW = ROAD_W / 4;
      ctx.fillStyle = '#FEF3C7';
      ctx.fillRect(0, 0, colW, logicalH);
      ctx.fillRect(colW * 2, 0, colW, logicalH);
      ctx.fillStyle = 'rgba(217, 119, 6, 0.28)';
      for (let c = 1; c < 4; c++) {
        const lx = colW * c - 1.5;
        for (let y = scrollOffset - 64; y < logicalH + 64; y += 64) {
          ctx.fillRect(lx, y, 3, 28);
        }
      }
    } else {
      ctx.fillStyle = '#ECF1F7';
      ctx.fillRect(0, 0, LANE_W, logicalH);

      // Líneas discontinuas en movimiento
      ctx.fillStyle = '#CBD5E1';
      for (let y = scrollOffset - 64; y < logicalH + 64; y += 64) {
        ctx.fillRect(LANE_W - 2.5, y, 5, 34);
      }
    }

    // Indicadores visuales sutiles de aceleración / frenado
    if (!REDUCED_MOTION && (phase === 'PLAYING' || phase === 'BONUS')) {
      if (speedMult > 1.15) {
        const intensity = Math.min(1, (speedMult - 1.15) / 0.4);
        ctx.fillStyle = `rgba(37, 99, 235, ${(0.12 * intensity).toFixed(3)})`;
        for (let y = (scrollOffset * 2) % 96 - 96; y < logicalH + 96; y += 96) {
          ctx.fillRect(8, y, 3, 42);
          ctx.fillRect(ROAD_W - 11, y + 36, 3, 42);
          ctx.fillRect(LANE_W - 36, y + 18, 2, 26);
          ctx.fillRect(LANE_W + 34, y + 54, 2, 26);
        }
      } else if (speedMult < 0.85) {
        const intensity = Math.min(1, (0.85 - speedMult) / 0.2);
        ctx.fillStyle = `rgba(217, 119, 6, ${(0.22 * intensity).toFixed(3)})`;
        for (let y = scrollOffset - 64; y < logicalH + 64; y += 64) {
          ctx.fillRect(4, y + 10, 6, 12);
          ctx.fillRect(ROAD_W - 10, y + 10, 6, 12);
        }
      }
    }

    // Línea de meta / zona de jefe cuando se acerca el final
    const distLeft = levelCfg.length - distance;
    if (distLeft < logicalH + 100) {
      const lineY = isBonusMode ? squadY - 60 - distLeft : squadY - 190 - distLeft;
      if (lineY > -40 && lineY < logicalH + 40) {
        const sq = 20;
        const cA = isBonusMode ? '#B45309' : '#1E293B';
        const cB = isBonusMode ? '#FEF3C7' : '#F8FAFC';
        for (let x = 0; x < ROAD_W; x += sq) {
          ctx.fillStyle = (Math.floor(x / sq) % 2 === 0) ? cA : cB;
          ctx.fillRect(x, lineY, sq, 12);
          ctx.fillStyle = (Math.floor(x / sq) % 2 === 0) ? cB : cA;
          ctx.fillRect(x, lineY + 12, sq, 12);
        }
      }
    }

    // Barandillas metálicas laterales con postes móviles
    ctx.fillStyle = isBonusMode ? '#B45309' : '#64748B';
    ctx.fillRect(-10, 0, 10, logicalH);
    ctx.fillRect(ROAD_W, 0, 10, logicalH);
    ctx.fillStyle = isBonusMode ? '#F59E0B' : '#94A3B8';
    ctx.fillRect(-8, 0, 4, logicalH);
    ctx.fillRect(ROAD_W + 2, 0, 4, logicalH);
    ctx.fillStyle = isBonusMode ? '#78350F' : '#334155';
    for (let y = scrollOffset - 64; y < logicalH + 64; y += 128) {
      ctx.fillRect(-12, y, 13, 12);
      ctx.fillRect(ROAD_W - 1, y, 13, 12);
    }

    // 2B. Bloqueos físicos en el camino (nivel > 40)
    for (let i = 0; i < barriers.length; i++) {
      const bar = barriers[i];
      // Sombra proyectada
      ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
      drawRoundedRect(ctx, bar.x + 2, bar.y + 8, bar.w, bar.h + 4, 7);
      ctx.fill();

      // Base frontal 3D oscura
      ctx.fillStyle = '#1E293B';
      drawRoundedRect(ctx, bar.x, bar.y + 5, bar.w, bar.h, 7);
      ctx.fill();

      // Cara superior de hormigón/acero
      ctx.fillStyle = bar.hitFlash > 0.15 ? '#CBD5E1' : '#475569';
      drawRoundedRect(ctx, bar.x, bar.y, bar.w, bar.h - 2, 7);
      ctx.fill();

      // Franjas diagonales de peligro (recortadas dentro del bloque)
      ctx.save();
      drawRoundedRect(ctx, bar.x + 3, bar.y + 3, bar.w - 6, bar.h - 8, 5);
      ctx.clip();
      ctx.fillStyle = bar.hitFlash > 0.15 ? '#FEF08A' : '#F59E0B';
      const stripeStep = 22;
      for (let sxOff = -bar.h; sxOff < bar.w + bar.h; sxOff += stripeStep) {
        ctx.beginPath();
        ctx.moveTo(bar.x + sxOff, bar.y + bar.h);
        ctx.lineTo(bar.x + sxOff + 9, bar.y + bar.h);
        ctx.lineTo(bar.x + sxOff + 19, bar.y);
        ctx.lineTo(bar.x + sxOff + 10, bar.y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Borde metálico y remaches
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2.5;
      drawRoundedRect(ctx, bar.x, bar.y, bar.w, bar.h - 2, 7);
      ctx.stroke();

      ctx.fillStyle = 'rgba(248, 250, 252, 0.55)';
      ctx.fillRect(bar.x + 6, bar.y + 2, Math.max(0, bar.w - 12), 2.5);
    }

    // 3. Enemigos (ordenados por y para profundidad limpia)
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      const bob = Math.sin(e.phase) * 2.2;
      // Sombra
      ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + e.r * 0.72, e.r * 0.85, e.r * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();

      // Cuerpo
      const bodyColor = e.hitFlash > 0.25 ? '#FFFFFF' : e.isBrute ? '#7C3AED' : '#4D7C0F';
      const darkColor = e.hitFlash > 0.25 ? '#E2E8F0' : e.isBrute ? '#5B21B6' : '#365314';
      ctx.fillStyle = darkColor;
      ctx.beginPath();
      ctx.arc(e.x, e.y + 3 + bob, e.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = bodyColor;
      ctx.beginPath();
      ctx.arc(e.x, e.y + bob, e.r, 0, Math.PI * 2);
      ctx.fill();

      // Ojos mirando hacia la escuadra
      if (e.hitFlash <= 0.25) {
        ctx.fillStyle = e.isBrute ? '#FDE047' : '#FEF08A';
        const eo = e.r * 0.36;
        ctx.beginPath();
        ctx.arc(e.x - eo, e.y + e.r * 0.22 + bob, e.isBrute ? 3 : 2.1, 0, Math.PI * 2);
        ctx.arc(e.x + eo, e.y + e.r * 0.22 + bob, e.isBrute ? 3 : 2.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // Mini barra de vida si está dañado o es bruto
      if (e.hp < e.maxHp || e.isBrute) {
        const bw = e.r * 2.1;
        const bh = 4;
        const bx = e.x - bw / 2;
        const by = e.y - e.r - 9 + bob;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = e.isBrute ? '#A78BFA' : '#84CC16';
        ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), bh);
      }
    }

    // 4. Jefe final
    if (boss && boss.hp > 0) {
      const stompY = Math.abs(Math.sin(boss.stomp)) * 4;
      // Sombra grande
      ctx.fillStyle = 'rgba(15, 23, 42, 0.26)';
      ctx.beginPath();
      ctx.ellipse(boss.x, boss.y + boss.r * 0.78, boss.r * 1.05, boss.r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();

      // Base 3D
      const flash = boss.hitFlash > 0.2;
      ctx.fillStyle = flash ? '#F1F5F9' : '#450A0A';
      drawRoundedRect(ctx, boss.x - boss.r, boss.y - boss.r + 10 - stompY, boss.r * 2, boss.r * 2, 24);
      ctx.fill();

      // Torso blindado
      ctx.fillStyle = flash ? '#FFFFFF' : '#991B1B';
      drawRoundedRect(ctx, boss.x - boss.r, boss.y - boss.r - stompY, boss.r * 2, boss.r * 2, 24);
      ctx.fill();

      // Hombreras y placa frontal
      if (!flash) {
        ctx.fillStyle = '#1E293B';
        drawRoundedRect(ctx, boss.x - boss.r + 8, boss.y - boss.r + 10 - stompY, boss.r * 2 - 16, boss.r * 0.85, 14);
        ctx.fill();
        // Cuernos geométricos
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.moveTo(boss.x - boss.r + 6, boss.y - boss.r + 18 - stompY);
        ctx.lineTo(boss.x - boss.r - 12, boss.y - boss.r - 12 - stompY);
        ctx.lineTo(boss.x - boss.r + 24, boss.y - boss.r + 6 - stompY);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(boss.x + boss.r - 6, boss.y - boss.r + 18 - stompY);
        ctx.lineTo(boss.x + boss.r + 12, boss.y - boss.r - 12 - stompY);
        ctx.lineTo(boss.x + boss.r - 24, boss.y - boss.r + 6 - stompY);
        ctx.closePath();
        ctx.fill();

        // Ojos brillantes
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(boss.x - 22, boss.y + 4 - stompY, 15, 8);
        ctx.fillRect(boss.x + 7, boss.y + 4 - stompY, 15, 8);
      }

      // Barra de vida ancha del jefe encima
      const barW = 148;
      const barH = 11;
      const bx = Math.max(12, Math.min(ROAD_W - barW - 12, boss.x - barW / 2));
      const by = boss.y - boss.r - 28 - stompY;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      drawRoundedRect(ctx, bx - 2, by - 2, barW + 4, barH + 4, 6);
      ctx.fill();
      ctx.fillStyle = '#EF4444';
      drawRoundedRect(ctx, bx, by, Math.max(0, barW * (boss.hp / boss.maxHp)), barH, 4);
      ctx.fill();

      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      const hpText = `${boss.name} · ${Math.ceil(boss.hp)}`;
      ctx.strokeText(hpText, bx + barW / 2, by - 4);
      ctx.fillStyle = '#0F172A';
      ctx.fillText(hpText, bx + barW / 2, by - 4);
    }

    // 5. Puertas (paneles 2.5D, gemelas deshabilitables, armas, potencia y mini-puertas Bonus)
    for (let i = 0; i < gates.length; i++) {
      const g = gates[i];
      if (g.triggered) continue;
      const gy = g.y - g.recoil;

      // Puerta hermana deshabilitada tras cruzar la otra del par
      if (g.disabled) {
        ctx.save();
        ctx.fillStyle = 'rgba(100, 116, 139, 0.34)';
        drawRoundedRect(ctx, g.x, gy, g.w, g.h, g.isBonusGate ? 8 : 10);
        ctx.fill();
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.52)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Aspa diagonal suave
        ctx.strokeStyle = 'rgba(51, 65, 85, 0.36)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(g.x + 12, gy + 10);
        ctx.lineTo(g.x + g.w - 12, gy + g.h - 10);
        ctx.moveTo(g.x + g.w - 12, gy + 10);
        ctx.lineTo(g.x + 12, gy + g.h - 10);
        ctx.stroke();

        ctx.font = '800 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(30, 41, 59, 0.65)';
        ctx.fillText('BLOQUEADA', g.x + g.w / 2, gy + g.h / 2);
        ctx.restore();
        continue;
      }

      let fillBg, fillBar, borderCol, pillarCol;
      if (g.kind === 'add' || g.kind === 'mul') {
        fillBg = 'rgba(37, 99, 235, 0.82)';
        fillBar = 'rgba(96, 165, 250, 0.92)';
        borderCol = '#1D4ED8';
        pillarCol = '#1E3A8A';
      } else if (g.kind === 'rate') {
        fillBg = 'rgba(217, 119, 6, 0.86)';
        fillBar = 'rgba(253, 224, 71, 0.92)';
        borderCol = '#B45309';
        pillarCol = '#78350F';
      } else if (g.kind === 'power') {
        fillBg = 'rgba(124, 58, 237, 0.86)';
        fillBar = 'rgba(196, 181, 253, 0.92)';
        borderCol = '#5B21B6';
        pillarCol = '#4C1D95';
      } else if (g.kind === 'coin') {
        fillBg = 'rgba(202, 138, 4, 0.88)';
        fillBar = 'rgba(254, 240, 138, 0.95)';
        borderCol = '#A16207';
        pillarCol = '#713F12';
      } else if (g.kind === 'weapon') {
        const wDef = WEAPON_DEFS[g.weaponId] || WEAPON_DEFS.shotgun;
        fillBg = wDef.color;
        fillBar = 'rgba(255, 255, 255, 0.28)';
        borderCol = wDef.dark;
        pillarCol = '#0F172A';
      } else {
        fillBg = 'rgba(220, 38, 38, 0.82)';
        fillBar = 'rgba(252, 165, 165, 0.88)';
        borderCol = '#991B1B';
        pillarCol = '#7F1D1D';
      }

      // Mini-puerta de pantalla Bonus (fija, sin barra de llenado por balas)
      if (g.isBonusGate) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
        drawRoundedRect(ctx, g.x + 1, gy + g.h - 4, g.w - 2, 10, 5);
        ctx.fill();

        ctx.fillStyle = fillBg;
        drawRoundedRect(ctx, g.x, gy, g.w, g.h, 8);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        drawRoundedRect(ctx, g.x + 3, gy + 3, g.w - 6, 8, 4);
        ctx.fill();

        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 2.4;
        drawRoundedRect(ctx, g.x, gy, g.w, g.h, 8);
        ctx.stroke();

        const label = gateLabel(g);
        ctx.font = g.kind === 'weapon'
          ? '800 12px system-ui, sans-serif'
          : (g.kind === 'add' ? '800 19px system-ui, sans-serif' : '800 14px system-ui, sans-serif');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
        ctx.strokeText(label, g.x + g.w / 2, gy + g.h / 2 + 1);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(label, g.x + g.w / 2, gy + g.h / 2 + 1);
        continue;
      }

      // Sombra proyectada en el suelo
      ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
      drawRoundedRect(ctx, g.x + 2, gy + g.h - 4, g.w - 4, 14, 5);
      ctx.fill();

      const gateMaxed = isGateMaxed(g);

      // Panel principal (translúcido cuando está al máximo para mostrar que es permeable)
      ctx.save();
      if (gateMaxed) ctx.globalAlpha = 0.48;
      ctx.fillStyle = g.hitFlash > 0.35 ? 'rgba(255,255,255,0.92)' : fillBg;
      drawRoundedRect(ctx, g.x, gy, g.w, g.h, 10);
      ctx.fill();

      // Barra vertical de llenado interior (sube con cada bala o láser recibido)
      const ratio = gateMaxed ? 1 : Math.max(0, Math.min(1, g.charge / g.chargeMax));
      if (!gateMaxed && ratio > 0.01) {
        ctx.save();
        drawRoundedRect(ctx, g.x + 3, gy + 3, g.w - 6, g.h - 6, 7);
        ctx.clip();
        const fh = (g.h - 6) * ratio;
        ctx.fillStyle = fillBar;
        ctx.fillRect(g.x + 3, gy + g.h - 3 - fh, g.w - 6, fh);
        ctx.restore();
      }
      ctx.restore();

      // Marco superior y pilares laterales 3D (borde discontinuo dorado si es permeable)
      ctx.save();
      if (gateMaxed) ctx.setLineDash([6, 4]);
      ctx.strokeStyle = gateMaxed ? '#FDE047' : borderCol;
      ctx.lineWidth = 3;
      drawRoundedRect(ctx, g.x, gy, g.w, g.h, 10);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = pillarCol;
      drawRoundedRect(ctx, g.x - 3, gy - 4, 9, g.h + 10, 4);
      ctx.fill();
      drawRoundedRect(ctx, g.x + g.w - 6, gy - 4, 9, g.h + 10, 4);
      ctx.fill();

      // Barra horizontal inferior de progreso (o insignia MÁX si ya es permeable)
      if (gateMaxed) {
        ctx.font = '800 9.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FEF08A';
        ctx.fillText('MÁX · PERMEABLE', g.x + g.w / 2, gy + g.h - 8);
      } else {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
        ctx.fillRect(g.x + 12, gy + g.h - 10, g.w - 24, 5);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(g.x + 12, gy + g.h - 10, (g.w - 24) * ratio, 5);
      }

      // Etiqueta grande de la puerta
      const label = gateLabel(g);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (g.kind === 'weapon') {
        ctx.font = '800 18px system-ui, sans-serif';
        ctx.lineWidth = 3.8;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.strokeText(label, g.x + g.w / 2, gy + g.h / 2 - 9);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(label, g.x + g.w / 2, gy + g.h / 2 - 9);

        ctx.font = '700 11px system-ui, sans-serif';
        ctx.fillStyle = '#FEF9C3';
        ctx.fillText(`★ Líder · Nv.${g.value}`, g.x + g.w / 2, gy + g.h / 2 + 10);
      } else {
        ctx.font = (g.kind === 'rate' || g.kind === 'power')
          ? '800 22px system-ui, sans-serif'
          : '800 30px system-ui, sans-serif';
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.48)';
        ctx.strokeText(label, g.x + g.w / 2, gy + g.h / 2 - 3);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(label, g.x + g.w / 2, gy + g.h / 2 - 3);
      }
    }

    // 5B. Láseres continuos (élite >=60 disp./s y líderes con arma Láser; grosor y color sin límite)
    if (activeBeams.length > 0) {
      const pulse = 0.92 + 0.08 * Math.sin(laserPulseTime);
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < activeBeams.length; i++) {
        const beam = activeBeams[i];
        const st = beam.style;
        const w = st.width * pulse;

        // Halo exterior
        ctx.strokeStyle = st.outer;
        ctx.lineWidth = w * 2.15;
        ctx.beginPath();
        ctx.moveTo(beam.x1, beam.y1);
        ctx.lineTo(beam.x2, beam.y2);
        ctx.stroke();

        // Haz saturado intermedio
        ctx.strokeStyle = st.mid;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(beam.x1, beam.y1);
        ctx.lineTo(beam.x2, beam.y2);
        ctx.stroke();

        // Núcleo incandescente
        ctx.strokeStyle = st.core;
        ctx.lineWidth = Math.max(1.8, w * 0.34);
        ctx.beginPath();
        ctx.moveTo(beam.x1, beam.y1);
        ctx.lineTo(beam.x2, beam.y2);
        ctx.stroke();

        // Destello en boca
        ctx.fillStyle = st.mid;
        ctx.beginPath();
        ctx.arc(beam.x1, beam.y1, w * 0.65, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = st.core;
        ctx.beginPath();
        ctx.arc(beam.x1, beam.y1, Math.max(2, w * 0.28), 0, Math.PI * 2);
        ctx.fill();

        // Destello de impacto
        if (beam.hit) {
          ctx.fillStyle = st.outer;
          ctx.beginPath();
          ctx.arc(beam.x2, beam.y2, w * 1.15, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = st.core;
          ctx.beginPath();
          ctx.arc(beam.x2, beam.y2, Math.max(2.5, w * 0.42), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 6. Balas (orientadas según vector vx, vy de abanico / puntería)
    for (let i = 0; i < bullets.length; i++) {
      const b = bullets[i];
      const vx = b.vx || 0;
      const vy = b.vy || -BULLET_SPEED;
      if (b.splash > 0) {
        // Proyectil de cañón explosivo
        ctx.fillStyle = '#9A3412';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 1.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 0.92, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FEF9C3';
        ctx.beginPath();
        ctx.arc(b.x - b.r * 0.25, b.y - b.r * 0.25, b.r * 0.35, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const ang = Math.atan2(vx, -vy);
        const lenMult = b.pierce > 0 ? 4.4 : 3.4;
        ctx.save();
        ctx.translate(b.x, b.y);
        if (Math.abs(ang) > 0.015) ctx.rotate(ang);
        ctx.fillStyle = b.color;
        drawRoundedRect(ctx, -b.r * 0.72, -b.r * (lenMult * 0.6), b.r * 1.44, b.r * lenMult, b.r);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-b.r * 0.24, -b.r * (lenMult * 0.42), b.r * 0.48, b.r * (lenMult * 0.46));
        ctx.restore();
      }
    }

    // 7. Escuadra de soldados (máximo 32 figuras; líderes 1/10 con casco dorado y arma)
    if (squadCount > 0) {
      const vis = Math.min(squadCount, MAX_VISIBLE_SOLDIERS);
      const visLeaders = Math.min(leaderWeapons.length, vis);
      for (let i = vis - 1; i >= 0; i--) {
        const off = FORMATION[i];
        const sxPos = squadX + off.x;
        const syPos = squadY + off.y;
        const bob = Math.sin(marchPhase + i * 0.8) * 1.8;
        const isLeader = i < visLeaders;
        const lw = isLeader ? leaderWeapons[i] : null;
        const wDef = lw ? (WEAPON_DEFS[lw.type] || WEAPON_DEFS.shotgun) : null;

        // Sombra
        ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
        ctx.beginPath();
        ctx.ellipse(sxPos, syPos + 9, isLeader ? 9.4 : 8, isLeader ? 4.2 : 3.6, 0, 0, Math.PI * 2);
        ctx.fill();

        if (isLeader) {
          // Halo/borde dorado del líder (último en morir)
          ctx.fillStyle = squadHurtFlash > 0.3 ? '#EF4444' : '#B45309';
          ctx.beginPath();
          ctx.arc(sxPos, syPos + 2 + bob, 9.5, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = squadHurtFlash > 0.3 ? '#FCA5A5' : '#F59E0B';
          ctx.beginPath();
          ctx.arc(sxPos, syPos - 1 + bob, 8.3, 0, Math.PI * 2);
          ctx.fill();

          // Insignia de color del arma equipada
          ctx.fillStyle = wDef.color;
          ctx.beginPath();
          ctx.arc(sxPos, syPos - 1.5 + bob, 4.4, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#FEF9C3';
          ctx.beginPath();
          ctx.arc(sxPos - 1.5, syPos - 3.2 + bob, 1.8, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Cuerpo / hombro soldado regular
          ctx.fillStyle = squadHurtFlash > 0.3 ? '#EF4444' : '#1D4ED8';
          ctx.beginPath();
          ctx.arc(sxPos, syPos + 2 + bob, 8.2, 0, Math.PI * 2);
          ctx.fill();

          // Casco superior brillante
          ctx.fillStyle = squadHurtFlash > 0.3 ? '#FCA5A5' : '#3B82F6';
          ctx.beginPath();
          ctx.arc(sxPos, syPos - 1 + bob, 7.2, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.beginPath();
          ctx.arc(sxPos - 2, syPos - 3 + bob, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Pequeño destello de disparo en la fila delantera
        if (muzzleFlash > 0.3 && i < 5) {
          ctx.fillStyle = isLeader ? 'rgba(254, 240, 138, 0.95)' : 'rgba(253, 224, 71, 0.85)';
          ctx.beginPath();
          ctx.arc(sxPos, syPos - 11, 3.4 * muzzleFlash, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Número exacto de la escuadra encima (+ insignia dorada de líderes si hay)
      const labelY = squadY - Math.min(54, 24 + 5.2 * Math.sqrt(vis));
      if (leaderWeapons.length > 0) {
        ctx.font = '800 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
        const lText = `★${leaderWeapons.length}`;
        ctx.strokeText(lText, squadX, labelY - 22);
        ctx.fillStyle = '#B45309';
        ctx.fillText(lText, squadX, labelY - 22);
      }
      ctx.font = '800 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.strokeText(String(squadCount), squadX, labelY);
      ctx.fillStyle = '#0F172A';
      ctx.fillText(String(squadCount), squadX, labelY);
    }

    // 7b. Ondas expansivas al cruzar puertas
    for (let i = 0; i < gateWaves.length; i++) {
      const w = gateWaves[i];
      const t = Math.min(1, w.life / w.maxLife);
      const ease = 1 - Math.pow(1 - t, 3);
      const px = w.padX * ease;
      const py = w.padY * ease;
      const rx = Math.max(0, w.x - px);
      const rx2 = Math.min(ROAD_W, w.x + w.w + px);
      const ry = w.y - py;
      const rw = Math.max(1, rx2 - rx);
      const rh = w.h + py * 2;
      const alpha = Math.max(0, 1 - t);
      ctx.save();
      ctx.globalAlpha = alpha * 0.22;
      ctx.fillStyle = w.color;
      drawRoundedRect(ctx, rx, ry, rw, rh, 14 + ease * 26);
      ctx.fill();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = w.color;
      ctx.lineWidth = Math.max(1.5, 5.5 * (1 - t * 0.7));
      drawRoundedRect(ctx, rx, ry, rw, rh, 14 + ease * 26);
      ctx.stroke();
      ctx.restore();
    }

    // 8. Partículas
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const alpha = 1 - p.life / p.maxLife;
      const sz = p.size * (0.4 + 0.6 * alpha);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz);
      ctx.restore();
    }

    // 9. Textos flotantes (+5, ×2, etc.)
    for (let i = 0; i < floats.length; i++) {
      const f = floats[i];
      const alpha = Math.max(0, 1 - Math.pow(f.life / f.maxLife, 1.5));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${f.size}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }

    ctx.restore();
  }

  /* -------------------- Bucle, HUD, táctica y tienda de mejoras -------------------- */

  function loop(now) {
    rafId = requestAnimationFrame(loop);
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(0.05, Math.max(0, rawDt));
    update(dt, now);
    render();
  }

  function findActivePresetId(t) {
    for (let i = 0; i < TACTICS_PRESETS.length; i++) {
      const p = TACTICS_PRESETS[i];
      if (p.fanDeg === t.fanDeg && p.pctFront === t.pctFront && p.pctNear === t.pctNear && p.pctStrong === t.pctStrong) {
        return p.id;
      }
    }
    return '';
  }

  function renderTacticsHtml(openDefault = false) {
    const t = normalizeTactics(save.tactics);
    const activePreset = findActivePresetId(t);
    return `
      <details class="brecha-tactics" data-tactics-box ${openDefault ? 'open' : ''}>
        <summary>
          <span>Táctica de tiro</span>
          <span class="brecha-tactics-summary-meta tabular" data-tactic-meta>${t.fanDeg}° · ${t.pctFront}/${t.pctNear}/${t.pctStrong}</span>
        </summary>
        <div class="brecha-tactics-body">
          <div class="brecha-presets">
            ${TACTICS_PRESETS.map((p) => `
              <button type="button" class="brecha-preset-btn ${activePreset === p.id ? 'is-active' : ''}" data-preset="${p.id}">
                ${p.label}
              </button>
            `).join('')}
          </div>
          <div class="brecha-tactics-bar" aria-hidden="true">
            <div class="brecha-tactics-seg-front" data-tactic-seg="front" style="width:${t.pctFront}%"></div>
            <div class="brecha-tactics-seg-near" data-tactic-seg="near" style="width:${t.pctNear}%"></div>
            <div class="brecha-tactics-seg-strong" data-tactic-seg="strong" style="width:${t.pctStrong}%"></div>
          </div>
          <label class="brecha-slider-row is-fan tabular">
            <span>Abanico</span>
            <input type="range" min="0" max="45" step="1" value="${t.fanDeg}" data-tactic="fanDeg" aria-label="Apertura del abanico">
            <span class="brecha-slider-val" data-tactic-val="fanDeg">${t.fanDeg}°</span>
          </label>
          <label class="brecha-slider-row tabular">
            <span>Al frente</span>
            <input type="range" min="0" max="100" step="5" value="${t.pctFront}" data-tactic="pctFront" aria-label="Porcentaje al frente">
            <span class="brecha-slider-val" data-tactic-val="pctFront">${t.pctFront}%</span>
          </label>
          <label class="brecha-slider-row is-near tabular">
            <span>Más cercano</span>
            <input type="range" min="0" max="100" step="5" value="${t.pctNear}" data-tactic="pctNear" aria-label="Porcentaje al enemigo más cercano">
            <span class="brecha-slider-val" data-tactic-val="pctNear">${t.pctNear}%</span>
          </label>
          <label class="brecha-slider-row is-strong tabular">
            <span>Más fuerte</span>
            <input type="range" min="0" max="100" step="5" value="${t.pctStrong}" data-tactic="pctStrong" aria-label="Porcentaje al enemigo más fuerte">
            <span class="brecha-slider-val" data-tactic-val="pctStrong">${t.pctStrong}%</span>
          </label>
        </div>
      </details>
    `;
  }

  // Actualiza sliders y barras en vivo sin reemplazar los <input> (mantiene el arrastre táctil/ratón)
  function syncTacticsDom(skipEl = null) {
    if (!rootEl) return;
    const t = normalizeTactics(save.tactics);
    const activePreset = findActivePresetId(t);
    const boxes = rootEl.querySelectorAll('[data-tactics-box]');
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      const meta = box.querySelector('[data-tactic-meta]');
      if (meta) meta.textContent = `${t.fanDeg}° · ${t.pctFront}/${t.pctNear}/${t.pctStrong}`;
      const presets = box.querySelectorAll('[data-preset]');
      for (let j = 0; j < presets.length; j++) {
        presets[j].classList.toggle('is-active', presets[j].dataset.preset === activePreset);
      }
      const sFront = box.querySelector('[data-tactic-seg="front"]');
      const sNear = box.querySelector('[data-tactic-seg="near"]');
      const sStrong = box.querySelector('[data-tactic-seg="strong"]');
      if (sFront) sFront.style.width = `${t.pctFront}%`;
      if (sNear) sNear.style.width = `${t.pctNear}%`;
      if (sStrong) sStrong.style.width = `${t.pctStrong}%`;

      const keysList = ['fanDeg', 'pctFront', 'pctNear', 'pctStrong'];
      for (let k = 0; k < keysList.length; k++) {
        const key = keysList[k];
        const inp = box.querySelector(`[data-tactic="${key}"]`);
        if (inp && inp !== skipEl) inp.value = String(t[key]);
        const valEl = box.querySelector(`[data-tactic-val="${key}"]`);
        if (valEl) valEl.textContent = key === 'fanDeg' ? `${t[key]}°` : `${t[key]}%`;
      }
    }
  }

  function applyTacticPreset(id) {
    const found = TACTICS_PRESETS.find((p) => p.id === id);
    if (!found) return;
    save.tactics = normalizeTactics({
      fanDeg: found.fanDeg,
      pctFront: found.pctFront,
      pctNear: found.pctNear,
      pctStrong: found.pctStrong
    });
    quotaFront = 0;
    quotaNear = 0;
    quotaStrong = 0;
    persistSave(save);
    apiRef.audio.play('click');
    syncTacticsDom();
  }

  function updateTacticSlider(key, rawVal, sourceEl) {
    const cur = normalizeTactics(save.tactics);
    if (key === 'fanDeg') {
      cur.fanDeg = Math.max(0, Math.min(45, Math.round(Number(rawVal) || 0)));
    } else if (key === 'pctFront' || key === 'pctNear' || key === 'pctStrong') {
      const v = Math.max(0, Math.min(100, Math.round(Number(rawVal) || 0)));
      const others = ['pctFront', 'pctNear', 'pctStrong'].filter((k) => k !== key);
      const o1 = others[0];
      const o2 = others[1];
      const prevSum = cur[o1] + cur[o2];
      const rem = 100 - v;
      let n1, n2;
      if (prevSum > 0) {
        n1 = Math.round((cur[o1] / prevSum) * rem);
        n2 = rem - n1;
      } else {
        n1 = Math.floor(rem / 2);
        n2 = rem - n1;
      }
      cur[key] = v;
      cur[o1] = n1;
      cur[o2] = n2;
    } else {
      return;
    }
    save.tactics = normalizeTactics(cur);
    quotaFront = 0;
    quotaNear = 0;
    quotaStrong = 0;
    persistSave(save);
    syncTacticsDom(sourceEl);
  }

  function renderShopHtml() {
    const base = getBaseStats(save);
    const items = [
      {
        key: 'damage',
        name: 'Daño',
        lvl: save.upgDamage,
        max: MAX_UPG_DMG,
        meta: `Nv. ${save.upgDamage + 1} · ${base.damage.toFixed(2)}× por bala`,
        cost: upgradeCost('damage', save.upgDamage)
      },
      {
        key: 'rate',
        name: 'Cadencia',
        lvl: save.upgRate,
        max: MAX_UPG_RATE,
        meta: `Nv. ${save.upgRate + 1} · ${base.fireRate.toFixed(1)} ráf./s`,
        cost: upgradeCost('rate', save.upgRate)
      },
      {
        key: 'squad',
        name: 'Soldados iniciales',
        lvl: save.upgSquad,
        max: MAX_UPG_SQUAD,
        meta: `Nv. ${save.upgSquad + 1} · Empiezas con ${base.startSquad}`,
        cost: upgradeCost('squad', save.upgSquad)
      }
    ];

    return `
      <div class="shop-head tabular">
        <span class="shop-title">Mejoras permanentes</span>
        <span class="shop-coins">${save.coins} monedas</span>
      </div>
      <div class="shop-list">
        ${items
          .map((it) => {
            const maxed = it.lvl >= it.max;
            const canBuy = !maxed && save.coins >= it.cost;
            return `
              <div class="shop-row">
                <div class="shop-info">
                  <span class="shop-name">${it.name}</span>
                  <span class="shop-meta tabular">${it.meta}</span>
                </div>
                <button type="button" class="shop-buy-btn tabular" data-buy="${it.key}" ${canBuy ? '' : 'disabled'}>
                  ${maxed ? 'Máx.' : `${it.cost} mon.`}
                </button>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  function formatPendingBonusText(pb) {
    if (!pb) return '';
    const parts = [];
    if (pb.squad > 0) parts.push(`+${pb.squad} sold.`);
    if (pb.rate > 0) parts.push(`⚡+${pb.rate}%`);
    if (pb.power > 0) parts.push(`✦+${pb.power}%`);
    if (pb.weapon && WEAPON_DEFS[pb.weapon]) parts.push(`★ ${WEAPON_DEFS[pb.weapon].name}`);
    return parts.length ? `Bonus activo para tu próxima partida: ${parts.join(' · ')}` : '';
  }

  function refreshModalsShop() {
    const html = renderShopHtml();
    if (ui.readyShop) ui.readyShop.innerHTML = html;
    if (ui.endShop) ui.endShop.innerHTML = html;
    if (ui.readyLevelTitle) {
      const cfg = getLevelConfig(selectedLevelIdx + 1);
      const meters = Math.round(cfg.length / 10);
      const extra = cfg.hasBarriers ? ' · Muros' : '';
      ui.readyLevelTitle.textContent = `Nivel ${cfg.num} · ${cfg.name}`;
      ui.readyLevelSub.textContent = `${meters} m · ~${cfg.estSec} s · ${cfg.gateRowBudget} ptos.${extra} · +${cfg.reward} mon.`;
      ui.btnPrevLvl.disabled = selectedLevelIdx <= 0;
      ui.btnNextLvl.disabled = selectedLevelIdx >= save.unlockedLevel - 1;
      ui.btnStart.textContent = `Jugar nivel ${cfg.num}`;
    }
    if (ui.readyBonusBanner) {
      const txt = formatPendingBonusText(save.pendingBonus);
      ui.readyBonusBanner.textContent = txt;
      ui.readyBonusBanner.classList.toggle('is-show', Boolean(txt));
    }
    if (ui.btnReadyBonus) {
      ui.btnReadyBonus.style.display = save.bonusReady ? 'inline-flex' : 'none';
    }
    syncTacticsDom();
  }

  function buyUpgrade(kind) {
    const prop = kind === 'damage' ? 'upgDamage' : kind === 'rate' ? 'upgRate' : 'upgSquad';
    const max = kind === 'damage' ? MAX_UPG_DMG : kind === 'rate' ? MAX_UPG_RATE : MAX_UPG_SQUAD;
    if (save[prop] >= max) return;
    const cost = upgradeCost(kind, save[prop]);
    if (save.coins < cost) return;
    save.coins -= cost;
    save[prop] += 1;
    persistSave(save);
    apiRef.audio.play('upgrade');
    if (phase === 'READY') {
      squadCount = getBaseStats(save).startSquad;
    }
    refreshModalsShop();
    updateHUD(true);
  }

  function syncSpeedButtons() {
    if (!ui.speedUpBtn || !ui.speedDownBtn) return;
    ui.speedUpBtn.classList.toggle('is-active', keys.up || touchSpeed > 0);
    ui.speedDownBtn.classList.toggle('is-active', keys.down || touchSpeed < 0);
  }

  function clearSpeedHold() {
    touchSpeed = 0;
    syncSpeedButtons();
  }

  function updateHUD() {
    if (!ui.lvlText) return;
    const isBoss = phase === 'BOSS';
    const inBonus = phase === 'BONUS' || phase === 'BONUS_END' || (phase === 'PAUSED' && isBonusMode);
    ui.lvlText.textContent = inBonus ? 'Ronda Bonus' : `Nivel ${levelCfg.num}`;
    const pct = isBoss ? 100 : Math.min(100, Math.round((distance / Math.max(1, levelCfg.length)) * 100));
    ui.progTag.textContent = isBoss ? 'JEFE' : inBonus ? 'BONUS' : `${pct}%`;
    ui.progTag.classList.toggle('is-boss', isBoss);
    ui.progTag.classList.toggle('is-bonus', inBonus && !isBoss);
    ui.progFill.style.width = `${pct}%`;
    ui.progFill.classList.toggle('is-boss', isBoss);
    ui.progFill.classList.toggle('is-bonus', inBonus && !isBoss);

    if (ui.speedBadge) {
      const showSpeed = (phase === 'PLAYING' || phase === 'BONUS') && Math.abs(speedMult - 1) > 0.04;
      ui.speedBadge.textContent = `${speedMult.toFixed(1)}×`;
      ui.speedBadge.classList.toggle('is-show', showSpeed);
      ui.speedBadge.classList.toggle('is-slow', speedMult < 0.96);
    }
    if (ui.speedCtrls) {
      ui.speedCtrls.classList.toggle('is-hidden', phase !== 'PLAYING' && phase !== 'BONUS');
    }
    syncSpeedButtons();

    ui.squadVal.textContent = leaderWeapons.length > 0 ? `${squadCount} ★${leaderWeapons.length}` : String(squadCount);
    const liveCoins = (phase === 'PLAYING' || phase === 'BOSS' || (phase === 'PAUSED' && !isBonusMode))
      ? save.coins + runStats.coinsEarned
      : (phase === 'BONUS' || (phase === 'PAUSED' && isBonusMode))
        ? save.coins + bonusEarned.coins
        : save.coins;
    ui.coinVal.textContent = String(liveCoins);
  }

  function syncSoundBtn() {
    if (!ui.soundBtn) return;
    const muted = apiRef.audio.isMuted();
    ui.soundBtn.innerHTML = muted ? ICONS.soundOff : ICONS.soundOn;
    ui.soundBtn.setAttribute('aria-label', muted ? 'Activar sonido' : 'Silenciar sonido');
  }

  function setPhase(next) {
    phase = next;
    const isActiveRun = phase === 'PLAYING' || phase === 'BOSS' || phase === 'BONUS';
    if (!isActiveRun) {
      dragActive = false;
      clearSpeedHold();
    }
    ui.readyModal.classList.toggle('is-open', phase === 'READY');
    ui.pauseModal.classList.toggle('is-open', phase === 'PAUSED');
    ui.endModal.classList.toggle('is-open', phase === 'VICTORY' || phase === 'DEFEAT' || phase === 'BONUS_END');
    ui.hint.classList.toggle('is-hidden', !isActiveRun);
    if (ui.hint) {
      ui.hint.textContent = phase === 'BONUS'
        ? 'Ronda Bonus · Recoge las mini-puertas (no suben con disparos) · ↑ ↓ velocidad'
        : 'Arrastra o usa ← → · ↑ ↓ velocidad · Dispara a las puertas para mejorarlas';
    }
    if (ui.speedCtrls) {
      ui.speedCtrls.classList.toggle('is-hidden', phase !== 'PLAYING' && phase !== 'BONUS');
    }

    if (ui.pauseBtn) {
      ui.pauseBtn.innerHTML = phase === 'PAUSED' ? ICONS.play : ICONS.pause;
    }

    if (phase === 'READY') {
      refreshModalsShop();
    } else if (phase === 'PAUSED') {
      syncTacticsDom();
    } else if (phase === 'BONUS_END') {
      const targetNum = selectedLevelIdx + 1;
      const wDef = bonusEarned.weapon ? WEAPON_DEFS[bonusEarned.weapon] : null;
      ui.endKicker.className = 'modal-kicker is-record';
      ui.endKicker.textContent = 'Pantalla Bonus completada';
      ui.endTitle.textContent = '¡Botín listo!';
      ui.endDesc.textContent = wDef
        ? `Tus mejoras y el arma ★ ${wDef.name} se aplicarán al empezar el nivel ${targetNum}.`
        : `Todas las mejoras recogidas se aplicarán automáticamente al empezar el nivel ${targetNum}.`;

      ui.statLbl1.textContent = 'Puertas recogidas';
      ui.statLbl2.textContent = 'Soldados extra';
      ui.statLbl3.textContent = 'Cadencia / Pot.';
      ui.statLbl4.textContent = 'Monedas ganadas';

      ui.statCoins.textContent = String(bonusEarned.gates);
      ui.statKills.textContent = `+${bonusEarned.squad}`;
      ui.statMaxSq.textContent = `+${bonusEarned.rate}% / +${bonusEarned.power}%`;
      ui.statFlips.textContent = `+${bonusEarned.coins}`;

      ui.btnNext.style.display = 'inline-flex';
      ui.btnNext.textContent = `Jugar nivel ${targetNum}`;
      ui.btnNext.className = 'btn-primary';
      if (ui.btnEndBonus) ui.btnEndBonus.style.display = 'none';
      ui.btnRetry.style.display = 'none';
      refreshModalsShop();
    } else if (phase === 'VICTORY' || phase === 'DEFEAT') {
      const won = phase === 'VICTORY';
      const hasNext = won && selectedLevelIdx < MAX_LEVEL - 1;
      const showBonus = won && save.bonusReady;
      ui.endKicker.className = 'modal-kicker ' + (won ? 'is-record' : 'is-danger');
      ui.endKicker.textContent = won
        ? (levelCfg.num % 10 === 0 ? `Hito · Nivel ${levelCfg.num} superado` : `Nivel ${levelCfg.num} superado`)
        : `Derrota en nivel ${levelCfg.num}`;
      ui.endTitle.textContent = won ? '¡Victoria!' : 'Escuadra derrotada';
      ui.endDesc.textContent = won
        ? (showBonus
            ? `Derrotaste a ${levelCfg.bossName} con ${squadCount} soldados. ¡Has desbloqueado una Ronda Bonus!`
            : `Derrotaste a ${levelCfg.bossName} con ${squadCount} soldados en pie (${Math.round(levelCfg.length / 10)} m).`)
        : 'Conservas las monedas ganadas. Cada intento genera un puente nuevo.';

      ui.statLbl1.textContent = 'Monedas ganadas';
      ui.statLbl2.textContent = 'Enemigos eliminados';
      ui.statLbl3.textContent = 'Escuadra máxima';
      ui.statLbl4.textContent = 'Puertas volteadas';

      ui.statCoins.textContent = `+${runStats.coinsEarned}`;
      ui.statKills.textContent = String(runStats.enemiesKilled);
      ui.statMaxSq.textContent = String(runStats.maxSquad);
      ui.statFlips.textContent = String(runStats.gatesFlipped);

      if (ui.btnEndBonus) ui.btnEndBonus.style.display = showBonus ? 'inline-flex' : 'none';
      ui.btnNext.style.display = hasNext ? 'inline-flex' : 'none';
      ui.btnNext.textContent = 'Siguiente nivel';
      ui.btnNext.className = showBonus ? 'btn-secondary' : 'btn-primary';
      ui.btnRetry.style.display = 'inline-flex';
      ui.btnRetry.className = hasNext ? 'btn-secondary' : 'btn-primary';
      refreshModalsShop();
    }
  }

  function handleResize() {
    if (!canvas || !rootEl) return;
    const rect = rootEl.getBoundingClientRect();
    viewW = Math.max(1, Math.floor(rect.width));
    viewH = Math.max(1, Math.floor(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Escalar el puente para verse cómodo en móvil estrecho y escritorio ancho
    const maxRoadPx = Math.min(viewW - 24, 520);
    roadScale = Math.max(0.65, maxRoadPx / ROAD_W);
    roadOffsetX = (viewW - ROAD_W * roadScale) / 2;
    logicalH = viewH / roadScale;
    squadY = logicalH - Math.min(132, Math.max(92, logicalH * 0.17));
  }

  /* -------------------- init / destroy -------------------- */

  function init(container, api) {
    apiRef = api;
    save = loadSave();
    selectedLevelIdx = Math.min(save.unlockedLevel - 1, MAX_LEVEL - 1);
    document.body.classList.add('in-game');
    initClouds();

    rootEl = document.createElement('div');
    rootEl.className = 'brecha-root';
    rootEl.innerHTML = `
      <canvas class="brecha-canvas" aria-label="Arena de juego Brecha"></canvas>

      <div class="hud-bar">
        <div class="hud-group">
          <button type="button" class="hud-btn" data-action="menu" title="Volver al menú">
            ${ICONS.back}
            <span class="hide-mobile">Volver al menú</span>
          </button>
          <button type="button" class="hud-btn icon-only" data-action="pause" title="Pausar (P)">
            ${ICONS.pause}
          </button>
          <button type="button" class="hud-btn icon-only" data-action="sound" title="Silenciar (M)"></button>
        </div>

        <div class="brecha-progress-card tabular">
          <div class="brecha-progress-top">
            <span data-hud="lvl">Nivel 1</span>
            <span class="brecha-speed-badge" data-hud="speedBadge">1.0×</span>
            <span class="brecha-progress-tag" data-hud="progTag">0%</span>
          </div>
          <div class="brecha-progress-track">
            <div class="brecha-progress-fill" data-hud="progFill"></div>
          </div>
        </div>

        <div class="brecha-counters tabular">
          <span class="brecha-counter-item">
            <span class="brecha-counter-label">Escuadra</span>
            <span data-hud="squad">5</span>
          </span>
          <span class="hud-sep" aria-hidden="true">·</span>
          <span class="brecha-counter-item brecha-coin-val">
            <span data-hud="coins">0</span>
            <span class="brecha-counter-label">mon.</span>
          </span>
        </div>
      </div>

      <div class="brecha-speed-controls is-hidden" data-ui="speedCtrls">
        <button type="button" class="brecha-speed-btn" data-speed="1" aria-label="Acelerar (flecha arriba)" title="Acelerar (↑ / W)">▲</button>
        <button type="button" class="brecha-speed-btn" data-speed="-1" aria-label="Frenar (flecha abajo)" title="Frenar (↓ / S)">▼</button>
      </div>

      <div class="hud-hint" data-hud="hint">Arrastra o usa ← → · ↑ ↓ velocidad · Dispara a las puertas para mejorarlas</div>

      <!-- Inicio / Selector de nivel, táctica y mejoras -->
      <div class="game-modal-backdrop is-open" data-modal="ready">
        <div class="game-modal brecha-modal" role="dialog" aria-labelledby="brecha-ready-title">
          <div class="modal-kicker">Puertas y hordas · Niveles aleatorios</div>
          <h2 class="modal-title" id="brecha-ready-title">Brecha</h2>
          <p class="modal-desc">
            Elige tu táctica de tiro, equipa armas a tus líderes (último 1/10 en caer) y controla la velocidad. Las puertas gemelas son excluyentes; cada 3 niveles se abre una Ronda Bonus.
          </p>

          <div class="level-stepper">
            <button type="button" class="level-stepper-btn" data-action="prevLvl" aria-label="Nivel anterior">‹</button>
            <div class="level-stepper-info">
              <div class="level-stepper-title" data-ui="lvlTitle">Nivel 1</div>
              <div class="level-stepper-sub tabular" data-ui="lvlSub"></div>
            </div>
            <button type="button" class="level-stepper-btn" data-action="nextLvl" aria-label="Nivel siguiente">›</button>
          </div>

          <div class="brecha-bonus-banner tabular" data-ui="readyBonusBanner"></div>

          <div data-ui="readyTactics">${renderTacticsHtml(false)}</div>

          <div class="shop-section" data-ui="readyShop"></div>

          <div class="modal-actions">
            <button type="button" class="btn-bonus" data-action="bonus" data-ui="btnReadyBonus" style="display:none">Ronda Bonus ★</button>
            <button type="button" class="btn-primary" data-action="start" data-ui="btnStart">Jugar nivel 1</button>
          </div>
          <div class="modal-actions" style="margin-top:8px">
            <button type="button" class="btn-secondary" data-action="resetProgress" data-ui="btnResetProgress">Empezar de cero</button>
            <button type="button" class="btn-secondary" data-action="menu">Volver al menú</button>
          </div>
        </div>
      </div>

      <!-- Pausa -->
      <div class="game-modal-backdrop" data-modal="pause">
        <div class="game-modal brecha-modal" role="dialog" aria-labelledby="brecha-pause-title">
          <div class="modal-kicker">Brecha</div>
          <h2 class="modal-title" id="brecha-pause-title">En pausa</h2>
          <p class="modal-desc">Tu escuadra mantiene la posición. Puedes ajustar el reparto de fuego.</p>
          <div data-ui="pauseTactics">${renderTacticsHtml(true)}</div>
          <div class="modal-actions" style="margin-top:14px">
            <button type="button" class="btn-primary" data-action="resume">Continuar</button>
            <button type="button" class="btn-secondary" data-action="retry">Reintentar</button>
          </div>
          <div class="modal-actions" style="margin-top:10px">
            <button type="button" class="btn-secondary" style="width:100%" data-action="menu">Volver al menú</button>
          </div>
        </div>
      </div>

      <!-- Victoria / Derrota / Fin Bonus -->
      <div class="game-modal-backdrop" data-modal="end">
        <div class="game-modal brecha-modal" role="dialog" aria-labelledby="brecha-end-title">
          <div class="modal-kicker" data-end="kicker"></div>
          <h2 class="modal-title" id="brecha-end-title" data-end="title"></h2>
          <p class="modal-desc" data-end="desc"></p>

          <div class="stats-grid tabular">
            <div class="stat-item">
              <span class="stat-label" data-stat-lbl="1">Monedas ganadas</span>
              <span class="stat-value" data-stat="coins">+0</span>
            </div>
            <div class="stat-item">
              <span class="stat-label" data-stat-lbl="2">Enemigos eliminados</span>
              <span class="stat-value" data-stat="kills">0</span>
            </div>
            <div class="stat-item">
              <span class="stat-label" data-stat-lbl="3">Escuadra máxima</span>
              <span class="stat-value" data-stat="maxSq">0</span>
            </div>
            <div class="stat-item">
              <span class="stat-label" data-stat-lbl="4">Puertas volteadas</span>
              <span class="stat-value" data-stat="flips">0</span>
            </div>
          </div>

          <div class="shop-section" data-ui="endShop"></div>

          <div class="modal-actions">
            <button type="button" class="btn-bonus" data-action="bonus" data-ui="btnEndBonus" style="display:none">Ronda Bonus ★</button>
            <button type="button" class="btn-primary" data-action="nextLevel" data-ui="btnNext">Siguiente nivel</button>
            <button type="button" class="btn-secondary" data-action="retry" data-ui="btnRetry">Reintentar</button>
            <button type="button" class="btn-secondary" data-action="menu">Menú</button>
          </div>
        </div>
      </div>
    `;

    container.innerHTML = '';
    container.appendChild(rootEl);

    canvas = rootEl.querySelector('.brecha-canvas');
    ctx = canvas.getContext('2d', { alpha: false });

    ui = {
      lvlText: rootEl.querySelector('[data-hud="lvl"]'),
      speedBadge: rootEl.querySelector('[data-hud="speedBadge"]'),
      progTag: rootEl.querySelector('[data-hud="progTag"]'),
      progFill: rootEl.querySelector('[data-hud="progFill"]'),
      squadVal: rootEl.querySelector('[data-hud="squad"]'),
      coinVal: rootEl.querySelector('[data-hud="coins"]'),
      hint: rootEl.querySelector('[data-hud="hint"]'),
      speedCtrls: rootEl.querySelector('[data-ui="speedCtrls"]'),
      speedUpBtn: rootEl.querySelector('[data-speed="1"]'),
      speedDownBtn: rootEl.querySelector('[data-speed="-1"]'),
      soundBtn: rootEl.querySelector('[data-action="sound"]'),
      pauseBtn: rootEl.querySelector('[data-action="pause"]'),
      readyModal: rootEl.querySelector('[data-modal="ready"]'),
      pauseModal: rootEl.querySelector('[data-modal="pause"]'),
      endModal: rootEl.querySelector('[data-modal="end"]'),
      readyLevelTitle: rootEl.querySelector('[data-ui="lvlTitle"]'),
      readyLevelSub: rootEl.querySelector('[data-ui="lvlSub"]'),
      readyBonusBanner: rootEl.querySelector('[data-ui="readyBonusBanner"]'),
      btnPrevLvl: rootEl.querySelector('[data-action="prevLvl"]'),
      btnNextLvl: rootEl.querySelector('[data-action="nextLvl"]'),
      btnReadyBonus: rootEl.querySelector('[data-ui="btnReadyBonus"]'),
      btnEndBonus: rootEl.querySelector('[data-ui="btnEndBonus"]'),
      btnStart: rootEl.querySelector('[data-ui="btnStart"]'),
      btnResetProgress: rootEl.querySelector('[data-ui="btnResetProgress"]'),
      readyShop: rootEl.querySelector('[data-ui="readyShop"]'),
      endShop: rootEl.querySelector('[data-ui="endShop"]'),
      endKicker: rootEl.querySelector('[data-end="kicker"]'),
      endTitle: rootEl.querySelector('[data-end="title"]'),
      endDesc: rootEl.querySelector('[data-end="desc"]'),
      statLbl1: rootEl.querySelector('[data-stat-lbl="1"]'),
      statLbl2: rootEl.querySelector('[data-stat-lbl="2"]'),
      statLbl3: rootEl.querySelector('[data-stat-lbl="3"]'),
      statLbl4: rootEl.querySelector('[data-stat-lbl="4"]'),
      statCoins: rootEl.querySelector('[data-stat="coins"]'),
      statKills: rootEl.querySelector('[data-stat="kills"]'),
      statMaxSq: rootEl.querySelector('[data-stat="maxSq"]'),
      statFlips: rootEl.querySelector('[data-stat="flips"]'),
      btnNext: rootEl.querySelector('[data-ui="btnNext"]'),
      btnRetry: rootEl.querySelector('[data-ui="btnRetry"]')
    };

    syncSoundBtn();
    unsubMute = apiRef.audio.onMuteChange(syncSoundBtn);

    // Sliders de táctica de tiro (en vivo sin perder foco)
    bound.input = (ev) => {
      const inp = ev.target && ev.target.closest ? ev.target.closest('[data-tactic]') : null;
      if (!inp) return;
      updateTacticSlider(inp.dataset.tactic, inp.value, inp);
    };
    rootEl.addEventListener('input', bound.input);

    const clearResetConfirm = () => {
      bound.resetConfirmArmed = false;
      if (bound.resetConfirmTimer) {
        clearTimeout(bound.resetConfirmTimer);
        bound.resetConfirmTimer = null;
      }
      if (ui.btnResetProgress) {
        ui.btnResetProgress.textContent = 'Empezar de cero';
        ui.btnResetProgress.classList.remove('is-confirm-danger');
      }
    };
    bound.clearResetConfirm = clearResetConfirm;

    const hasSavedProgress = () => {
      const pb = save.pendingBonus;
      const hasPending = Boolean(pb && (pb.squad > 0 || pb.rate > 0 || pb.power > 0 || pb.weapon));
      return (
        save.unlockedLevel > 1 ||
        save.bestLevelCleared > 0 ||
        save.coins > 0 ||
        save.upgDamage > 0 ||
        save.upgRate > 0 ||
        save.upgSquad > 0 ||
        Boolean(save.bonusReady) ||
        hasPending
      );
    };

    // Clics de UI
    bound.click = (ev) => {
      const presetBtn = ev.target.closest('[data-preset]');
      if (presetBtn) {
        clearResetConfirm();
        applyTacticPreset(presetBtn.dataset.preset);
        return;
      }
      const buyBtn = ev.target.closest('[data-buy]');
      if (buyBtn && !buyBtn.disabled) {
        clearResetConfirm();
        buyUpgrade(buyBtn.dataset.buy);
        return;
      }
      const btn = ev.target.closest('[data-action]');
      if (!btn || btn.disabled) return;
      const act = btn.dataset.action;
      if (act !== 'resetProgress') clearResetConfirm();
      if (act === 'resetProgress') {
        apiRef.audio.play('click');
        if (!hasSavedProgress()) {
          selectedLevelIdx = 0;
          setupLevel(0, 'PLAYING');
          return;
        }
        if (!bound.resetConfirmArmed) {
          bound.resetConfirmArmed = true;
          if (ui.btnResetProgress) {
            ui.btnResetProgress.textContent = '¿Confirmar reinicio?';
            ui.btnResetProgress.classList.add('is-confirm-danger');
          }
          bound.resetConfirmTimer = setTimeout(clearResetConfirm, 3500);
          return;
        }
        clearResetConfirm();
        Storage.remove(SAVE_KEY);
        save = loadSave();
        selectedLevelIdx = 0;
        syncTacticsDom();
        setupLevel(0, 'READY');
      } else if (act === 'menu') {
        apiRef.audio.play('click');
        apiRef.goToMenu();
      } else if (act === 'sound') {
        apiRef.audio.toggleMute();
      } else if (act === 'pause') {
        if (phase === 'PLAYING' || phase === 'BOSS' || phase === 'BONUS') {
          bound.prevActivePhase = phase;
          apiRef.audio.play('click');
          setPhase('PAUSED');
        } else if (phase === 'PAUSED') {
          apiRef.audio.play('click');
          setPhase(bound.prevActivePhase || 'PLAYING');
        }
      } else if (act === 'resume') {
        apiRef.audio.play('click');
        setPhase(bound.prevActivePhase || 'PLAYING');
      } else if (act === 'prevLvl') {
        apiRef.audio.play('click');
        setupLevel(selectedLevelIdx - 1, 'READY');
      } else if (act === 'nextLvl') {
        apiRef.audio.play('click');
        setupLevel(Math.min(save.unlockedLevel - 1, selectedLevelIdx + 1), 'READY');
      } else if (act === 'start' || act === 'retry') {
        apiRef.audio.play('click');
        setupLevel(selectedLevelIdx, 'PLAYING');
      } else if (act === 'bonus') {
        apiRef.audio.play('click');
        if (phase === 'VICTORY' && selectedLevelIdx < MAX_LEVEL - 1) {
          selectedLevelIdx = Math.min(MAX_LEVEL - 1, selectedLevelIdx + 1);
        }
        setupBonusStage();
      } else if (act === 'nextLevel') {
        apiRef.audio.play('click');
        if (phase === 'BONUS_END') {
          setupLevel(selectedLevelIdx, 'PLAYING');
        } else {
          setupLevel(Math.min(MAX_LEVEL - 1, selectedLevelIdx + 1), 'PLAYING');
        }
      }
    };
    rootEl.addEventListener('click', bound.click);

    // Teclado (← → / A D mover, ↑ ↓ / W S acelerar/frenar)
    bound.keydown = (ev) => {
      const k = ev.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') {
        ev.preventDefault();
        keys.left = true;
      } else if (k === 'arrowright' || k === 'd') {
        ev.preventDefault();
        keys.right = true;
      } else if (k === 'arrowup' || k === 'w') {
        ev.preventDefault();
        keys.up = true;
        syncSpeedButtons();
      } else if (k === 'arrowdown' || k === 's') {
        ev.preventDefault();
        keys.down = true;
        syncSpeedButtons();
      } else if (k === 'p' || k === 'escape') {
        if (phase === 'PLAYING' || phase === 'BOSS' || phase === 'BONUS') {
          bound.prevActivePhase = phase;
          setPhase('PAUSED');
        } else if (phase === 'PAUSED') {
          setPhase(bound.prevActivePhase || 'PLAYING');
        }
      } else if (k === 'm') {
        apiRef.audio.toggleMute();
      } else if (k === 'enter' || k === ' ') {
        if (ev.target && ev.target.closest && ev.target.closest('input, summary, button')) return;
        if (phase === 'READY') {
          ev.preventDefault();
          setupLevel(selectedLevelIdx, 'PLAYING');
        } else if (phase === 'BONUS_END') {
          ev.preventDefault();
          setupLevel(selectedLevelIdx, 'PLAYING');
        } else if (phase === 'VICTORY' && selectedLevelIdx < MAX_LEVEL - 1) {
          ev.preventDefault();
          setupLevel(selectedLevelIdx + 1, 'PLAYING');
        } else if (phase === 'DEFEAT') {
          ev.preventDefault();
          setupLevel(selectedLevelIdx, 'PLAYING');
        }
      }
    };
    bound.keyup = (ev) => {
      const k = ev.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') keys.left = false;
      else if (k === 'arrowright' || k === 'd') keys.right = false;
      else if (k === 'arrowup' || k === 'w') { keys.up = false; syncSpeedButtons(); }
      else if (k === 'arrowdown' || k === 's') { keys.down = false; syncSpeedButtons(); }
    };
    window.addEventListener('keydown', bound.keydown);
    window.addEventListener('keyup', bound.keyup);

    // Arrastre horizontal relativo + botones táctiles de velocidad (compatible móviles antiguos)
    const hasPointer = typeof window.PointerEvent !== 'undefined';
    const beginDrag = (clientX, target) => {
      const spdBtn = target && target.closest ? target.closest('[data-speed]') : null;
      if (spdBtn) {
        if (phase === 'PLAYING' || phase === 'BONUS') {
          touchSpeed = Number(spdBtn.dataset.speed) || 0;
          syncSpeedButtons();
        }
        return;
      }
      if (target && target.closest && target.closest('button, input, summary, .game-modal')) return;
      if (phase !== 'PLAYING' && phase !== 'BOSS' && phase !== 'BONUS') return;
      dragActive = true;
      dragLastX = clientX;
    };
    const moveDrag = (clientX) => {
      if (!dragActive || (phase !== 'PLAYING' && phase !== 'BOSS' && phase !== 'BONUS')) return;
      const delta = (clientX - dragLastX) / roadScale;
      dragLastX = clientX;
      const margin = Math.min(54, Math.max(24, getSquadRadius() * 0.7));
      squadX = Math.max(margin, Math.min(ROAD_W - margin, squadX + delta * 1.15));
      if (barriers.length > 0) resolveBarrierCollision();
    };
    const endDrag = () => {
      dragActive = false;
      if (touchSpeed !== 0) clearSpeedHold();
    };

    bound.pDown = (ev) => beginDrag(ev.clientX, ev.target);
    bound.pMove = (ev) => moveDrag(ev.clientX);
    bound.pUp = endDrag;
    bound.tStart = (ev) => {
      if (ev.touches && ev.touches.length) beginDrag(ev.touches[0].clientX, ev.target);
    };
    bound.tMove = (ev) => {
      if (!dragActive || !ev.touches || !ev.touches.length) return;
      ev.preventDefault();
      moveDrag(ev.touches[0].clientX);
    };

    if (hasPointer) {
      rootEl.addEventListener('pointerdown', bound.pDown);
      window.addEventListener('pointermove', bound.pMove);
      window.addEventListener('pointerup', bound.pUp);
      window.addEventListener('pointercancel', bound.pUp);
    } else {
      rootEl.addEventListener('touchstart', bound.tStart, { passive: true });
      window.addEventListener('touchmove', bound.tMove, { passive: false });
      window.addEventListener('touchend', bound.pUp);
      window.addEventListener('touchcancel', bound.pUp);
      rootEl.addEventListener('mousedown', bound.pDown);
      window.addEventListener('mousemove', bound.pMove);
      window.addEventListener('mouseup', bound.pUp);
    }

    bound.resize = handleResize;
    bound.blur = () => {
      keys.left = false;
      keys.right = false;
      keys.up = false;
      keys.down = false;
      dragActive = false;
      clearSpeedHold();
    };
    bound.visibility = () => {
      if (document.hidden) {
        bound.blur();
        if (phase === 'PLAYING' || phase === 'BOSS' || phase === 'BONUS') {
          bound.prevActivePhase = phase;
          setPhase('PAUSED');
        }
      }
    };
    window.addEventListener('resize', bound.resize);
    window.addEventListener('blur', bound.blur);
    document.addEventListener('visibilitychange', bound.visibility);

    handleResize();
    setupLevel(selectedLevelIdx, 'READY');
    lastTime = performance.now();
    rafId = requestAnimationFrame(loop);
  }

  function destroy() {
    cancelAnimationFrame(rafId);
    document.body.classList.remove('in-game');
    keys.left = false;
    keys.right = false;
    keys.up = false;
    keys.down = false;
    touchSpeed = 0;
    dragActive = false;
    if (bound.clearResetConfirm) bound.clearResetConfirm();

    if (unsubMute) {
      unsubMute();
      unsubMute = null;
    }
    if (rootEl) {
      rootEl.removeEventListener('input', bound.input);
      rootEl.removeEventListener('click', bound.click);
      rootEl.removeEventListener('pointerdown', bound.pDown);
      rootEl.removeEventListener('touchstart', bound.tStart);
      rootEl.removeEventListener('mousedown', bound.pDown);
    }
    window.removeEventListener('keydown', bound.keydown);
    window.removeEventListener('keyup', bound.keyup);
    window.removeEventListener('pointermove', bound.pMove);
    window.removeEventListener('pointerup', bound.pUp);
    window.removeEventListener('pointercancel', bound.pUp);
    window.removeEventListener('touchmove', bound.tMove);
    window.removeEventListener('touchend', bound.pUp);
    window.removeEventListener('touchcancel', bound.pUp);
    window.removeEventListener('mousemove', bound.pMove);
    window.removeEventListener('mouseup', bound.pUp);
    window.removeEventListener('resize', bound.resize);
    window.removeEventListener('blur', bound.blur);
    document.removeEventListener('visibilitychange', bound.visibility);

    if (rootEl && rootEl.parentNode) {
      rootEl.parentNode.removeChild(rootEl);
    }
    rootEl = null;
    canvas = null;
    ctx = null;
    ui = {};
  }

  return { init, destroy };
}
