"use strict";

/* ===================================================================
   JUEGO 4: PULSO (Rompecabezas táctil de cadenas de luz · 20 niveles + infinito)
   =================================================================== */

function createPulsoGame() {
  const SAVE_KEY = 'trazo_arcade_pulso_save';
  const LEVELS = [
    // Niveles 1-6: Cruz (+)
    { id: 1, size: 3, mode: 'cross', par: 2, seed: 101, name: 'Primer pulso' },
    { id: 2, size: 3, mode: 'cross', par: 3, seed: 207, name: 'Eco simétrico' },
    { id: 3, size: 3, mode: 'cross', par: 4, seed: 319, name: 'Esquinas vivas' },
    { id: 4, size: 3, mode: 'cross', par: 5, seed: 423, name: 'Circuito cerrado' },
    { id: 5, size: 4, mode: 'cross', par: 3, seed: 511, name: 'Cuadrante nuevo' },
    { id: 6, size: 4, mode: 'cross', par: 5, seed: 617, name: 'Cadena doble' },
    // Niveles 7-13: Fila y columna completas (┼)
    { id: 7, size: 3, mode: 'line', par: 2, seed: 709, name: 'Ejes abiertos' },
    { id: 8, size: 4, mode: 'line', par: 3, seed: 811, name: 'Barrido total' },
    { id: 9, size: 4, mode: 'line', par: 4, seed: 919, name: 'Cruce exacto' },
    { id: 10, size: 4, mode: 'line', par: 5, seed: 1031, name: 'Malla tensa' },
    { id: 11, size: 5, mode: 'line', par: 3, seed: 1153, name: 'Gran tablero' },
    { id: 12, size: 5, mode: 'line', par: 5, seed: 1277, name: 'Reflejo inverso' },
    { id: 13, size: 5, mode: 'line', par: 6, seed: 1381, name: 'Paridad pura' },
    // Niveles 14-20: Mixto (cruz + núcleos cian de fila/columna)
    { id: 14, size: 4, mode: 'mix', par: 3, seed: 1487, name: 'Núcleo cian' },
    { id: 15, size: 4, mode: 'mix', par: 4, seed: 1597, name: 'Doble nodo' },
    { id: 16, size: 4, mode: 'mix', par: 5, seed: 1709, name: 'Resonancia' },
    { id: 17, size: 4, mode: 'mix', par: 6, seed: 1823, name: 'Interferencia' },
    { id: 18, size: 5, mode: 'mix', par: 5, seed: 1931, name: 'Red activa' },
    { id: 19, size: 5, mode: 'mix', par: 6, seed: 2053, name: 'Pulso maestro' },
    { id: 20, size: 5, mode: 'mix', par: 7, seed: 2179, name: 'Armonía final' }
  ];

  function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function loadSave() {
    try {
      const raw = Storage.get(SAVE_KEY, '');
      if (!raw) return { stars: {}, bestMoves: {}, infiniteBest: 0 };
      const p = JSON.parse(raw);
      return {
        stars: p && typeof p.stars === 'object' && p.stars ? p.stars : {},
        bestMoves: p && typeof p.bestMoves === 'object' && p.bestMoves ? p.bestMoves : {},
        infiniteBest: Number(p && p.infiniteBest) || 0
      };
    } catch {
      return { stars: {}, bestMoves: {}, infiniteBest: 0 };
    }
  }

  function persistSave(save) {
    Storage.set(SAVE_KEY, JSON.stringify(save));
  }

  let rootEl = null;
  let apiRef = null;
  let unsubMute = null;
  let save = loadSave();

  let isInfinite = false;
  let infiniteStreak = 0;
  let levelIdx = 0;
  let curCfg = null;
  let size = 3;
  let tileTypes = []; // 'cross' | 'line'
  let initialGrid = [];
  let initialSol = []; // boolean[] GF(2) mask
  let grid = [];
  let playerClicks = []; // boolean[] GF(2) mask
  let history = [];
  let hintsUsed = 0;
  let hintCell = -1;
  let cursor = -1;
  let hoverCell = -1;
  let won = false;
  let flipTimer = null;

  let ui = {};
  const bound = {};

  function getAffectedIndices(idx, n, types) {
    const r = Math.floor(idx / n);
    const c = idx % n;
    const out = [];
    if (types[idx] === 'line') {
      for (let x = 0; x < n; x++) out.push(r * n + x);
      for (let y = 0; y < n; y++) {
        if (y !== r) out.push(y * n + c);
      }
    } else {
      out.push(idx);
      if (r > 0) out.push((r - 1) * n + c);
      if (r < n - 1) out.push((r + 1) * n + c);
      if (c > 0) out.push(r * n + (c - 1));
      if (c < n - 1) out.push(r * n + (c + 1));
    }
    return out;
  }

  function buildPuzzle(cfg) {
    const n = cfg.size;
    const total = n * n;
    let attempt = 0;
    while (attempt < 40) {
      const rng = makeRng(cfg.seed + attempt * 97);
      const types = new Array(total).fill(cfg.mode === 'line' ? 'line' : 'cross');
      if (cfg.mode === 'mix') {
        const countLine = n === 4 ? 4 : 6;
        const pool = Array.from({ length: total }, (_, i) => i);
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
        }
        for (let k = 0; k < countLine; k++) types[pool[k]] = 'line';
      }

      // Elegir `par` casillas distintas desde tablero resuelto (todo encendido = 1)
      const pool = Array.from({ length: total }, (_, i) => i);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
      }
      const picks = pool.slice(0, Math.min(cfg.par, total - 1));
      const sol = new Array(total).fill(false);
      const g = new Array(total).fill(true);
      for (const p of picks) {
        sol[p] = true;
        for (const a of getAffectedIndices(p, n, types)) g[a] = !g[a];
      }
      const offCount = g.filter((v) => !v).length;
      // Evitar tableros ya resueltos o demasiado triviales
      if (offCount >= Math.max(2, Math.floor(total * 0.22)) && offCount < total) {
        return { types, grid: g, sol };
      }
      attempt++;
    }
    // Respaldo garantizado
    const types = new Array(total).fill(cfg.mode === 'line' ? 'line' : 'cross');
    const sol = new Array(total).fill(false);
    const g = new Array(total).fill(true);
    sol[0] = true;
    for (const a of getAffectedIndices(0, n, types)) g[a] = !g[a];
    return { types, grid: g, sol };
  }

  function loadLevel(idx, infiniteMode = false) {
    isInfinite = infiniteMode;
    if (infiniteMode) {
      const s = infiniteStreak < 3 ? 4 : 5;
      const modes = ['cross', 'line', 'mix'];
      const m = modes[infiniteStreak % modes.length];
      const par = Math.min(s === 4 ? 6 : 8, 3 + Math.floor(infiniteStreak / 2));
      curCfg = {
        id: infiniteStreak + 1,
        size: s,
        mode: m,
        par,
        seed: ((Date.now() & 0xfffff) + infiniteStreak * 7919) >>> 0,
        name: `Racha #${infiniteStreak + 1}`
      };
    } else {
      levelIdx = Math.max(0, Math.min(LEVELS.length - 1, idx));
      curCfg = LEVELS[levelIdx];
    }

    const built = buildPuzzle(curCfg);
    size = curCfg.size;
    tileTypes = built.types;
    initialGrid = built.grid.slice();
    initialSol = built.sol.slice();
    resetCurrent(false);
  }

  function resetCurrent(playSound = true) {
    grid = initialGrid.slice();
    playerClicks = new Array(size * size).fill(false);
    history = [];
    hintsUsed = 0;
    hintCell = -1;
    hoverCell = -1;
    won = false;
    closeModals();
    renderBoardDOM();
    updateHUD();
    if (playSound && apiRef) apiRef.audio.play('click');
  }

  function countLit() {
    let n = 0;
    for (let i = 0; i < grid.length; i++) if (grid[i]) n++;
    return n;
  }

  function applyMove(idx, recordHistory = true) {
    if (won || idx < 0 || idx >= grid.length) return;
    const affected = getAffectedIndices(idx, size, tileTypes);
    for (const a of affected) grid[a] = !grid[a];
    playerClicks[idx] = !playerClicks[idx];
    if (recordHistory) history.push(idx);
    hintCell = -1;

    const lit = countLit();
    const ratio = lit / grid.length;
    apiRef.audio.play('pulseFlip', ratio);

    updateTilesVisual(affected);
    updateHUD();

    if (lit === grid.length) {
      onLevelSolved();
    }
  }

  function undoMove() {
    if (won || history.length === 0) return;
    const last = history.pop();
    const affected = getAffectedIndices(last, size, tileTypes);
    for (const a of affected) grid[a] = !grid[a];
    playerClicks[last] = !playerClicks[last];
    hintCell = -1;
    apiRef.audio.play('click');
    updateTilesVisual(affected);
    updateHUD();
  }

  function triggerHint() {
    if (won) return;
    const remaining = [];
    for (let i = 0; i < initialSol.length; i++) {
      if (initialSol[i] !== playerClicks[i]) remaining.push(i);
    }
    if (remaining.length === 0) return;
    hintCell = remaining[0];
    hintsUsed++;
    apiRef.audio.play('alert');
    updateTilesVisual([]);
  }

  function onLevelSolved() {
    won = true;
    const moves = history.length;
    const par = curCfg.par;
    const stars = moves <= par && hintsUsed === 0 ? 3 : moves <= par + 2 ? 2 : 1;

    if (isInfinite) {
      infiniteStreak++;
      if (infiniteStreak > save.infiniteBest) {
        save.infiniteBest = infiniteStreak;
        persistSave(save);
      }
    } else {
      const key = String(curCfg.id);
      const prevStars = Number(save.stars[key]) || 0;
      const prevBest = Number(save.bestMoves[key]) || 0;
      if (stars > prevStars) save.stars[key] = stars;
      if (!prevBest || moves < prevBest) save.bestMoves[key] = moves;
      persistSave(save);
    }

    apiRef.audio.play('victory');

    ui.winTitle.textContent = isInfinite
      ? `Tablero #${curCfg.id} resuelto`
      : curCfg.id === LEVELS.length
        ? '¡Todos los niveles superados!'
        : `Nivel ${curCfg.id} completado`;
    ui.winStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    ui.winStars.setAttribute('aria-label', `${stars} de 3 estrellas`);
    ui.winMoves.textContent = String(moves);
    ui.winPar.textContent = String(par);
    ui.winThirdLabel.textContent = isInfinite ? 'Racha' : 'Pistas';
    ui.winThirdVal.textContent = isInfinite ? String(infiniteStreak) : String(hintsUsed);
    ui.winNote.textContent =
      stars === 3
        ? 'Solución óptima sin pistas.'
        : hintsUsed > 0 && moves <= par
          ? 'En par (sin pistas consigues 3★).'
          : `Par del nivel: ${par} ${par === 1 ? 'paso' : 'pasos'}.`;
    ui.winNextBtn.textContent = isInfinite
      ? 'Siguiente tablero'
      : levelIdx < LEVELS.length - 1
        ? 'Siguiente nivel'
        : 'Modo infinito';
    ui.winOverlay.classList.add('is-open');
  }

  function renderBoardDOM() {
    ui.board.style.gridTemplateColumns = `repeat(${size}, minmax(0, 1fr))`;
    ui.board.innerHTML = grid
      .map((on, i) => {
        const isLine = tileTypes[i] === 'line';
        const glyph = isLine ? '┼' : on ? '◆' : '·';
        const r = Math.floor(i / size) + 1;
        const c = (i % size) + 1;
        return `<button type="button" class="pulso-tile${on ? ' is-on' : ''}${isLine ? ' is-line' : ''}" data-tile="${i}" aria-label="Fila ${r}, columna ${c}, ${on ? 'encendida' : 'apagada'}${isLine ? ', núcleo fila y columna' : ''}"><span class="pulso-glyph" aria-hidden="true">${glyph}</span></button>`;
      })
      .join('');
  }

  function updateTilesVisual(flippedIndices) {
    const buttons = ui.board.querySelectorAll('[data-tile]');
    const previewSet =
      hoverCell >= 0 && !won
        ? new Set(getAffectedIndices(hoverCell, size, tileTypes))
        : null;
    const flippedSet = flippedIndices && flippedIndices.length ? new Set(flippedIndices) : null;

    buttons.forEach((btn) => {
      const i = Number(btn.dataset.tile);
      const on = grid[i];
      const isLine = tileTypes[i] === 'line';
      btn.classList.toggle('is-on', on);
      btn.classList.toggle('is-line', isLine);
      btn.classList.toggle('is-preview', !!(previewSet && previewSet.has(i)));
      btn.classList.toggle('is-hint', i === hintCell);
      btn.classList.toggle('is-cursor', i === cursor);
      const glyphEl = btn.querySelector('.pulso-glyph');
      if (glyphEl) glyphEl.textContent = isLine ? '┼' : on ? '◆' : '·';
      const r = Math.floor(i / size) + 1;
      const c = (i % size) + 1;
      btn.setAttribute(
        'aria-label',
        `Fila ${r}, columna ${c}, ${on ? 'encendida' : 'apagada'}${isLine ? ', núcleo fila y columna' : ''}`
      );
      if (flippedSet && flippedSet.has(i) && !REDUCED_MOTION) {
        btn.classList.remove('is-flipped');
        void btn.offsetWidth;
        btn.classList.add('is-flipped');
      }
    });

    if (flippedSet && !REDUCED_MOTION) {
      clearTimeout(flipTimer);
      flipTimer = setTimeout(() => {
        if (!ui.board) return;
        ui.board.querySelectorAll('.is-flipped').forEach((el) => el.classList.remove('is-flipped'));
      }, 200);
    }
  }

  function updateHUD() {
    const totalStars = Object.values(save.stars).reduce((acc, v) => acc + (Number(v) || 0), 0);
    ui.hudTitle.innerHTML = isInfinite
      ? `<strong>Infinito</strong> · Racha ${infiniteStreak}`
      : `<strong>Nivel ${curCfg.id}/${LEVELS.length}</strong> · ${escapeHtml(curCfg.name)}`;
    ui.hudStars.textContent = `${totalStars}/60 ★`;

    ui.movesVal.textContent = String(history.length);
    ui.parVal.textContent = String(curCfg.par);
    ui.litVal.textContent = `${countLit()}/${grid.length}`;
    ui.undoBtn.disabled = history.length === 0 || won;
    ui.hintBtn.disabled = won;

    if (curCfg.mode === 'cross') {
      ui.ruleText.innerHTML = '<strong>Modo Cruz:</strong> cada toque invierte la casilla y sus vecinas. Enciende todo el tablero.';
    } else if (curCfg.mode === 'line') {
      ui.ruleText.innerHTML = '<strong>Modo Línea (┼):</strong> cada toque invierte toda su fila y columna completas.';
    } else {
      ui.ruleText.innerHTML = '<strong>Modo Mixto:</strong> las casillas normales invierten en cruz y las cian (<strong>┼</strong>) invierten fila y columna.';
    }
  }

  function renderLevelsModal() {
    const solved = Object.keys(save.stars).length;
    const totalStars = Object.values(save.stars).reduce((acc, v) => acc + (Number(v) || 0), 0);
    ui.lvlSummary.textContent = `${solved}/${LEVELS.length} superados · ${totalStars}/60 ★ · Mejor racha infinita: ${save.infiniteBest}`;
    ui.lvlGrid.innerHTML = LEVELS.map((lv, i) => {
      const st = Number(save.stars[String(lv.id)]) || 0;
      const isCur = !isInfinite && i === levelIdx;
      const starStr = st > 0 ? '★'.repeat(st) + '☆'.repeat(3 - st) : `${lv.size}×${lv.size}`;
      return `<button type="button" class="pulso-lvl-btn${isCur ? ' is-current' : ''}${st > 0 ? ' is-done' : ''}" data-pick-lvl="${i}"><span>${lv.id}</span><span class="pulso-lvl-stars">${starStr}</span></button>`;
    }).join('');
  }

  function closeModals() {
    if (ui.winOverlay) ui.winOverlay.classList.remove('is-open');
    if (ui.lvlOverlay) ui.lvlOverlay.classList.remove('is-open');
  }

  function syncSoundBtn() {
    if (!ui.soundBtn) return;
    const m = apiRef.audio.isMuted();
    ui.soundBtn.innerHTML = m ? ICONS.soundOff : ICONS.soundOn;
    ui.soundBtn.setAttribute('aria-label', m ? 'Activar sonido' : 'Silenciar sonido');
  }

  function init(container, api) {
    apiRef = api;
    save = loadSave();
    document.body.classList.add('in-game');

    rootEl = document.createElement('div');
    rootEl.className = 'pulso-root';
    rootEl.innerHTML = `
      <header class="pulso-hud">
        <div class="pulso-hud-left">
          <button type="button" class="hud-btn" data-action="menu" aria-label="Volver al menú">
            ${ICONS.back}
            <span class="hide-mobile">Menú</span>
          </button>
          <button type="button" class="hud-btn" data-action="levels">Niveles</button>
        </div>
        <div class="pulso-hud-center tabular">
          <span data-el="hudTitle"></span>
        </div>
        <div class="pulso-hud-right">
          <span class="hide-mobile tabular" style="font-size:0.8rem;font-weight:700;color:#b45309;" data-el="hudStars"></span>
          <button type="button" class="hud-btn icon-only" data-action="sound" aria-label="Silenciar sonido"></button>
        </div>
      </header>

      <main class="pulso-main">
        <div class="pulso-meta-bar tabular">
          <span>Pasos: <strong data-el="movesVal">0</strong></span>
          <span aria-hidden="true">·</span>
          <span>Par: <strong data-el="parVal">2</strong></span>
          <span aria-hidden="true">·</span>
          <span>Encendidas: <strong data-el="litVal">0/9</strong></span>
        </div>

        <div class="pulso-board-wrap">
          <div class="pulso-board" data-el="board" role="grid" aria-label="Tablero de Pulso"></div>
        </div>

        <p class="pulso-rule" data-el="ruleText"></p>

        <div class="pulso-controls">
          <button type="button" class="btn-secondary" data-action="undo">Deshacer (Z)</button>
          <button type="button" class="btn-secondary" data-action="hint">Pista (H)</button>
          <button type="button" class="btn-secondary" data-action="restart">Reiniciar (R)</button>
          <button type="button" class="btn-secondary" data-action="infinite">Modo infinito</button>
        </div>
      </main>

      <div class="game-modal-backdrop" data-el="winOverlay" role="dialog" aria-modal="true" aria-label="Nivel completado">
        <div class="game-modal" style="text-align:center;">
          <h2 data-el="winTitle" style="margin:0 0 2px;"></h2>
          <div class="pulso-stars-big" data-el="winStars"></div>
          <p data-el="winNote" style="margin:0;font-size:0.88rem;color:var(--ink-secondary);"></p>
          <div class="pulso-stats-row tabular">
            <div class="pulso-stat-box">
              <span class="pulso-stat-label">Pasos</span>
              <span class="pulso-stat-val" data-el="winMoves">0</span>
            </div>
            <div class="pulso-stat-box">
              <span class="pulso-stat-label">Par</span>
              <span class="pulso-stat-val" data-el="winPar">0</span>
            </div>
            <div class="pulso-stat-box">
              <span class="pulso-stat-label" data-el="winThirdLabel">Pistas</span>
              <span class="pulso-stat-val" data-el="winThirdVal">0</span>
            </div>
          </div>
          <div class="pulso-modal-actions">
            <button type="button" class="btn-secondary" data-action="restart">Repetir</button>
            <button type="button" class="btn-primary" data-action="nextLevel" data-el="winNextBtn">Siguiente nivel</button>
            <button type="button" class="btn-secondary" data-action="menu">Menú</button>
          </div>
        </div>
      </div>

      <div class="game-modal-backdrop" data-el="lvlOverlay" role="dialog" aria-modal="true" aria-label="Selector de niveles">
        <div class="game-modal">
          <h2 style="margin:0 0 4px;">Niveles de Pulso</h2>
          <p data-el="lvlSummary" class="tabular" style="margin:0;font-size:0.82rem;color:var(--ink-secondary);"></p>
          <div class="pulso-lvl-grid" data-el="lvlGrid"></div>
          <div style="font-size:0.74rem;color:var(--ink-muted);text-align:center;">
            1–6: Cruz (+) · 7–13: Fila y columna (┼) · 14–20: Mixto
          </div>
          <div class="pulso-modal-actions">
            <button type="button" class="btn-secondary" data-action="infinite">Jugar infinito</button>
            <button type="button" class="btn-primary" data-action="closeLevels">Cerrar</button>
          </div>
        </div>
      </div>
    `;
    container.appendChild(rootEl);

    ui = {
      hudTitle: rootEl.querySelector('[data-el="hudTitle"]'),
      hudStars: rootEl.querySelector('[data-el="hudStars"]'),
      soundBtn: rootEl.querySelector('[data-action="sound"]'),
      movesVal: rootEl.querySelector('[data-el="movesVal"]'),
      parVal: rootEl.querySelector('[data-el="parVal"]'),
      litVal: rootEl.querySelector('[data-el="litVal"]'),
      board: rootEl.querySelector('[data-el="board"]'),
      ruleText: rootEl.querySelector('[data-el="ruleText"]'),
      undoBtn: rootEl.querySelector('[data-action="undo"]'),
      hintBtn: rootEl.querySelector('[data-action="hint"]'),
      winOverlay: rootEl.querySelector('[data-el="winOverlay"]'),
      winTitle: rootEl.querySelector('[data-el="winTitle"]'),
      winStars: rootEl.querySelector('[data-el="winStars"]'),
      winNote: rootEl.querySelector('[data-el="winNote"]'),
      winMoves: rootEl.querySelector('[data-el="winMoves"]'),
      winPar: rootEl.querySelector('[data-el="winPar"]'),
      winThirdLabel: rootEl.querySelector('[data-el="winThirdLabel"]'),
      winThirdVal: rootEl.querySelector('[data-el="winThirdVal"]'),
      winNextBtn: rootEl.querySelector('[data-el="winNextBtn"]'),
      lvlOverlay: rootEl.querySelector('[data-el="lvlOverlay"]'),
      lvlSummary: rootEl.querySelector('[data-el="lvlSummary"]'),
      lvlGrid: rootEl.querySelector('[data-el="lvlGrid"]')
    };

    syncSoundBtn();
    unsubMute = apiRef.audio.onMuteChange(syncSoundBtn);

    bound.click = (ev) => {
      const tile = ev.target.closest('[data-tile]');
      if (tile) {
        cursor = -1;
        applyMove(Number(tile.dataset.tile));
        return;
      }
      const pickLvl = ev.target.closest('[data-pick-lvl]');
      if (pickLvl) {
        apiRef.audio.play('click');
        loadLevel(Number(pickLvl.dataset.pickLvl), false);
        return;
      }
      const actBtn = ev.target.closest('[data-action]');
      if (!actBtn) return;
      const act = actBtn.dataset.action;
      if (act === 'menu') {
        apiRef.goToMenu();
      } else if (act === 'sound') {
        apiRef.audio.toggleMute();
      } else if (act === 'undo') {
        undoMove();
      } else if (act === 'hint') {
        triggerHint();
      } else if (act === 'restart') {
        resetCurrent(true);
      } else if (act === 'levels') {
        apiRef.audio.play('click');
        renderLevelsModal();
        ui.lvlOverlay.classList.add('is-open');
      } else if (act === 'closeLevels') {
        apiRef.audio.play('click');
        ui.lvlOverlay.classList.remove('is-open');
      } else if (act === 'infinite') {
        apiRef.audio.play('click');
        infiniteStreak = 0;
        loadLevel(0, true);
      } else if (act === 'nextLevel') {
        apiRef.audio.play('click');
        if (isInfinite) {
          loadLevel(0, true);
        } else if (levelIdx < LEVELS.length - 1) {
          loadLevel(levelIdx + 1, false);
        } else {
          infiniteStreak = 0;
          loadLevel(0, true);
        }
      }
    };

    bound.mouseover = (ev) => {
      const tile = ev.target.closest('[data-tile]');
      const next = tile ? Number(tile.dataset.tile) : -1;
      if (next !== hoverCell) {
        hoverCell = next;
        updateTilesVisual([]);
      }
    };

    bound.mouseleave = () => {
      if (hoverCell !== -1) {
        hoverCell = -1;
        updateTilesVisual([]);
      }
    };

    bound.keydown = (ev) => {
      const k = ev.key.toLowerCase();
      if (k === 'm') {
        apiRef.audio.toggleMute();
        return;
      }
      if (k === 'escape') {
        if (ui.lvlOverlay.classList.contains('is-open')) {
          ui.lvlOverlay.classList.remove('is-open');
        }
        return;
      }
      if (ui.winOverlay.classList.contains('is-open')) {
        if (k === 'enter' || k === ' ') {
          ev.preventDefault();
          ui.winNextBtn.click();
        }
        return;
      }
      if (ui.lvlOverlay.classList.contains('is-open')) return;

      if (k === 'z') { undoMove(); return; }
      if (k === 'h') { triggerHint(); return; }
      if (k === 'r') { resetCurrent(true); return; }
      if (k === 'arrowup' || k === 'w' || k === 'arrowdown' || k === 's' || k === 'arrowleft' || k === 'a' || k === 'arrowright' || k === 'd') {
        ev.preventDefault();
        if (cursor < 0) {
          cursor = 0;
        } else {
          let r = Math.floor(cursor / size);
          let c = cursor % size;
          if (k === 'arrowup' || k === 'w') r = (r + size - 1) % size;
          else if (k === 'arrowdown' || k === 's') r = (r + 1) % size;
          else if (k === 'arrowleft' || k === 'a') c = (c + size - 1) % size;
          else if (k === 'arrowright' || k === 'd') c = (c + 1) % size;
          cursor = r * size + c;
        }
        hoverCell = cursor;
        updateTilesVisual([]);
      } else if ((k === ' ' || k === 'enter') && cursor >= 0) {
        ev.preventDefault();
        applyMove(cursor);
      }
    };

    rootEl.addEventListener('click', bound.click);
    ui.board.addEventListener('mouseover', bound.mouseover);
    ui.board.addEventListener('mouseleave', bound.mouseleave);
    window.addEventListener('keydown', bound.keydown);

    // Abrir primer nivel sin completar (o nivel 1 si todos están completos)
    let firstOpen = 0;
    for (let i = 0; i < LEVELS.length; i++) {
      if (!save.stars[String(LEVELS[i].id)]) { firstOpen = i; break; }
    }
    loadLevel(firstOpen, false);
  }

  function destroy() {
    clearTimeout(flipTimer);
    document.body.classList.remove('in-game');
    if (unsubMute) { unsubMute(); unsubMute = null; }
    if (rootEl) rootEl.removeEventListener('click', bound.click);
    if (ui.board) {
      ui.board.removeEventListener('mouseover', bound.mouseover);
      ui.board.removeEventListener('mouseleave', bound.mouseleave);
    }
    window.removeEventListener('keydown', bound.keydown);
    if (rootEl && rootEl.parentNode) rootEl.parentNode.removeChild(rootEl);
    rootEl = null;
    ui = {};
  }

  return { init, destroy };
}
