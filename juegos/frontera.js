"use strict";

/* ===================================================================
   JUEGO 1: FRONTERA (Conquista de territorio 80x80 estilo clásico)
   =================================================================== */

function createFronteraGame() {
  // Configuración principal del mapa y jugabilidad
  const GRID = 80;
  const TOTAL_CELLS = GRID * GRID;
  const CELL_SIZE = 30;
  const BEVEL_H = 5;
  const BASE_SPEED = 7.9; // celdas por segundo
  const BOT_COUNT = 6;
  const BOT_RESPAWN_DELAY = 2.6; // segundos
  const BEST_KEY = 'trazo_arcade_best_frontera';
  const NAME_KEY = 'trazo_arcade_player_name';
  const COLOR_KEY = 'trazo_arcade_player_color';

  const DIRS = [
    { dx: 1, dy: 0 },  // 0: Derecha
    { dx: 0, dy: 1 },  // 1: Abajo
    { dx: -1, dy: 0 }, // 2: Izquierda
    { dx: 0, dy: -1 }  // 3: Arriba
  ];

  const PALETTES = [
    { id: 'cobalt', name: 'Cobalto', base: '#2563EB', bevel: '#1E40AF', head: '#3B82F6', headSide: '#1D4ED8', trail: 'rgba(59, 130, 246, 0.45)', glow: '#60A5FA', light: '#93C5FD' },
    { id: 'coral', name: 'Coral', base: '#EF4444', bevel: '#B91C1C', head: '#F87171', headSide: '#DC2626', trail: 'rgba(239, 68, 68, 0.45)', glow: '#FCA5A5', light: '#FECACA' },
    { id: 'emerald', name: 'Esmeralda', base: '#10B981', bevel: '#047857', head: '#34D399', headSide: '#059669', trail: 'rgba(16, 185, 129, 0.46)', glow: '#6EE7B7', light: '#A7F3D0' },
    { id: 'amber', name: 'Ámbar', base: '#F59E0B', bevel: '#B45309', head: '#FBBF24', headSide: '#D97706', trail: 'rgba(245, 158, 11, 0.48)', glow: '#FDE68A', light: '#FEF08A' },
    { id: 'rose', name: 'Magenta', base: '#DB2777', bevel: '#9D174D', head: '#EC4899', headSide: '#BE185D', trail: 'rgba(219, 39, 119, 0.44)', glow: '#F9A8D4', light: '#FBCFE8' },
    { id: 'teal', name: 'Turquesa', base: '#0891B2', bevel: '#155E75', head: '#06B6D4', headSide: '#0E7490', trail: 'rgba(6, 182, 212, 0.46)', glow: '#67E8F9', light: '#A5F3FC' },
    { id: 'violet', name: 'Índigo', base: '#7C3AED', bevel: '#5B21B6', head: '#8B5CF6', headSide: '#6D28D9', trail: 'rgba(124, 58, 237, 0.44)', glow: '#C4B5FD', light: '#DDD6FE' },
    { id: 'orange', name: 'Naranja', base: '#EA580C', bevel: '#9A3412', head: '#F97316', headSide: '#C2410C', trail: 'rgba(234, 88, 12, 0.46)', glow: '#FDBA74', light: '#FED7AA' }
  ];

  const BOT_NAMES = ['Vega', 'Nilo', 'Sora', 'Taro', 'Lira', 'Kiro', 'Duna', 'Milo', 'Alba', 'Brio', 'Ziro', 'Nora'];

  // Estado interno de la instancia
  let apiRef = null;
  let rootEl = null;
  let canvas = null;
  let ctx = null;
  let rafId = 0;
  let lastTime = 0;
  let viewW = 0;
  let viewH = 0;
  let dpr = 1;
  let unsubMute = null;

  // Minimap fuera de pantalla (se dibuja dentro del único canvas visible)
  let miniCanvas = null;
  let miniCtx = null;
  let miniDirty = true;
  let miniTimer = 0;

  // Buffers reutilizables de la cuadrícula (cero allocs por captura)
  const owner = new Uint8Array(TOTAL_CELLS);
  const trail = new Uint8Array(TOTAL_CELLS);
  const PAD = GRID + 2;
  const visited = new Uint8Array(PAD * PAD);
  const bfsQueue = new Int32Array(PAD * PAD);
  const popCells = []; // { idx, t }

  // Entidades, partículas y textos flotantes
  let entities = [];
  let player = null;
  let botNameCursor = 0;
  const particles = [];
  const floatTexts = [];
  const MAX_PARTICLES = 220;

  // Estado de la partida: 'READY' | 'PLAYING' | 'PAUSED' | 'GAME_OVER' | 'VICTORY'
  let phase = 'READY';
  let selectedColorIdx = Math.max(0, Math.min(5, Number(Storage.get(COLOR_KEY, '0')) || 0));
  let playerName = Storage.get(NAME_KEY, 'Tú') || 'Tú';
  let bestPct = parseFloat(Storage.get(BEST_KEY, '0')) || 0;
  let isNewRecord = false;
  let deathReason = '';

  // Estadísticas de la partida actual
  let stats = {
    maxArea: 0,
    kills: 0,
    capturedTotal: 0,
    bestCapture: 0,
    elapsed: 0
  };

  // Cámara y temblor sutil
  let camX = (GRID * CELL_SIZE) / 2;
  let camY = (GRID * CELL_SIZE) / 2;
  let shakeTime = 0;
  let shakeMag = 0;

  // Temporizadores de UI
  let hudTimer = 0;
  let bannerTimer = null;

  // Referencias DOM del HUD y modales
  let ui = {};

  // Control táctil / arrastre
  let pointerActive = false;
  let touchStartX = 0;
  let touchStartY = 0;
  const SWIPE_THRESHOLD = 18;

  // Handlers enlazados para limpiar en destroy()
  const boundHandlers = {};

  /* -------------------- Helpers de cuadrícula -------------------- */

  const idxOf = (x, y) => y * GRID + x;
  const inBounds = (x, y) => x >= 0 && x < GRID && y >= 0 && y < GRID;
  const formatPct = (area) => ((area / TOTAL_CELLS) * 100).toFixed(1) + '%';

  function formatTime(sec) {
    const total = Math.max(0, Math.floor(sec));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function addShake(magnitude, duration) {
    if (REDUCED_MOTION) return;
    shakeMag = Math.max(shakeMag, magnitude);
    shakeTime = Math.max(shakeTime, duration);
  }

  function showBanner(text) {
    if (!ui.banner) return;
    ui.banner.textContent = text;
    ui.banner.classList.add('is-visible');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => {
      if (ui.banner) ui.banner.classList.remove('is-visible');
    }, 1900);
  }

  function spawnParticles(worldX, worldY, color, count, speed = 150, size = 6) {
    if (REDUCED_MOTION) return;
    for (let i = 0; i < count; i++) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      particles.push({
        x: worldX,
        y: worldY,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: size * (0.65 + Math.random() * 0.7),
        color,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.28,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 9
      });
    }
  }

  function spawnFloatText(worldX, worldY, text, color = '#0F172A') {
    floatTexts.push({
      x: worldX,
      y: worldY,
      text,
      color,
      life: 0,
      maxLife: 1.05
    });
  }

  /* -------------------- Aparición y reset -------------------- */

  function findSafeSpawn(forPlayer = false) {
    const margin = 7;
    let bestX = Math.floor(GRID / 2);
    let bestY = Math.floor(GRID / 2);
    let bestScore = -1;

    const tries = forPlayer ? 36 : 45;
    for (let i = 0; i < tries; i++) {
      const cx = margin + Math.floor(Math.random() * (GRID - margin * 2));
      const cy = margin + Math.floor(Math.random() * (GRID - margin * 2));

      let minDist = 9999;
      let hitsTrail = false;

      for (let e = 0; e < entities.length; e++) {
        const other = entities[e];
        if (!other.alive) continue;
        const d = Math.hypot(other.gx - cx, other.gy - cy);
        if (d < minDist) minDist = d;
      }

      // Penalizar si hay estelas cerca del bloque 5x5
      let neutralBonus = 0;
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const id = idxOf(cx + dx, cy + dy);
          if (trail[id] !== 0) hitsTrail = true;
          if (owner[id] === 0) neutralBonus++;
        }
      }

      if (hitsTrail && minDist < 10) continue;
      // Preferir zonas algo centradas para el jugador
      const centerDist = forPlayer ? Math.hypot(cx - GRID / 2, cy - GRID / 2) * 0.35 : 0;
      const score = minDist * 3 + neutralBonus * 0.4 - centerDist;
      if (score > bestScore) {
        bestScore = score;
        bestX = cx;
        bestY = cy;
      }
    }
    return { x: bestX, y: bestY };
  }

  function pickBotPalette(usedIds) {
    for (let i = 0; i < PALETTES.length; i++) {
      if (!usedIds.has(PALETTES[i].id)) return PALETTES[i];
    }
    return PALETTES[Math.floor(Math.random() * PALETTES.length)];
  }

  function nextBotName() {
    const activeNames = new Set(entities.filter((e) => e.alive && !e.isPlayer).map((e) => e.name));
    for (let i = 0; i < BOT_NAMES.length; i++) {
      const candidate = BOT_NAMES[(botNameCursor + i) % BOT_NAMES.length];
      if (!activeNames.has(candidate)) {
        botNameCursor = (botNameCursor + i + 1) % BOT_NAMES.length;
        return candidate;
      }
    }
    return 'Bot ' + ((botNameCursor++ % 9) + 1);
  }

  function stampHomeTerritory(entity, cx, cy, radius = 2) {
    const affectedOwners = new Set();
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (!inBounds(x, y)) continue;
        const id = idxOf(x, y);
        const prev = owner[id];
        if (prev !== entity.id) {
          if (prev !== 0) affectedOwners.add(prev);
          owner[id] = entity.id;
          popCells.push({ idx: id, t: 1 });
        }
        if (trail[id] === entity.id) trail[id] = 0;
      }
    }
    recountAllAreas();
    // Comprobar si algún bot quedó sin territorio al aparecer otro
    affectedOwners.forEach((oid) => {
      const target = entities[oid - 1];
      if (target && target.alive && target.area === 0) {
        killEntity(target, null, 'Sin territorio');
      }
    });
    miniDirty = true;
  }

  function recountAllAreas() {
    for (let i = 0; i < entities.length; i++) entities[i].area = 0;
    for (let i = 0; i < TOTAL_CELLS; i++) {
      const o = owner[i];
      if (o > 0 && entities[o - 1]) entities[o - 1].area++;
    }
  }

  function spawnEntity(entity, isInitial = false) {
    const pos = entity.isPlayer && isInitial
      ? { x: Math.floor(GRID / 2), y: Math.floor(GRID / 2) }
      : findSafeSpawn(entity.isPlayer);

    entity.gx = pos.x;
    entity.gy = pos.y;
    entity.prevX = pos.x;
    entity.prevY = pos.y;
    entity.progress = 0;
    entity.dir = Math.floor(Math.random() * 4);
    entity.dirQueue = [];
    entity.trailCells = [];
    entity.alive = true;
    entity.respawnTimer = 0;
    entity.spawnShield = entity.isPlayer ? 1.2 : 0.8;

    // Parámetros de personalidad de la IA
    entity.aiState = 'HOME';
    entity.aiSteps = 0;
    entity.aiLegLen = 3 + Math.floor(Math.random() * 6);
    entity.aiTurnSign = Math.random() < 0.5 ? 1 : -1;
    entity.aiMaxTrail = 10 + Math.floor(Math.random() * 14);
    entity.aiAggro = 0.25 + Math.random() * 0.45;

    if (!entity.isPlayer && !isInitial) {
      entity.name = nextBotName();
    }

    stampHomeTerritory(entity, pos.x, pos.y, 2);
  }

  function resetArena(targetPhase = 'READY') {
    owner.fill(0);
    trail.fill(0);
    popCells.length = 0;
    particles.length = 0;
    floatTexts.length = 0;
    entities = [];
    botNameCursor = Math.floor(Math.random() * BOT_NAMES.length);

    const usedColors = new Set();
    const playerPalette = PALETTES[selectedColorIdx] || PALETTES[0];
    usedColors.add(playerPalette.id);

    player = {
      id: 1,
      isPlayer: true,
      name: playerName.trim() || 'Tú',
      palette: playerPalette,
      area: 0,
      alive: true,
      gx: 40,
      gy: 40,
      prevX: 40,
      prevY: 40,
      progress: 0,
      dir: 0,
      dirQueue: [],
      trailCells: [],
      respawnTimer: 0,
      spawnShield: 1.2
    };
    entities.push(player);

    for (let i = 0; i < BOT_COUNT; i++) {
      const pal = pickBotPalette(usedColors);
      usedColors.add(pal.id);
      entities.push({
        id: i + 2,
        isPlayer: false,
        name: nextBotName(),
        palette: pal,
        area: 0,
        alive: true,
        gx: 10,
        gy: 10,
        prevX: 10,
        prevY: 10,
        progress: 0,
        dir: i % 4,
        dirQueue: [],
        trailCells: [],
        respawnTimer: 0,
        spawnShield: 0.8
      });
    }

    // Colocar primero al jugador en el centro y luego los bots alrededor
    spawnEntity(player, true);
    for (let i = 1; i < entities.length; i++) {
      spawnEntity(entities[i], true);
    }

    camX = (player.gx + 0.5) * CELL_SIZE;
    camY = (player.gy + 0.5) * CELL_SIZE;
    shakeTime = 0;
    shakeMag = 0;

    stats = {
      maxArea: player.area,
      kills: 0,
      capturedTotal: 0,
      bestCapture: 0,
      elapsed: 0
    };
    isNewRecord = false;
    deathReason = '';
    setPhase(targetPhase);
    updateHUD(true);
    miniDirty = true;
  }

  /* -------------------- Flood Fill (Captura) -------------------- */

  /**
   * Convierte la estela en territorio propio y rellena cualquier región
   * cerrada haciendo BFS desde el borde exterior acolchado (0,0).
   */
  function captureTerritory(entity) {
    const eid = entity.id;
    const trailLen = entity.trailCells.length;
    if (trailLen === 0) return;

    let gained = 0;
    let stolen = 0;
    const newlyCaptured = [];

    // 1. Convertir la estela en territorio sólido
    for (let i = 0; i < trailLen; i++) {
      const cid = entity.trailCells[i];
      if (trail[cid] === eid) trail[cid] = 0;
      const prev = owner[cid];
      if (prev !== eid) {
        if (prev !== 0) stolen++;
        owner[cid] = eid;
        gained++;
        newlyCaptured.push(cid);
      }
    }
    entity.trailCells.length = 0;

    // 2. Flood fill 4-direcciones desde el marco exterior (PAD x PAD)
    visited.fill(0);
    let head = 0;
    let tail = 0;
    visited[0] = 1;
    bfsQueue[tail++] = 0;

    while (head < tail) {
      const p = bfsQueue[head++];
      const px = p % PAD;
      const py = (p - px) / PAD;

      // Derecha
      if (px + 1 < PAD) {
        const np = p + 1;
        if (!visited[np]) {
          const gx = px; // (px + 1) - 1
          const gy = py - 1;
          if (gx < 0 || gx >= GRID || gy < 0 || gy >= GRID || owner[gy * GRID + gx] !== eid) {
            visited[np] = 1;
            bfsQueue[tail++] = np;
          }
        }
      }
      // Izquierda
      if (px - 1 >= 0) {
        const np = p - 1;
        if (!visited[np]) {
          const gx = px - 2;
          const gy = py - 1;
          if (gx < 0 || gx >= GRID || gy < 0 || gy >= GRID || owner[gy * GRID + gx] !== eid) {
            visited[np] = 1;
            bfsQueue[tail++] = np;
          }
        }
      }
      // Abajo
      if (py + 1 < PAD) {
        const np = p + PAD;
        if (!visited[np]) {
          const gx = px - 1;
          const gy = py;
          if (gx < 0 || gx >= GRID || gy < 0 || gy >= GRID || owner[gy * GRID + gx] !== eid) {
            visited[np] = 1;
            bfsQueue[tail++] = np;
          }
        }
      }
      // Arriba
      if (py - 1 >= 0) {
        const np = p - PAD;
        if (!visited[np]) {
          const gx = px - 1;
          const gy = py - 2;
          if (gx < 0 || gx >= GRID || gy < 0 || gy >= GRID || owner[gy * GRID + gx] !== eid) {
            visited[np] = 1;
            bfsQueue[tail++] = np;
          }
        }
      }
    }

    // 3. Toda celda interior no visitada queda encerrada -> pasa a ser del jugador
    for (let y = 0; y < GRID; y++) {
      const rowOffset = y * GRID;
      const padRow = (y + 1) * PAD + 1;
      for (let x = 0; x < GRID; x++) {
        if (visited[padRow + x] === 0) {
          const cid = rowOffset + x;
          if (owner[cid] !== eid) {
            if (owner[cid] !== 0) stolen++;
            owner[cid] = eid;
            gained++;
            newlyCaptured.push(cid);
          }
        }
      }
    }

    // 4. Animación pop + partículas contenidas para mantener 60 FPS
    const popLimit = Math.min(newlyCaptured.length, 320);
    const popStep = Math.max(1, Math.floor(newlyCaptured.length / popLimit));
    for (let i = 0; i < newlyCaptured.length; i += popStep) {
      popCells.push({ idx: newlyCaptured[i], t: 1 });
    }

    recountAllAreas();
    miniDirty = true;

    // Verificar si algún rival perdió todo su territorio al ser rodeado
    for (let i = 0; i < entities.length; i++) {
      const other = entities[i];
      if (other.id !== eid && other.alive && other.area === 0) {
        killEntity(other, entity, entity.isPlayer ? 'Territorio engullido' : `Engullido por ${entity.name}`);
      }
    }

    // Efectos audiovisuales y estadísticas
    if (gained > 0) {
      const particleBudget = entity.isPlayer ? Math.min(40, 6 + Math.floor(gained * 0.45)) : Math.min(10, Math.floor(gained * 0.15));
      const px = (entity.gx + 0.5) * CELL_SIZE;
      const py = (entity.gy + 0.5) * CELL_SIZE;

      // Solo emitir partículas si está cerca de la cámara
      if (Math.abs(px - camX) < viewW * 0.7 && Math.abs(py - camY) < viewH * 0.7) {
        for (let k = 0; k < particleBudget; k++) {
          const sampleIdx = newlyCaptured[Math.floor(Math.random() * newlyCaptured.length)];
          const sx = ((sampleIdx % GRID) + 0.5) * CELL_SIZE;
          const sy = (Math.floor(sampleIdx / GRID) + 0.5) * CELL_SIZE;
          spawnParticles(sx, sy, entity.palette.head, 1, 95, 5.5);
        }
      }

      if (entity.isPlayer) {
        stats.capturedTotal += gained;
        if (gained > stats.bestCapture) stats.bestCapture = gained;
        if (player.area > stats.maxArea) stats.maxArea = player.area;

        const curPct = (player.area / TOTAL_CELLS) * 100;
        if (curPct > bestPct) {
          bestPct = curPct;
          isNewRecord = true;
          Storage.set(BEST_KEY, bestPct.toFixed(1));
        }

        apiRef.audio.play('capture', gained);
        const label = stolen >= 8 ? `+${gained} (${stolen} robadas)` : `+${gained}`;
        spawnFloatText(px, py - 18, label, entity.palette.bevel);

        if (gained >= 80) {
          addShake(4.5, 0.18);
          showBanner(`Gran captura · +${gained} celdas`);
        }

        if (player.area >= TOTAL_CELLS) {
          apiRef.audio.play('victory');
          setPhase('VICTORY');
        }
      }
    }
  }

  /* -------------------- Eliminación -------------------- */

  function killEntity(victim, killer, reason) {
    if (!victim.alive) return;
    victim.alive = false;
    victim.respawnTimer = BOT_RESPAWN_DELAY;

    const vx = (victim.gx + 0.5) * CELL_SIZE;
    const vy = (victim.gy + 0.5) * CELL_SIZE;

    // Explosión de partículas en la cabeza y a lo largo de la estela
    if (Math.abs(vx - camX) < viewW * 0.85 && Math.abs(vy - camY) < viewH * 0.85) {
      spawnParticles(vx, vy, victim.palette.base, 28, 230, 7.5);
      spawnParticles(vx, vy, victim.palette.light, 12, 160, 5);
    }

    const trailSample = Math.max(1, Math.floor(victim.trailCells.length / 18));
    for (let i = 0; i < victim.trailCells.length; i++) {
      const cid = victim.trailCells[i];
      if (trail[cid] === victim.id) trail[cid] = 0;
      if (i % trailSample === 0) {
        const tx = ((cid % GRID) + 0.5) * CELL_SIZE;
        const ty = (Math.floor(cid / GRID) + 0.5) * CELL_SIZE;
        if (Math.abs(tx - camX) < viewW * 0.7 && Math.abs(ty - camY) < viewH * 0.7) {
          spawnParticles(tx, ty, victim.palette.head, 2, 110, 5);
        }
      }
    }
    victim.trailCells.length = 0;

    // Limpiar todo su territorio
    for (let i = 0; i < TOTAL_CELLS; i++) {
      if (owner[i] === victim.id) owner[i] = 0;
      if (trail[i] === victim.id) trail[i] = 0;
    }
    victim.area = 0;
    miniDirty = true;

    // Premio y feedback si el jugador eliminó a un rival
    if (killer && killer.isPlayer && !victim.isPlayer) {
      stats.kills++;
      apiRef.audio.play('kill');
      addShake(6, 0.22);
      spawnFloatText(vx, vy - 22, `¡${victim.name} fuera!`, '#0F172A');
      showBanner(`Eliminaste a ${victim.name}`);
    }

    if (victim.isPlayer) {
      deathReason = reason || 'Has sido eliminado';
      apiRef.audio.play('death');
      addShake(10, 0.34);
      const maxPct = (stats.maxArea / TOTAL_CELLS) * 100;
      if (maxPct > bestPct) {
        bestPct = maxPct;
        isNewRecord = true;
        Storage.set(BEST_KEY, bestPct.toFixed(1));
      }
      setPhase('GAME_OVER');
    }
  }

  /* -------------------- Inteligencia Artificial de Bots -------------------- */

  function isSafeCellForBot(bot, x, y) {
    if (!inBounds(x, y)) return false;
    const cid = idxOf(x, y);
    if (trail[cid] === bot.id) return false; // nunca cortar la propia estela si hay alternativa
    if (phase === 'READY' && owner[cid] === 1) return false; // respetar base del jugador antes de iniciar
    return true;
  }

  function findNearestHomeCell(bot) {
    let bestDist = 9999;
    let bx = bot.gx;
    let by = bot.gy;
    const eid = bot.id;
    // Búsqueda radial rápida antes de escaneo completo
    const maxR = 16;
    for (let r = 1; r <= maxR; r++) {
      let found = false;
      const minX = Math.max(0, bot.gx - r);
      const maxX = Math.min(GRID - 1, bot.gx + r);
      const minY = Math.max(0, bot.gy - r);
      const maxY = Math.min(GRID - 1, bot.gy + r);
      for (let x = minX; x <= maxX; x++) {
        if (owner[idxOf(x, minY)] === eid) {
          const d = Math.abs(x - bot.gx) + Math.abs(minY - bot.gy);
          if (d < bestDist) { bestDist = d; bx = x; by = minY; found = true; }
        }
        if (owner[idxOf(x, maxY)] === eid) {
          const d = Math.abs(x - bot.gx) + Math.abs(maxY - bot.gy);
          if (d < bestDist) { bestDist = d; bx = x; by = maxY; found = true; }
        }
      }
      for (let y = minY + 1; y < maxY; y++) {
        if (owner[idxOf(minX, y)] === eid) {
          const d = Math.abs(minX - bot.gx) + Math.abs(y - bot.gy);
          if (d < bestDist) { bestDist = d; bx = minX; by = y; found = true; }
        }
        if (owner[idxOf(maxX, y)] === eid) {
          const d = Math.abs(maxX - bot.gx) + Math.abs(y - bot.gy);
          if (d < bestDist) { bestDist = d; bx = maxX; by = y; found = true; }
        }
      }
      if (found) return { x: bx, y: by };
    }
    // Fallback por si está muy lejos
    for (let y = 0; y < GRID; y += 2) {
      for (let x = 0; x < GRID; x += 2) {
        if (owner[y * GRID + x] === eid) {
          const d = Math.abs(x - bot.gx) + Math.abs(y - bot.gy);
          if (d < bestDist) { bestDist = d; bx = x; by = y; }
        }
      }
    }
    return { x: bx, y: by };
  }

  function chooseBotDirection(bot) {
    const opposite = (bot.dir + 2) % 4;
    const validDirs = [];

    for (let d = 0; d < 4; d++) {
      if (d === opposite) continue;
      const nx = bot.gx + DIRS[d].dx;
      const ny = bot.gy + DIRS[d].dy;
      if (isSafeCellForBot(bot, nx, ny)) validDirs.push(d);
    }

    if (validDirs.length === 0) return bot.dir;

    const onHome = owner[idxOf(bot.gx, bot.gy)] === bot.id;

    // Oportunismo: si hay una estela rival justo al lado, córtala
    for (let i = 0; i < validDirs.length; i++) {
      const d = validDirs[i];
      const nx = bot.gx + DIRS[d].dx;
      const ny = bot.gy + DIRS[d].dy;
      const t = trail[idxOf(nx, ny)];
      if (t !== 0 && t !== bot.id) {
        // No matar al jugador mientras espera en la pantalla de inicio rápido
        if (t === 1 && phase === 'READY') continue;
        if (Math.random() < 0.72 + bot.aiAggro * 0.25) return d;
      }
    }

    // Si está fuera y un rival se acerca a su estela, volver rápido a casa
    let threatNear = false;
    if (!onHome && bot.trailCells.length >= 4) {
      for (let i = 0; i < entities.length; i++) {
        const other = entities[i];
        if (!other.alive || other.id === bot.id) continue;
        if (other.isPlayer && phase === 'READY') continue;
        if (Math.hypot(other.gx - bot.gx, other.gy - bot.gy) < 6) {
          threatNear = true;
          break;
        }
      }
    }

    if (onHome) {
      bot.aiState = 'OUT';
      bot.aiSteps = 0;
      bot.aiLegLen = 2 + Math.floor(Math.random() * 5);
      bot.aiTurnSign = Math.random() < 0.5 ? 1 : -1;
      bot.aiMaxTrail = 8 + Math.floor(Math.random() * 14);
      // Salir hacia una celda vecina que no sea suya o mantener dirección
      const exitDirs = validDirs.filter((d) => {
        const nx = bot.gx + DIRS[d].dx;
        const ny = bot.gy + DIRS[d].dy;
        return nx > 3 && nx < GRID - 4 && ny > 3 && ny < GRID - 4;
      });
      const pool = exitDirs.length ? exitDirs : validDirs;
      if (pool.includes(bot.dir) && Math.random() < 0.72) return bot.dir;
      return pool[Math.floor(Math.random() * pool.length)];
    }

    // Fuera de casa
    bot.aiSteps++;
    if (threatNear || bot.trailCells.length >= bot.aiMaxTrail) {
      bot.aiState = 'RETURN';
    }

    // Evaluar si alguna dirección regresa de inmediato a territorio propio
    if (bot.trailCells.length >= 3 && (bot.aiState === 'RETURN' || Math.random() < 0.45)) {
      for (let i = 0; i < validDirs.length; i++) {
        const d = validDirs[i];
        if (owner[idxOf(bot.gx + DIRS[d].dx, bot.gy + DIRS[d].dy)] === bot.id) {
          return d;
        }
      }
    }

    if (bot.aiState === 'RETURN') {
      const target = findNearestHomeCell(bot);
      let bestDir = validDirs[0];
      let bestScore = Infinity;
      for (let i = 0; i < validDirs.length; i++) {
        const d = validDirs[i];
        const nx = bot.gx + DIRS[d].dx;
        const ny = bot.gy + DIRS[d].dy;
        const dist = Math.abs(nx - target.x) + Math.abs(ny - target.y);
        // Pequeña mirada adelante para no encerrarse
        let exits = 0;
        for (let k = 0; k < 4; k++) {
          if (isSafeCellForBot(bot, nx + DIRS[k].dx, ny + DIRS[k].dy)) exits++;
        }
        const score = dist - exits * 0.45;
        if (score < bestScore) {
          bestScore = score;
          bestDir = d;
        }
      }
      return bestDir;
    }

    // Modo OUT / TURN: trazar bucles rectangulares limpios
    const nearWall = bot.gx <= 3 || bot.gx >= GRID - 4 || bot.gy <= 3 || bot.gy >= GRID - 4;
    if (bot.aiSteps >= bot.aiLegLen || nearWall || !validDirs.includes(bot.dir)) {
      const preferredTurn = (bot.dir + bot.aiTurnSign + 4) % 4;
      bot.aiSteps = 0;
      bot.aiLegLen = 2 + Math.floor(Math.random() * 5);
      if (bot.aiState === 'OUT') {
        bot.aiState = 'TURN';
      } else {
        bot.aiState = 'RETURN';
      }
      if (validDirs.includes(preferredTurn)) return preferredTurn;
      return validDirs[Math.floor(Math.random() * validDirs.length)];
    }

    return bot.dir;
  }

  /* -------------------- Avance de una celda -------------------- */

  function stepEntity(entity) {
    if (!entity.alive) return;

    // Elegir siguiente dirección
    if (entity.isPlayer) {
      if (entity.dirQueue.length > 0) {
        const next = entity.dirQueue.shift();
        if ((next + 2) % 4 !== entity.dir) {
          entity.dir = next;
          apiRef.audio.play('turn');
        }
      }
    } else {
      entity.dir = chooseBotDirection(entity);
    }

    const d = DIRS[entity.dir];
    const nx = entity.gx + d.dx;
    const ny = entity.gy + d.dy;

    // 1. Choque contra los bordes del mapa
    if (!inBounds(nx, ny)) {
      killEntity(entity, null, 'Chocaste contra el borde del mapa');
      return;
    }

    entity.prevX = entity.gx;
    entity.prevY = entity.gy;
    entity.gx = nx;
    entity.gy = ny;

    const cid = idxOf(nx, ny);

    // 2. Comprobar cruce de estela
    const hitTrailOwner = trail[cid];
    if (hitTrailOwner !== 0) {
      if (hitTrailOwner === entity.id) {
        killEntity(entity, null, 'Cruzaste tu propia estela');
        return;
      } else {
        const victim = entities[hitTrailOwner - 1];
        if (victim && victim.alive) {
          killEntity(victim, entity, `${entity.name} cortó tu estela`);
        }
      }
    }

    // 3. Comprobar colisión frontal cabeza contra cabeza
    for (let i = 0; i < entities.length; i++) {
      const other = entities[i];
      if (!other.alive || other.id === entity.id) continue;
      if (other.gx === nx && other.gy === ny) {
        if (other.isPlayer && phase === 'READY') continue;
        const entityHome = owner[cid] === entity.id;
        const otherHome = owner[cid] === other.id;
        if (entityHome && !otherHome) {
          killEntity(other, entity, `Choque con ${entity.name}`);
        } else if (otherHome && !entityHome) {
          killEntity(entity, other, `Choque en territorio de ${other.name}`);
          return;
        } else if (entity.area >= other.area) {
          killEntity(other, entity, `Choque frontal con ${entity.name}`);
        } else {
          killEntity(entity, other, `Choque frontal con ${other.name}`);
          return;
        }
      }
    }

    // 4. ¿Volvió a casa o sigue dejando estela?
    if (owner[cid] === entity.id) {
      if (entity.trailCells.length > 0) {
        captureTerritory(entity);
      }
    } else {
      trail[cid] = entity.id;
      entity.trailCells.push(cid);
    }
  }

  /* -------------------- Entrada del jugador -------------------- */

  function queuePlayerDir(newDir) {
    if (phase === 'READY') {
      startPlay(newDir);
      return;
    }
    if (phase !== 'PLAYING' || !player || !player.alive) return;

    const lastPlanned = player.dirQueue.length > 0
      ? player.dirQueue[player.dirQueue.length - 1]
      : player.dir;

    if (newDir === lastPlanned) return; // misma dirección
    if ((newDir + 2) % 4 === lastPlanned) return; // prohibido giro de 180°

    if (player.dirQueue.length < 2) {
      player.dirQueue.push(newDir);
    } else {
      player.dirQueue[1] = newDir;
    }
  }

  function startPlay(initialDir = null) {
    if (ui.nameInput) {
      const clean = ui.nameInput.value.trim().slice(0, 14) || 'Tú';
      playerName = clean;
      player.name = clean;
      Storage.set(NAME_KEY, clean);
    }
    if (initialDir !== null) {
      player.dir = initialDir;
      player.dirQueue = [];
    }
    apiRef.audio.play('click');
    setPhase('PLAYING');
    updateHUD(true);
  }

  /* -------------------- Ciclo Update (física fija visual suave) -------------------- */

  function update(dt) {
    if (phase === 'PAUSED') return;

    if (phase === 'PLAYING') {
      stats.elapsed += dt;
    }

    // Actualizar entidades (en READY los bots se mueven de fondo para dar vida a la arena)
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (!e.alive) {
        if (!e.isPlayer) {
          e.respawnTimer -= dt;
          if (e.respawnTimer <= 0) spawnEntity(e, false);
        }
        continue;
      }

      if (e.spawnShield > 0) e.spawnShield = Math.max(0, e.spawnShield - dt);
      if (e.isPlayer && phase !== 'PLAYING') continue;

      const speed = e.isPlayer ? BASE_SPEED : BASE_SPEED * 0.94;
      e.progress += speed * dt;
      while (e.progress >= 1 && e.alive) {
        e.progress -= 1;
        stepEntity(e);
      }
    }

    // Cámara con seguimiento suavizado exponencial
    if (player) {
      const interpX = player.alive
        ? player.prevX + (player.gx - player.prevX) * player.progress
        : player.gx;
      const interpY = player.alive
        ? player.prevY + (player.gy - player.prevY) * player.progress
        : player.gy;
      const targetX = (interpX + 0.5) * CELL_SIZE;
      const targetY = (interpY + 0.5) * CELL_SIZE;
      const smooth = 1 - Math.exp(-10 * dt);
      camX += (targetX - camX) * smooth;
      camY += (targetY - camY) * smooth;
    }

    // Temblor sutil
    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - dt);
      if (shakeTime === 0) shakeMag = 0;
    }

    // Decaimiento de animación pop en celdas recién capturadas
    for (let i = popCells.length - 1; i >= 0; i--) {
      popCells[i].t -= dt * 3.6;
      if (popCells[i].t <= 0) {
        popCells[i] = popCells[popCells.length - 1];
        popCells.pop();
      }
    }

    // Partículas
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
      p.vx *= Math.exp(-4.5 * dt);
      p.vy *= Math.exp(-4.5 * dt);
      p.rot += p.vrot * dt;
    }

    // Textos flotantes
    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const f = floatTexts[i];
      f.life += dt;
      f.y -= 36 * dt;
      if (f.life >= f.maxLife) {
        floatTexts.splice(i, 1);
      }
    }

    // Refrescar HUD y minimapa a ritmo eficiente
    hudTimer += dt;
    if (hudTimer >= 0.16) {
      hudTimer = 0;
      updateHUD(false);
    }
    miniTimer += dt;
    if (miniDirty && miniTimer >= 0.18) {
      miniTimer = 0;
      rebuildMinimapBuffer();
    }
  }

  /* -------------------- Renderizado en un único <canvas> -------------------- */

  function rebuildMinimapBuffer() {
    if (!miniCtx) return;
    miniCtx.fillStyle = '#E8EEF5';
    miniCtx.fillRect(0, 0, GRID, GRID);
    for (let y = 0; y < GRID; y++) {
      const row = y * GRID;
      for (let x = 0; x < GRID; x++) {
        const o = owner[row + x];
        if (o > 0) {
          miniCtx.fillStyle = entities[o - 1].palette.base;
          miniCtx.fillRect(x, y, 1, 1);
        }
      }
    }
    miniDirty = false;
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

  function render(nowMs) {
    const worldSize = GRID * CELL_SIZE;

    // Desplazamiento de cámara + temblor
    let sx = 0;
    let sy = 0;
    if (shakeTime > 0) {
      const damp = Math.min(1, shakeTime * 5);
      sx = (Math.random() - 0.5) * 2 * shakeMag * damp;
      sy = (Math.random() - 0.5) * 2 * shakeMag * damp;
    }
    const offsetX = Math.round(viewW / 2 - camX + sx);
    const offsetY = Math.round(viewH / 2 - camY + sy);

    // 1. Fondo exterior fuera del mapa
    ctx.fillStyle = '#D7E0EB';
    ctx.fillRect(0, 0, viewW, viewH);

    ctx.save();
    ctx.translate(offsetX, offsetY);

    // 2. Superficie de la arena y sombra de borde
    ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
    ctx.fillRect(6, 10, worldSize, worldSize);

    ctx.fillStyle = '#F6F8FB';
    ctx.fillRect(0, 0, worldSize, worldSize);

    // Rango visible (viewport culling estricto para 60 FPS)
    const minX = Math.max(0, Math.floor((camX - viewW / 2) / CELL_SIZE) - 1);
    const maxX = Math.min(GRID - 1, Math.ceil((camX + viewW / 2) / CELL_SIZE) + 1);
    const minY = Math.max(0, Math.floor((camY - viewH / 2) / CELL_SIZE) - 1);
    const maxY = Math.min(GRID - 1, Math.ceil((camY + viewH / 2) / CELL_SIZE) + 1);

    // 3. Líneas de cuadrícula sutiles
    ctx.strokeStyle = '#E5EBF2';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = minX; x <= maxX + 1; x++) {
      const px = x * CELL_SIZE + 0.5;
      ctx.moveTo(px, minY * CELL_SIZE);
      ctx.lineTo(px, (maxY + 1) * CELL_SIZE);
    }
    for (let y = minY; y <= maxY + 1; y++) {
      const py = y * CELL_SIZE + 0.5;
      ctx.moveTo(minX * CELL_SIZE, py);
      ctx.lineTo((maxX + 1) * CELL_SIZE, py);
    }
    ctx.stroke();

    // 4. Territorios (primero biseles 2.5D inferiores, luego caras superiores)
    for (let y = minY; y <= maxY; y++) {
      const row = y * GRID;
      const py = y * CELL_SIZE;
      for (let x = minX; x <= maxX; x++) {
        const o = owner[row + x];
        if (o === 0) continue;
        const belowSame = y + 1 < GRID && owner[row + GRID + x] === o;
        if (!belowSame) {
          ctx.fillStyle = entities[o - 1].palette.bevel;
          ctx.fillRect(x * CELL_SIZE, py + CELL_SIZE, CELL_SIZE + 0.4, BEVEL_H);
        }
      }
    }

    for (let y = minY; y <= maxY; y++) {
      const row = y * GRID;
      const py = y * CELL_SIZE;
      let runOwner = 0;
      let runStart = minX;

      // Agrupar tramos horizontales del mismo color (reduce llamadas fillRect)
      for (let x = minX; x <= maxX + 1; x++) {
        const o = x <= maxX ? owner[row + x] : 0;
        if (o !== runOwner) {
          if (runOwner !== 0) {
            ctx.fillStyle = entities[runOwner - 1].palette.base;
            ctx.fillRect(
              runStart * CELL_SIZE,
              py,
              (x - runStart) * CELL_SIZE + 0.4,
              CELL_SIZE + 0.4
            );
          }
          runOwner = o;
          runStart = x;
        }
      }
    }

    // 5. Destello suave en celdas recién capturadas
    if (popCells.length > 0) {
      for (let i = 0; i < popCells.length; i++) {
        const pc = popCells[i];
        const cx = pc.idx % GRID;
        const cy = (pc.idx - cx) / GRID;
        if (cx < minX || cx > maxX || cy < minY || cy > maxY) continue;
        ctx.fillStyle = `rgba(255, 255, 255, ${(pc.t * 0.42).toFixed(3)})`;
        ctx.fillRect(cx * CELL_SIZE, cy * CELL_SIZE, CELL_SIZE, CELL_SIZE);
      }
    }

    // 6. Marco exterior de la arena (aviso claro de peligro)
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 4;
    ctx.strokeRect(-2, -2, worldSize + 4, worldSize + 4);

    // 7. Estelas activas con brillo sutil (un path por entidad para 60 FPS)
    const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.008);
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (!e.alive || e.trailCells.length === 0) continue;

      const pad = 4;
      const seg = CELL_SIZE - pad * 2;
      const headX = e.prevX + (e.gx - e.prevX) * e.progress;
      const headY = e.prevY + (e.gy - e.prevY) * e.progress;

      ctx.save();
      ctx.fillStyle = e.palette.trail;
      ctx.shadowColor = e.palette.glow;
      ctx.shadowBlur = 10 + pulse * 6;

      ctx.beginPath();
      for (let k = 0; k < e.trailCells.length; k++) {
        const cid = e.trailCells[k];
        const tx = cid % GRID;
        const ty = (cid - tx) / GRID;
        if (tx < minX - 1 || tx > maxX + 1 || ty < minY - 1 || ty > maxY + 1) continue;
        // No sobresalir delante de la cabeza en la última celda
        if (k === e.trailCells.length - 1 && tx === e.gx && ty === e.gy) continue;
        ctx.rect(tx * CELL_SIZE + 1, ty * CELL_SIZE + 1, CELL_SIZE - 2, CELL_SIZE - 2);
      }
      // Tramo interpolado continuo entre prev y cabeza
      const minSegX = Math.min(e.prevX, headX) * CELL_SIZE + 1;
      const minSegY = Math.min(e.prevY, headY) * CELL_SIZE + 1;
      const segW = Math.abs(headX - e.prevX) * CELL_SIZE + CELL_SIZE - 2;
      const segH = Math.abs(headY - e.prevY) * CELL_SIZE + CELL_SIZE - 2;
      ctx.rect(minSegX, minSegY, segW, segH);
      ctx.fill();

      // Núcleo luminoso interior de la estela
      ctx.shadowBlur = 0;
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.24 + pulse * 0.14).toFixed(3)})`;
      for (let k = 0; k < e.trailCells.length - 1; k++) {
        const cid = e.trailCells[k];
        const tx = cid % GRID;
        const ty = (cid - tx) / GRID;
        if (tx < minX || tx > maxX || ty < minY || ty > maxY) continue;
        ctx.fillRect(tx * CELL_SIZE + pad + 3, ty * CELL_SIZE + pad + 3, seg - 6, seg - 6);
      }
      ctx.restore();
    }

    // 8. Partículas
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const alpha = 1 - p.life / p.maxLife;
      const sz = p.size * (0.45 + 0.55 * alpha);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    }

    // 9. Identificar líder actual para dibujar pequeña corona
    let leaderId = -1;
    let leaderArea = 0;
    for (let i = 0; i < entities.length; i++) {
      if (entities[i].alive && entities[i].area > leaderArea) {
        leaderArea = entities[i].area;
        leaderId = entities[i].id;
      }
    }

    // 10. Cabezas de jugador y bots (cubos 2.5D con ojos direccionales)
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (!e.alive) continue;

      const ix = e.prevX + (e.gx - e.prevX) * e.progress;
      const iy = e.prevY + (e.gy - e.prevY) * e.progress;
      if (ix < minX - 2 || ix > maxX + 2 || iy < minY - 2 || iy > maxY + 2) continue;

      const size = CELL_SIZE + 4;
      const px = ix * CELL_SIZE - 2;
      const py = iy * CELL_SIZE - 5;

      // Sombra suave bajo el bloque
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      drawRoundedRect(ctx, px + 1, py + 9, size, size - 2, 7);
      ctx.fill();

      // Lateral inferior (profundidad 3D)
      ctx.fillStyle = e.palette.headSide;
      drawRoundedRect(ctx, px, py + 5, size, size, 7);
      ctx.fill();

      // Cara superior
      ctx.fillStyle = e.palette.head;
      drawRoundedRect(ctx, px, py, size, size, 7);
      ctx.fill();

      // Borde superior sutil de luz
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, px + 0.75, py + 0.75, size - 1.5, size - 1.5, 6.5);
      ctx.stroke();

      // Pequeño indicador direccional (dos ojos limpios)
      const dirVec = DIRS[e.dir];
      const cx = px + size / 2 + dirVec.dx * 5;
      const cy = py + size / 2 + dirVec.dy * 5;
      const perpX = -dirVec.dy * 4.5;
      const perpY = dirVec.dx * 4.5;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cx + perpX, cy + perpY, 2.8, 0, Math.PI * 2);
      ctx.arc(cx - perpX, cy - perpY, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(cx + perpX + dirVec.dx * 0.9, cy + perpY + dirVec.dy * 0.9, 1.35, 0, Math.PI * 2);
      ctx.arc(cx - perpX + dirVec.dx * 0.9, cy - perpY + dirVec.dy * 0.9, 1.35, 0, Math.PI * 2);
      ctx.fill();

      // Corona geométrica para el líder #1
      if (e.id === leaderId && leaderArea > 25) {
        const kx = px + size / 2;
        const ky = py - 8;
        ctx.fillStyle = '#F59E0B';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(kx - 7, ky + 4);
        ctx.lineTo(kx - 7, ky - 3);
        ctx.lineTo(kx - 2.5, ky + 0.5);
        ctx.lineTo(kx, ky - 5);
        ctx.lineTo(kx + 2.5, ky + 0.5);
        ctx.lineTo(kx + 7, ky - 3);
        ctx.lineTo(kx + 7, ky + 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Nombre discreto encima (para bots y jugador)
      const labelY = e.id === leaderId && leaderArea > 25 ? py - 16 : py - 9;
      ctx.font = e.isPlayer ? '700 11.5px system-ui, sans-serif' : '600 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.strokeText(e.name, px + size / 2, labelY);
      ctx.fillStyle = '#0F172A';
      ctx.fillText(e.name, px + size / 2, labelY);
    }

    // 11. Textos flotantes de captura / baja
    for (let i = 0; i < floatTexts.length; i++) {
      const f = floatTexts[i];
      const alpha = Math.max(0, 1 - Math.pow(f.life / f.maxLife, 1.6));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '700 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }

    ctx.restore();

    // 12. Minimapa integrado dentro del mismo canvas (esquina inferior izquierda)
    drawMinimap();
  }

  function drawMinimap() {
    if (!miniCanvas || phase === 'GAME_OVER' || phase === 'VICTORY') return;
    const isMobile = viewW < 640;
    const size = isMobile ? 84 : 118;
    const pad = isMobile ? 10 : 14;
    const x = pad;
    const y = viewH - size - pad;

    ctx.save();
    // Sombra y marco redondeado
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    drawRoundedRect(ctx, x - 4, y - 4, size + 8, size + 8, 12);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.1)';
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, x - 4, y - 4, size + 8, size + 8, 12);
    ctx.stroke();

    // Imagen del territorio
    drawRoundedRect(ctx, x, y, size, size, 8);
    ctx.clip();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(miniCanvas, x, y, size, size);

    // Puntos de posición de bots y jugador
    const scale = size / GRID;
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (!e.alive) continue;
      const mx = x + (e.gx + 0.5) * scale;
      const my = y + (e.gy + 0.5) * scale;
      if (e.isPlayer) {
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(mx, my, 4.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(mx, my, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = e.palette.bevel;
        ctx.beginPath();
        ctx.arc(mx, my, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /* -------------------- Bucle principal (60 FPS) -------------------- */

  function loop(now) {
    rafId = requestAnimationFrame(loop);
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(0.05, Math.max(0, rawDt)); // evitar saltos al cambiar de pestaña
    update(dt);
    render(now);
  }

  /* -------------------- Actualización de HUD y fases -------------------- */

  function updateHUD(forceRank = false) {
    if (!player || !ui.pct) return;
    ui.pct.textContent = formatPct(player.area);
    ui.best.textContent = `Mejor: ${bestPct.toFixed(1)}%`;
    ui.kills.textContent = `Bajas: ${stats.kills}`;

    // Ordenar ranking vivo
    const sorted = entities
      .filter((e) => e.alive || e.isPlayer)
      .slice()
      .sort((a, b) => b.area - a.area);

    const top = sorted.slice(0, 5);
    const playerRank = sorted.findIndex((e) => e.isPlayer) + 1;
    const rows = [];

    for (let i = 0; i < top.length; i++) {
      const e = top[i];
      const cls = `rank-row${e.isPlayer ? ' is-player' : ''}${i >= 3 && !e.isPlayer ? ' mobile-extra' : ''}`;
      rows.push(
        `<li class="${cls}">` +
          `<span class="rank-pos tabular">${i + 1}</span>` +
          `<span class="rank-swatch" style="background:${e.palette.base}"></span>` +
          `<span class="rank-name">${escapeHtml(e.name)}</span>` +
          `<span class="rank-val tabular">${formatPct(e.area)}</span>` +
        `</li>`
      );
    }

    if (playerRank > 5 && player.alive) {
      rows.push(
        `<li class="rank-row is-player">` +
          `<span class="rank-pos tabular">${playerRank}</span>` +
          `<span class="rank-swatch" style="background:${player.palette.base}"></span>` +
          `<span class="rank-name">${escapeHtml(player.name)}</span>` +
          `<span class="rank-val tabular">${formatPct(player.area)}</span>` +
        `</li>`
      );
    }

    const html = rows.join('');
    if (forceRank || ui.rankList._lastHtml !== html) {
      ui.rankList.innerHTML = html;
      ui.rankList._lastHtml = html;
    }
  }

  function syncSoundBtn() {
    if (!ui.soundBtn) return;
    const muted = apiRef.audio.isMuted();
    ui.soundBtn.innerHTML = muted ? ICONS.soundOff : ICONS.soundOn;
    ui.soundBtn.setAttribute('aria-label', muted ? 'Activar sonido' : 'Silenciar sonido');
    ui.soundBtn.title = muted ? 'Activar sonido (M)' : 'Silenciar sonido (M)';
  }

  function setPhase(nextPhase) {
    phase = nextPhase;

    ui.readyModal.classList.toggle('is-open', phase === 'READY');
    ui.pauseModal.classList.toggle('is-open', phase === 'PAUSED');
    ui.overModal.classList.toggle('is-open', phase === 'GAME_OVER' || phase === 'VICTORY');
    ui.hint.classList.toggle('is-hidden', phase !== 'PLAYING');

    if (ui.pauseBtn) {
      ui.pauseBtn.innerHTML = phase === 'PAUSED' ? ICONS.play : ICONS.pause;
      ui.pauseBtn.setAttribute('aria-label', phase === 'PAUSED' ? 'Continuar' : 'Pausar');
    }

    if (phase === 'GAME_OVER' || phase === 'VICTORY') {
      const won = phase === 'VICTORY';
      ui.overKicker.className = 'modal-kicker ' + (won || isNewRecord ? 'is-record' : 'is-danger');
      ui.overKicker.textContent = won
        ? 'Conquista total'
        : isNewRecord
          ? 'Nuevo récord personal'
          : 'Fin de la partida';
      ui.overTitle.textContent = won ? '¡Victoria absoluta!' : 'Territorio perdido';
      ui.overDesc.textContent = won
        ? 'Has conquistado el 100% de la cuadrícula.'
        : deathReason;

      ui.statMax.textContent = formatPct(stats.maxArea);
      ui.statBest.textContent = `${bestPct.toFixed(1)}%`;
      ui.statKills.textContent = String(stats.kills);
      ui.statCells.textContent = String(stats.capturedTotal);
      ui.statTime.textContent = formatTime(stats.elapsed);
      ui.statBestCap.textContent = `${stats.bestCapture} cel.`;
    }
  }

  function handleResize() {
    if (!canvas || !rootEl) return;
    const rect = rootEl.getBoundingClientRect();
    viewW = Math.max(1, Math.floor(rect.width));
    viewH = Math.max(1, Math.floor(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function renderSwatches() {
    ui.swatches.innerHTML = PALETTES.slice(0, 6)
      .map(
        (p, i) =>
          `<button type="button" class="swatch-btn${i === selectedColorIdx ? ' is-selected' : ''}" ` +
          `data-color-idx="${i}" style="background:${p.base}" ` +
          `aria-label="Color ${p.name}" title="${p.name}"></button>`
      )
      .join('');
  }

  /* -------------------- Ciclo de vida init / destroy -------------------- */

  function init(container, api) {
    apiRef = api;
    document.body.classList.add('in-game');

    rootEl = document.createElement('div');
    rootEl.className = 'frontera-root';
    rootEl.innerHTML = `
      <canvas class="frontera-canvas" aria-label="Arena de juego Frontera"></canvas>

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

        <div class="hud-score tabular" aria-live="off">
          <span class="hud-pct" data-hud="pct">0.0%</span>
          <span class="hud-sep" aria-hidden="true">·</span>
          <span class="hud-sub" data-hud="best">Mejor: 0.0%</span>
          <span class="hud-sep hide-mobile" aria-hidden="true">·</span>
          <span class="hud-sub hide-mobile" data-hud="kills">Bajas: 0</span>
        </div>

        <aside class="hud-rank" aria-label="Ranking en vivo">
          <div class="hud-rank-title">Ranking</div>
          <ol class="rank-list" data-hud="rank"></ol>
        </aside>
      </div>

      <div class="game-banner" data-hud="banner" role="status" aria-live="polite"></div>
      <div class="hud-hint" data-hud="hint">Flechas / WASD para girar · P pausa · M sonido</div>

      <!-- Inicio rápido sobre la arena viva -->
      <div class="game-modal-backdrop is-light is-open" data-modal="ready">
        <div class="game-modal" role="dialog" aria-labelledby="frontera-ready-title">
          <div class="modal-kicker">Conquista de territorio · 80×80</div>
          <h2 class="modal-title" id="frontera-ready-title">Frontera</h2>
          <p class="modal-desc">
            Sal de tu base para trazar una estela y vuelve para rellenar el área. Corta las estelas rivales y protege la tuya.
          </p>
          <div class="setup-row">
            <label class="setup-label" for="frontera-name">Tu nombre</label>
            <input id="frontera-name" class="name-input" type="text" maxlength="14" value="${escapeHtml(playerName)}" placeholder="Tú" autocomplete="off" />
          </div>
          <div class="setup-row">
            <span class="setup-label">Color de territorio</span>
            <div class="swatches" data-hud="swatches"></div>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn-primary" data-action="start">Empezar partida</button>
          </div>
          <div class="modal-note">También puedes pulsar WASD, Flechas o deslizar para salir</div>
        </div>
      </div>

      <!-- Pausa -->
      <div class="game-modal-backdrop" data-modal="pause">
        <div class="game-modal" role="dialog" aria-labelledby="frontera-pause-title">
          <div class="modal-kicker">Frontera</div>
          <h2 class="modal-title" id="frontera-pause-title">En pausa</h2>
          <p class="modal-desc">Tu territorio te espera. Retoma la partida cuando quieras.</p>
          <div class="modal-actions">
            <button type="button" class="btn-primary" data-action="resume">Continuar</button>
            <button type="button" class="btn-secondary" data-action="retry">Reiniciar</button>
          </div>
          <div class="modal-actions" style="margin-top:10px">
            <button type="button" class="btn-secondary" style="width:100%" data-action="menu">Volver al menú</button>
          </div>
        </div>
      </div>

      <!-- Game Over / Victoria -->
      <div class="game-modal-backdrop" data-modal="over">
        <div class="game-modal" role="dialog" aria-labelledby="frontera-over-title">
          <div class="modal-kicker" data-over="kicker">Fin de la partida</div>
          <h2 class="modal-title" id="frontera-over-title" data-over="title">Territorio perdido</h2>
          <p class="modal-desc" data-over="desc"></p>
          <div class="stats-grid tabular">
            <div class="stat-item">
              <span class="stat-label">Territorio máximo</span>
              <span class="stat-value" data-stat="max">0.0%</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">Mejor récord</span>
              <span class="stat-value" data-stat="best">0.0%</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">Rivales eliminados</span>
              <span class="stat-value" data-stat="kills">0</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">Celdas conquistadas</span>
              <span class="stat-value" data-stat="cells">0</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">Mayor captura</span>
              <span class="stat-value" data-stat="bestCap">0 cel.</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">Tiempo</span>
              <span class="stat-value" data-stat="time">00:00</span>
            </div>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn-primary" data-action="retry">Reintentar</button>
            <button type="button" class="btn-secondary" data-action="menu">Menú</button>
          </div>
        </div>
      </div>
    `;

    container.innerHTML = '';
    container.appendChild(rootEl);

    canvas = rootEl.querySelector('.frontera-canvas');
    ctx = canvas.getContext('2d', { alpha: false });

    miniCanvas = document.createElement('canvas');
    miniCanvas.width = GRID;
    miniCanvas.height = GRID;
    miniCtx = miniCanvas.getContext('2d', { alpha: false });

    ui = {
      pct: rootEl.querySelector('[data-hud="pct"]'),
      best: rootEl.querySelector('[data-hud="best"]'),
      kills: rootEl.querySelector('[data-hud="kills"]'),
      rankList: rootEl.querySelector('[data-hud="rank"]'),
      banner: rootEl.querySelector('[data-hud="banner"]'),
      hint: rootEl.querySelector('[data-hud="hint"]'),
      swatches: rootEl.querySelector('[data-hud="swatches"]'),
      nameInput: rootEl.querySelector('#frontera-name'),
      soundBtn: rootEl.querySelector('[data-action="sound"]'),
      pauseBtn: rootEl.querySelector('[data-action="pause"]'),
      readyModal: rootEl.querySelector('[data-modal="ready"]'),
      pauseModal: rootEl.querySelector('[data-modal="pause"]'),
      overModal: rootEl.querySelector('[data-modal="over"]'),
      overKicker: rootEl.querySelector('[data-over="kicker"]'),
      overTitle: rootEl.querySelector('[data-over="title"]'),
      overDesc: rootEl.querySelector('[data-over="desc"]'),
      statMax: rootEl.querySelector('[data-stat="max"]'),
      statBest: rootEl.querySelector('[data-stat="best"]'),
      statKills: rootEl.querySelector('[data-stat="kills"]'),
      statCells: rootEl.querySelector('[data-stat="cells"]'),
      statBestCap: rootEl.querySelector('[data-stat="bestCap"]'),
      statTime: rootEl.querySelector('[data-stat="time"]')
    };

    renderSwatches();
    syncSoundBtn();
    unsubMute = apiRef.audio.onMuteChange(syncSoundBtn);

    // Eventos de clics dentro del juego
    boundHandlers.click = (ev) => {
      const swatch = ev.target.closest('[data-color-idx]');
      if (swatch) {
        if (ui.nameInput) {
          playerName = ui.nameInput.value.trim().slice(0, 14) || 'Tú';
        }
        selectedColorIdx = Number(swatch.dataset.colorIdx);
        Storage.set(COLOR_KEY, selectedColorIdx);
        apiRef.audio.play('click');
        renderSwatches();
        resetArena('READY');
        return;
      }
      const btn = ev.target.closest('[data-action]');
      if (!btn) return;
      const act = btn.dataset.action;
      if (act === 'menu') {
        apiRef.audio.play('click');
        apiRef.goToMenu();
      } else if (act === 'sound') {
        apiRef.audio.toggleMute();
      } else if (act === 'pause') {
        if (phase === 'PLAYING') {
          apiRef.audio.play('click');
          setPhase('PAUSED');
        } else if (phase === 'PAUSED') {
          apiRef.audio.play('click');
          setPhase('PLAYING');
        }
      } else if (act === 'resume') {
        apiRef.audio.play('click');
        setPhase('PLAYING');
      } else if (act === 'start') {
        startPlay();
      } else if (act === 'retry') {
        apiRef.audio.play('click');
        resetArena('PLAYING');
      }
    };
    rootEl.addEventListener('click', boundHandlers.click);

    // Teclado (Flechas / WASD / P / M / Enter)
    boundHandlers.keydown = (ev) => {
      const activeTag = document.activeElement && document.activeElement.tagName;
      const typingName = activeTag === 'INPUT';

      if (typingName) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          startPlay();
        }
        return;
      }

      const key = ev.key.toLowerCase();
      if (key === 'arrowright' || key === 'd') {
        ev.preventDefault();
        queuePlayerDir(0);
      } else if (key === 'arrowdown' || key === 's') {
        ev.preventDefault();
        queuePlayerDir(1);
      } else if (key === 'arrowleft' || key === 'a') {
        ev.preventDefault();
        queuePlayerDir(2);
      } else if (key === 'arrowup' || key === 'w') {
        ev.preventDefault();
        queuePlayerDir(3);
      } else if (key === 'p' || key === 'escape') {
        if (phase === 'PLAYING') setPhase('PAUSED');
        else if (phase === 'PAUSED') setPhase('PLAYING');
      } else if (key === 'm') {
        apiRef.audio.toggleMute();
      } else if (key === 'enter' || key === ' ') {
        if (phase === 'GAME_OVER' || phase === 'VICTORY') {
          ev.preventDefault();
          apiRef.audio.play('click');
          resetArena('PLAYING');
        } else if (phase === 'READY') {
          ev.preventDefault();
          startPlay();
        }
      }
    };
    window.addEventListener('keydown', boundHandlers.keydown);

    // Deslizamiento táctil continuo (compatible también con móviles antiguos sin PointerEvent)
    const hasPointer = typeof window.PointerEvent !== 'undefined';
    boundHandlers.swipeStart = (clientX, clientY, target) => {
      if (target && target.closest && target.closest('button, input, .game-modal')) return;
      pointerActive = true;
      touchStartX = clientX;
      touchStartY = clientY;
    };
    boundHandlers.swipeMove = (clientX, clientY) => {
      if (!pointerActive) return;
      const dx = clientX - touchStartX;
      const dy = clientY - touchStartY;
      if (Math.abs(dx) < SWIPE_THRESHOLD && Math.abs(dy) < SWIPE_THRESHOLD) return;

      if (Math.abs(dx) > Math.abs(dy)) {
        queuePlayerDir(dx > 0 ? 0 : 2);
      } else {
        queuePlayerDir(dy > 0 ? 1 : 3);
      }
      // Reiniciar ancla para giros rápidos encadenados
      touchStartX = clientX;
      touchStartY = clientY;
    };
    boundHandlers.pointerDown = (ev) => boundHandlers.swipeStart(ev.clientX, ev.clientY, ev.target);
    boundHandlers.pointerMove = (ev) => boundHandlers.swipeMove(ev.clientX, ev.clientY);
    boundHandlers.pointerUp = () => {
      pointerActive = false;
    };
    boundHandlers.touchStart = (ev) => {
      if (!ev.touches || !ev.touches.length) return;
      boundHandlers.swipeStart(ev.touches[0].clientX, ev.touches[0].clientY, ev.target);
    };
    boundHandlers.touchMove = (ev) => {
      if (!pointerActive || !ev.touches || !ev.touches.length) return;
      ev.preventDefault();
      boundHandlers.swipeMove(ev.touches[0].clientX, ev.touches[0].clientY);
    };

    if (hasPointer) {
      rootEl.addEventListener('pointerdown', boundHandlers.pointerDown);
      window.addEventListener('pointermove', boundHandlers.pointerMove);
      window.addEventListener('pointerup', boundHandlers.pointerUp);
      window.addEventListener('pointercancel', boundHandlers.pointerUp);
    } else {
      rootEl.addEventListener('touchstart', boundHandlers.touchStart, { passive: true });
      window.addEventListener('touchmove', boundHandlers.touchMove, { passive: false });
      window.addEventListener('touchend', boundHandlers.pointerUp);
      window.addEventListener('touchcancel', boundHandlers.pointerUp);
      rootEl.addEventListener('mousedown', boundHandlers.pointerDown);
      window.addEventListener('mousemove', boundHandlers.pointerMove);
      window.addEventListener('mouseup', boundHandlers.pointerUp);
    }

    // Redimensionado y pausa automática si se pierde la pestaña
    boundHandlers.resize = handleResize;
    boundHandlers.visibility = () => {
      if (document.hidden && phase === 'PLAYING') {
        setPhase('PAUSED');
      }
    };
    window.addEventListener('resize', boundHandlers.resize);
    document.addEventListener('visibilitychange', boundHandlers.visibility);

    handleResize();
    resetArena('READY');
    rebuildMinimapBuffer();

    lastTime = performance.now();
    rafId = requestAnimationFrame(loop);
  }

  function destroy() {
    cancelAnimationFrame(rafId);
    clearTimeout(bannerTimer);
    document.body.classList.remove('in-game');

    if (unsubMute) {
      unsubMute();
      unsubMute = null;
    }
    if (rootEl) {
      rootEl.removeEventListener('click', boundHandlers.click);
      rootEl.removeEventListener('pointerdown', boundHandlers.pointerDown);
      rootEl.removeEventListener('touchstart', boundHandlers.touchStart);
      rootEl.removeEventListener('mousedown', boundHandlers.pointerDown);
    }
    window.removeEventListener('keydown', boundHandlers.keydown);
    window.removeEventListener('pointermove', boundHandlers.pointerMove);
    window.removeEventListener('pointerup', boundHandlers.pointerUp);
    window.removeEventListener('pointercancel', boundHandlers.pointerUp);
    window.removeEventListener('touchmove', boundHandlers.touchMove);
    window.removeEventListener('touchend', boundHandlers.pointerUp);
    window.removeEventListener('touchcancel', boundHandlers.pointerUp);
    window.removeEventListener('mousemove', boundHandlers.pointerMove);
    window.removeEventListener('mouseup', boundHandlers.pointerUp);
    window.removeEventListener('resize', boundHandlers.resize);
    document.removeEventListener('visibilitychange', boundHandlers.visibility);

    if (rootEl && rootEl.parentNode) {
      rootEl.parentNode.removeChild(rootEl);
    }
    rootEl = null;
    canvas = null;
    ctx = null;
    miniCanvas = null;
    miniCtx = null;
    ui = {};
  }

  return { init, destroy };
}
