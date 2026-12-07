"use strict";

/* ===================================================================
   JUEGO 6: MOSAICO (Duelo geométrico por turnos 12×12 contra bot)
   =================================================================== */

function createMosaicoGame() {
  const SAVE_KEY = 'trazo_arcade_mosaico_save';
  const BOARD_N = 12;
  const START_P = { r: 3, c: 3 };
  const START_B = { r: 8, c: 8 };
  const ALL_CLEAR_BONUS = 10;

  const RAW_PIECES = [
    { id: 'p1', cells: [[0, 0]] },
    { id: 'p2', cells: [[0, 0], [1, 0]] },
    { id: 'p3i', cells: [[0, 0], [1, 0], [2, 0]] },
    { id: 'p3l', cells: [[0, 0], [0, 1], [1, 1]] },
    { id: 'p4i', cells: [[0, 0], [1, 0], [2, 0], [3, 0]] },
    { id: 'p4o', cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
    { id: 'p4t', cells: [[0, 0], [1, 0], [2, 0], [1, 1]] },
    { id: 'p4l', cells: [[0, 0], [0, 1], [0, 2], [1, 2]] },
    { id: 'p4z', cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
    { id: 'p5i', cells: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]] },
    { id: 'p5l', cells: [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3]] },
    { id: 'p5t', cells: [[0, 0], [1, 0], [2, 0], [1, 1], [1, 2]] },
    { id: 'p5u', cells: [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]] },
    { id: 'p5x', cells: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]] }
  ];

  function normalizeCells(cells) {
    let minX = Infinity;
    let minY = Infinity;
    for (const [x, y] of cells) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
    }
    const out = cells.map(([x, y]) => [x - minX, y - minY]);
    out.sort((a, b) => (a[1] - b[1]) || (a[0] - b[0]));
    return out;
  }

  function transformCells(cells, rot, flipped) {
    let cur = cells.map(([x, y]) => [flipped ? -x : x, y]);
    const steps = ((rot % 4) + 4) % 4;
    for (let s = 0; s < steps; s++) {
      cur = cur.map(([x, y]) => [-y, x]);
    }
    return normalizeCells(cur);
  }

  function getUniqueOrientations(cells) {
    const seen = new Set();
    const list = [];
    for (let f = 0; f < 2; f++) {
      for (let r = 0; r < 4; r++) {
        const norm = transformCells(cells, r, f === 1);
        const key = norm.map(([x, y]) => `${x},${y}`).join(';');
        if (!seen.has(key)) {
          seen.add(key);
          list.push({ cells: norm, rot: r, flipped: f === 1 });
        }
      }
    }
    return list;
  }

  const PIECE_DEFS = RAW_PIECES.map((p, idx) => ({
    idx,
    id: p.id,
    size: p.cells.length,
    base: normalizeCells(p.cells),
    orientations: getUniqueOrientations(p.cells)
  }));

  function loadSave() {
    try {
      const raw = Storage.get(SAVE_KEY, '');
      if (!raw) return { wins: 0, games: 0, bestScore: 0 };
      const p = JSON.parse(raw);
      return {
        wins: Number(p && p.wins) || 0,
        games: Number(p && p.games) || 0,
        bestScore: Number(p && p.bestScore) || 0
      };
    } catch {
      return { wins: 0, games: 0, bestScore: 0 };
    }
  }

  function persistSave(s) {
    Storage.set(SAVE_KEY, JSON.stringify(s));
  }

  function pieceSvg(cells, color, sizePx = 5) {
    let maxX = 0;
    let maxY = 0;
    for (const [x, y] of cells) {
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    const span = Math.max(sizePx, maxX + 1, maxY + 1);
    const cell = 100 / span;
    const ox = ((span - (maxX + 1)) * cell) / 2;
    const oy = ((span - (maxY + 1)) * cell) / 2;
    const pad = cell * 0.1;
    const rects = cells
      .map(([x, y]) => `<rect x="${(ox + x * cell + pad).toFixed(1)}" y="${(oy + y * cell + pad).toFixed(1)}" width="${(cell - pad * 2).toFixed(1)}" height="${(cell - pad * 2).toFixed(1)}" rx="${Math.max(2, cell * 0.16).toFixed(1)}" fill="${color}"/>`)
      .join('');
    return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${rects}</svg>`;
  }

  let rootEl = null;
  let canvas = null;
  let ctx = null;
  let apiRef = null;
  let unsubMute = null;
  let botTimer = null;
  let save = loadSave();

  let difficulty = 'normal'; // 'normal' | 'tactical'
  let board = []; // 0 empty, 1 player, 2 bot
  let usedP = [];
  let usedB = [];
  let placedCountP = 0;
  let placedCountB = 0;
  let turn = 1; // 1 player, 2 bot
  let passedP = false;
  let passedB = false;
  let gameOver = false;

  let selPiece = 11; // empieza con una pieza mediana-grande
  let selRot = 0;
  let selFlip = false;
  let hoverCell = null; // { r, c }
  let hintMove = null; // { pieceIdx, cells, r0, c0, rot, flipped }
  let lastBotCells = [];
  let lastPlayerCells = [];
  let playableMask = [];
  let lastTouchTs = 0;
  let canvasPx = 480;

  let ui = {};
  const bound = {};

  function inBounds(r, c) {
    return r >= 0 && r < BOARD_N && c >= 0 && c < BOARD_N;
  }

  function getPlayerCorners(who, g = board) {
    const corners = [];
    const isFirst = who === 1 ? placedCountP === 0 : placedCountB === 0;
    if (isFirst) {
      const st = who === 1 ? START_P : START_B;
      if (g[st.r * BOARD_N + st.c] === 0) corners.push(st);
      return corners;
    }
    for (let r = 0; r < BOARD_N; r++) {
      for (let c = 0; c < BOARD_N; c++) {
        if (g[r * BOARD_N + c] !== 0) continue;
        // No puede tocar lado propio
        if (
          (r > 0 && g[(r - 1) * BOARD_N + c] === who) ||
          (r < BOARD_N - 1 && g[(r + 1) * BOARD_N + c] === who) ||
          (c > 0 && g[r * BOARD_N + (c - 1)] === who) ||
          (c < BOARD_N - 1 && g[r * BOARD_N + (c + 1)] === who)
        ) {
          continue;
        }
        // Debe tocar al menos una esquina propia
        if (
          (r > 0 && c > 0 && g[(r - 1) * BOARD_N + (c - 1)] === who) ||
          (r > 0 && c < BOARD_N - 1 && g[(r - 1) * BOARD_N + (c + 1)] === who) ||
          (r < BOARD_N - 1 && c > 0 && g[(r + 1) * BOARD_N + (c - 1)] === who) ||
          (r < BOARD_N - 1 && c < BOARD_N - 1 && g[(r + 1) * BOARD_N + (c + 1)] === who)
        ) {
          corners.push({ r, c });
        }
      }
    }
    return corners;
  }

  function validatePlacement(who, cells, r0, c0) {
    const isFirst = who === 1 ? placedCountP === 0 : placedCountB === 0;
    const start = who === 1 ? START_P : START_B;
    let touchesStart = false;
    let touchesCorner = false;

    for (let i = 0; i < cells.length; i++) {
      const c = c0 + cells[i][0];
      const r = r0 + cells[i][1];
      if (!inBounds(r, c)) return { ok: false, reason: 'La pieza se sale del tablero.' };
      if (board[r * BOARD_N + c] !== 0) return { ok: false, reason: 'Hay una casilla ocupada.' };
      if (isFirst) {
        if (r === start.r && c === start.c) touchesStart = true;
      } else {
        if (
          (r > 0 && board[(r - 1) * BOARD_N + c] === who) ||
          (r < BOARD_N - 1 && board[(r + 1) * BOARD_N + c] === who) ||
          (c > 0 && board[r * BOARD_N + (c - 1)] === who) ||
          (c < BOARD_N - 1 && board[r * BOARD_N + (c + 1)] === who)
        ) {
          return { ok: false, reason: 'No puedes tocar un lado de tu propio color.' };
        }
        if (
          !touchesCorner &&
          ((r > 0 && c > 0 && board[(r - 1) * BOARD_N + (c - 1)] === who) ||
            (r > 0 && c < BOARD_N - 1 && board[(r - 1) * BOARD_N + (c + 1)] === who) ||
            (r < BOARD_N - 1 && c > 0 && board[(r + 1) * BOARD_N + (c - 1)] === who) ||
            (r < BOARD_N - 1 && c < BOARD_N - 1 && board[(r + 1) * BOARD_N + (c + 1)] === who))
        ) {
          touchesCorner = true;
        }
      }
    }

    if (isFirst && !touchesStart) {
      return { ok: false, reason: 'Tu primera pieza debe cubrir el punto inicial ●.' };
    }
    if (!isFirst && !touchesCorner) {
      return { ok: false, reason: 'Debe tocar al menos una esquina (diagonal) propia.' };
    }
    return { ok: true, reason: '' };
  }

  function findLegalMovesForPiece(who, pieceIdx, corners, limit = 999) {
    const def = PIECE_DEFS[pieceIdx];
    const out = [];
    const seen = new Set();
    for (const orient of def.orientations) {
      const cells = orient.cells;
      for (const anchor of corners) {
        for (let k = 0; k < cells.length; k++) {
          const r0 = anchor.r - cells[k][1];
          const c0 = anchor.c - cells[k][0];
          const key = `${orient.rot}_${orient.flipped ? 1 : 0}_${r0}_${c0}`;
          if (seen.has(key)) continue;
          seen.add(key);
          if (validatePlacement(who, cells, r0, c0).ok) {
            out.push({ pieceIdx, cells, r0, c0, rot: orient.rot, flipped: orient.flipped });
            if (out.length >= limit) return out;
          }
        }
      }
    }
    return out;
  }

  function scoreMove(who, move, enemyCornersSet) {
    const enemy = who === 1 ? 2 : 1;
    const def = PIECE_DEFS[move.pieceIdx];
    let s = def.size * 5.2;

    // Simulación ligera sobre copia rápida de celdas tocadas
    const placed = [];
    let centerSum = 0;
    let blockedEnemy = 0;
    for (const [dx, dy] of move.cells) {
      const r = move.r0 + dy;
      const c = move.c0 + dx;
      board[r * BOARD_N + c] = who;
      placed.push(r * BOARD_N + c);
      const distC = Math.abs(r - 5.5) + Math.abs(c - 5.5);
      centerSum += Math.max(0, 11 - distC);
      if (enemyCornersSet.has(r * BOARD_N + c)) blockedEnemy++;
    }

    // Contar nuevas esquinas generadas alrededor de la pieza colocada
    const cand = new Set();
    for (const [dx, dy] of move.cells) {
      const r = move.r0 + dy;
      const c = move.c0 + dx;
      const diags = [[r - 1, c - 1], [r - 1, c + 1], [r + 1, c - 1], [r + 1, c + 1]];
      for (const [nr, nc] of diags) {
        if (!inBounds(nr, nc)) continue;
        const idx = nr * BOARD_N + nc;
        if (board[idx] !== 0 || cand.has(idx)) continue;
        if (
          (nr > 0 && board[(nr - 1) * BOARD_N + nc] === who) ||
          (nr < BOARD_N - 1 && board[(nr + 1) * BOARD_N + nc] === who) ||
          (nc > 0 && board[nr * BOARD_N + (nc - 1)] === who) ||
          (nc < BOARD_N - 1 && board[nr * BOARD_N + (nc + 1)] === who)
        ) {
          continue;
        }
        cand.add(idx);
      }
    }

    // Extra si rozamos ortogonalmente al rival en zona central (presión)
    let pressure = 0;
    for (const [dx, dy] of move.cells) {
      const r = move.r0 + dy;
      const c = move.c0 + dx;
      if (
        (r > 0 && board[(r - 1) * BOARD_N + c] === enemy) ||
        (r < BOARD_N - 1 && board[(r + 1) * BOARD_N + c] === enemy) ||
        (c > 0 && board[r * BOARD_N + (c - 1)] === enemy) ||
        (c < BOARD_N - 1 && board[r * BOARD_N + (c + 1)] === enemy)
      ) {
        pressure += 0.45;
      }
    }

    for (const idx of placed) board[idx] = 0;

    s += cand.size * 2.15 + blockedEnemy * 2.8 + (centerSum / def.size) * 0.55 + pressure;
    return s;
  }

  function pickBestMove(who, mode = 'tactical') {
    const used = who === 1 ? usedP : usedB;
    const enemy = who === 1 ? 2 : 1;
    const corners = getPlayerCorners(who);
    if (corners.length === 0) return null;
    const enemyCorners = getPlayerCorners(enemy);
    const enemySet = new Set(enemyCorners.map((p) => p.r * BOARD_N + p.c));

    const scored = [];
    for (let i = PIECE_DEFS.length - 1; i >= 0; i--) {
      if (used[i]) continue;
      const moves = findLegalMovesForPiece(who, i, corners, 60);
      for (const m of moves) {
        const sc = scoreMove(who, m, enemySet) + Math.random() * (mode === 'normal' ? 2.4 : 0.25);
        scored.push({ move: m, score: sc });
      }
    }
    if (scored.length === 0) return null;
    scored.sort((a, b) => b.score - a.score);
    if (mode === 'normal' && scored.length > 1) {
      const topK = Math.min(4, scored.length);
      return scored[Math.floor(Math.random() * topK)].move;
    }
    return scored[0].move;
  }

  function recomputePlayerPlayable() {
    const corners = getPlayerCorners(1);
    playableMask = PIECE_DEFS.map((_, i) => !usedP[i] && findLegalMovesForPiece(1, i, corners, 1).length > 0);
    if (selPiece < 0 || usedP[selPiece] || !playableMask[selPiece]) {
      const firstOk = playableMask.findIndex(Boolean);
      if (firstOk >= 0) {
        selPiece = firstOk;
        selRot = 0;
        selFlip = false;
      } else {
        const anyUnused = usedP.findIndex((u) => !u);
        selPiece = anyUnused;
      }
    }
  }

  function getSelectedCells() {
    if (selPiece < 0 || selPiece >= PIECE_DEFS.length) return [];
    return transformCells(PIECE_DEFS[selPiece].base, selRot, selFlip);
  }

  function anchorFromCell(cells, r, c) {
    let maxX = 0;
    let maxY = 0;
    for (const [x, y] of cells) {
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    return {
      r0: r - Math.floor(maxY / 2),
      c0: c - Math.floor(maxX / 2)
    };
  }

  function placePiece(who, pieceIdx, cells, r0, c0) {
    const placed = [];
    for (const [dx, dy] of cells) {
      const r = r0 + dy;
      const c = c0 + dx;
      board[r * BOARD_N + c] = who;
      placed.push({ r, c });
    }
    if (who === 1) {
      usedP[pieceIdx] = true;
      placedCountP += cells.length;
      passedP = false;
      lastPlayerCells = placed;
      hintMove = null;
    } else {
      usedB[pieceIdx] = true;
      placedCountB += cells.length;
      passedB = false;
      lastBotCells = placed;
    }
    apiRef.audio.play('tilePlace', who === 1 ? 1 : 0);
  }

  function getFinalScores() {
    const allP = usedP.every(Boolean);
    const allB = usedB.every(Boolean);
    return {
      p: placedCountP + (allP ? ALL_CLEAR_BONUS : 0),
      b: placedCountB + (allB ? ALL_CLEAR_BONUS : 0),
      bonusP: allP ? ALL_CLEAR_BONUS : 0,
      bonusB: allB ? ALL_CLEAR_BONUS : 0
    };
  }

  function setFeedback(msg, isErr = false) {
    if (!ui.feedback) return;
    ui.feedback.textContent = msg;
    ui.feedback.classList.toggle('is-error', isErr);
  }

  function finishGame() {
    gameOver = true;
    clearTimeout(botTimer);
    const sc = getFinalScores();
    const remP = usedP.filter((u) => !u).length;
    const remB = usedB.filter((u) => !u).length;
    let outcome = 'draw';
    if (sc.p > sc.b) outcome = 'win';
    else if (sc.p < sc.b) outcome = 'loss';
    else if (remP < remB) outcome = 'win';
    else if (remP > remB) outcome = 'loss';

    save.games++;
    if (outcome === 'win') save.wins++;
    if (sc.p > save.bestScore) save.bestScore = sc.p;
    persistSave(save);

    apiRef.audio.play(outcome === 'win' ? 'victory' : outcome === 'loss' ? 'death' : 'capture');

    ui.endTitle.textContent =
      outcome === 'win' ? '¡Victoria en el tablero!' : outcome === 'loss' ? 'Victoria del bot' : 'Empate técnico';
    ui.endNote.textContent =
      sc.bonusP || sc.bonusB
        ? `Incluye bono +${ALL_CLEAR_BONUS} por colocar las 14 piezas.`
        : 'No quedan jugadas legales para ningún jugador.';
    ui.endScoreP.textContent = String(sc.p);
    ui.endScoreB.textContent = String(sc.b);
    ui.endRecord.textContent = `${save.wins}/${save.games} vic.`;
    ui.endOverlay.classList.add('is-open');
    updateUI();
    renderBoard();
  }

  function advanceTurn(nextWho) {
    if (gameOver) return;
    const allDoneP = usedP.every(Boolean);
    const allDoneB = usedB.every(Boolean);
    if (allDoneP && allDoneB) {
      finishGame();
      return;
    }
    if (passedP && passedB) {
      finishGame();
      return;
    }

    turn = nextWho;
    if (turn === 1) {
      recomputePlayerPlayable();
      const hasMove = playableMask.some(Boolean);
      if (!hasMove) {
        passedP = true;
        if (passedB || allDoneB) {
          finishGame();
          return;
        }
        setFeedback('No te quedan jugadas válidas · Turno del bot.');
        turn = 2;
        updateUI();
        renderBoard();
        scheduleBotTurn();
        return;
      }
      updateUI();
      renderBoard();
    } else {
      updateUI();
      renderBoard();
      scheduleBotTurn();
    }
  }

  function scheduleBotTurn() {
    clearTimeout(botTimer);
    botTimer = setTimeout(() => {
      if (gameOver || !rootEl) return;
      const bestMove = pickBestMove(2, difficulty);
      if (!bestMove) {
        passedB = true;
        setFeedback('El bot no puede colocar ninguna pieza y pasa turno.');
        if (passedP || usedP.every(Boolean)) {
          finishGame();
        } else {
          advanceTurn(1);
        }
        return;
      }
      placePiece(2, bestMove.pieceIdx, bestMove.cells, bestMove.r0, bestMove.c0);
      setFeedback(`El bot colocó una pieza de ${bestMove.cells.length} casillas. Tu turno.`);
      advanceTurn(1);
    }, 560);
  }

  function startNewGame() {
    clearTimeout(botTimer);
    board = new Array(BOARD_N * BOARD_N).fill(0);
    usedP = new Array(PIECE_DEFS.length).fill(false);
    usedB = new Array(PIECE_DEFS.length).fill(false);
    placedCountP = 0;
    placedCountB = 0;
    turn = 1;
    passedP = false;
    passedB = false;
    gameOver = false;
    selPiece = 7; // tetraminó L inicial
    selRot = 0;
    selFlip = false;
    hoverCell = null;
    hintMove = null;
    lastBotCells = [];
    lastPlayerCells = [];
    ui.endOverlay.classList.remove('is-open');
    recomputePlayerPlayable();
    setFeedback('Coloca tu primera pieza cubriendo el punto inicial ● (fila 4, col. 4).');
    updateUI();
    renderBoard();
  }

  function triggerHint() {
    if (gameOver || turn !== 1) return;
    const m = pickBestMove(1, 'tactical');
    if (!m) {
      setFeedback('No quedan jugadas válidas para ti.', true);
      return;
    }
    hintMove = m;
    selPiece = m.pieceIdx;
    selRot = m.rot;
    selFlip = m.flipped;
    hoverCell = null;
    apiRef.audio.play('alert');
    setFeedback('Sugerencia resaltada en dorado: pulsa sobre ella o Enter para colocar.');
    updateUI();
    renderBoard();
  }

  function tryPlaceAt(r, c) {
    if (gameOver || turn !== 1 || selPiece < 0 || usedP[selPiece]) return;

    // Si hay sugerencia activa y el toque cae dentro de ella, colocar la sugerencia exacta
    if (hintMove && hintMove.pieceIdx === selPiece) {
      const insideHint = hintMove.cells.some(([dx, dy]) => hintMove.r0 + dy === r && hintMove.c0 + dx === c);
      if (insideHint && validatePlacement(1, hintMove.cells, hintMove.r0, hintMove.c0).ok) {
        placePiece(1, hintMove.pieceIdx, hintMove.cells, hintMove.r0, hintMove.c0);
        setFeedback('Turno del bot…');
        advanceTurn(2);
        return;
      }
    }

    const cells = getSelectedCells();
    const { r0, c0 } = anchorFromCell(cells, r, c);
    const check = validatePlacement(1, cells, r0, c0);
    if (!check.ok) {
      apiRef.audio.play('locked');
      setFeedback(check.reason, true);
      hoverCell = { r, c };
      renderBoard();
      return;
    }

    placePiece(1, selPiece, cells, r0, c0);
    hoverCell = null;
    setFeedback('Turno del bot…');
    advanceTurn(2);
  }

  function getCellFromClient(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return null;
    const c = Math.floor((x / rect.width) * BOARD_N);
    const r = Math.floor((y / rect.height) * BOARD_N);
    return inBounds(r, c) ? { r, c } : null;
  }

  function resizeCanvas() {
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const cssSz = Math.max(240, Math.round(rect.width || 480));
    canvasPx = cssSz;
    canvas.width = Math.round(cssSz * dpr);
    canvas.height = Math.round(cssSz * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderBoard();
  }

  function drawBevelCell(x, y, sz, main, light, dark, alpha = 1) {
    const pad = Math.max(1.2, sz * 0.055);
    const rx = x + pad;
    const ry = y + pad;
    const w = sz - pad * 2;
    const rad = Math.max(3, w * 0.16);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = dark;
    drawRoundRect(ctx, rx, ry + 1.5, w, w - 0.5, rad);
    ctx.fill();

    ctx.fillStyle = main;
    drawRoundRect(ctx, rx, ry, w, w - 2.2, rad);
    ctx.fill();

    ctx.fillStyle = light;
    drawRoundRect(ctx, rx + 2, ry + 1.5, w - 4, Math.max(2, w * 0.22), rad * 0.5);
    ctx.fill();
    ctx.restore();
  }

  function drawRoundRect(c, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.arcTo(x + w, y, x + w, y + h, rad);
    c.arcTo(x + w, y + h, x, y + h, rad);
    c.arcTo(x, y + h, x, y, rad);
    c.arcTo(x, y, x + w, y, rad);
    c.closePath();
  }

  function renderBoard() {
    if (!ctx) return;
    const sz = canvasPx;
    const cell = sz / BOARD_N;

    ctx.fillStyle = '#f4f7fb';
    ctx.fillRect(0, 0, sz, sz);

    // Fondo ajedrezado ultra sutil
    for (let r = 0; r < BOARD_N; r++) {
      for (let c = 0; c < BOARD_N; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#eef3f9';
        ctx.fillRect(c * cell, r * cell, cell, cell);
      }
    }

    // Rejilla fina
    ctx.strokeStyle = '#dbe3ee';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= BOARD_N; i++) {
      const p = Math.round(i * cell) + 0.5;
      ctx.moveTo(p, 0); ctx.lineTo(p, sz);
      ctx.moveTo(0, p); ctx.lineTo(sz, p);
    }
    ctx.stroke();

    // Puntos iniciales
    if (board[START_P.r * BOARD_N + START_P.c] === 0) {
      const px = (START_P.c + 0.5) * cell;
      const py = (START_P.r + 0.5) * cell;
      ctx.fillStyle = 'rgba(124, 58, 237, 0.16)';
      ctx.beginPath();
      ctx.arc(px, py, cell * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7C3AED';
      ctx.beginPath();
      ctx.arc(px, py, cell * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
    if (board[START_B.r * BOARD_N + START_B.c] === 0) {
      const bx = (START_B.c + 0.5) * cell;
      const by = (START_B.r + 0.5) * cell;
      ctx.fillStyle = 'rgba(8, 145, 178, 0.16)';
      ctx.beginPath();
      ctx.arc(bx, by, cell * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0891B2';
      const tr = cell * 0.18;
      ctx.beginPath();
      ctx.moveTo(bx, by - tr);
      ctx.lineTo(bx + tr, by + tr * 0.85);
      ctx.lineTo(bx - tr, by + tr * 0.85);
      ctx.closePath();
      ctx.fill();
    }

    // Esquinas válidas del jugador (diamantes violeta discretos)
    if (!gameOver && turn === 1 && placedCountP > 0) {
      const corners = getPlayerCorners(1);
      ctx.fillStyle = 'rgba(124, 58, 237, 0.42)';
      const dr = Math.max(3, cell * 0.13);
      for (const pt of corners) {
        const mx = (pt.c + 0.5) * cell;
        const my = (pt.r + 0.5) * cell;
        ctx.beginPath();
        ctx.moveTo(mx, my - dr);
        ctx.lineTo(mx + dr, my);
        ctx.lineTo(mx, my + dr);
        ctx.lineTo(mx - dr, my);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Fichas colocadas
    for (let r = 0; r < BOARD_N; r++) {
      for (let c = 0; c < BOARD_N; c++) {
        const v = board[r * BOARD_N + c];
        if (v === 1) {
          drawBevelCell(c * cell, r * cell, cell, '#7C3AED', '#A78BFA', '#5B21B6');
        } else if (v === 2) {
          drawBevelCell(c * cell, r * cell, cell, '#0891B2', '#67E8F9', '#0E7490');
        }
      }
    }

    // Resaltar última jugada del bot
    if (lastBotCells.length > 0) {
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 2.2;
      for (const pt of lastBotCells) {
        drawRoundRect(ctx, pt.c * cell + 2.5, pt.r * cell + 2.5, cell - 5, cell - 5, 4);
        ctx.stroke();
      }
    }

    // Resaltar sugerencia dorada
    if (hintMove && turn === 1 && !gameOver) {
      ctx.save();
      ctx.fillStyle = 'rgba(245, 158, 11, 0.28)';
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([5, 3]);
      for (const [dx, dy] of hintMove.cells) {
        const x = (hintMove.c0 + dx) * cell + 2;
        const y = (hintMove.r0 + dy) * cell + 2;
        drawRoundRect(ctx, x, y, cell - 4, cell - 4, 5);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Fantasma de previsualización del jugador
    if (hoverCell && turn === 1 && !gameOver && selPiece >= 0 && !usedP[selPiece]) {
      const cells = getSelectedCells();
      const { r0, c0 } = anchorFromCell(cells, hoverCell.r, hoverCell.c);
      const check = validatePlacement(1, cells, r0, c0);
      for (const [dx, dy] of cells) {
        const rr = r0 + dy;
        const cc = c0 + dx;
        if (!inBounds(rr, cc)) continue;
        if (check.ok) {
          drawBevelCell(cc * cell, rr * cell, cell, '#7C3AED', '#C4B5FD', '#5B21B6', 0.62);
        } else {
          ctx.fillStyle = 'rgba(220, 38, 38, 0.34)';
          ctx.strokeStyle = 'rgba(185, 28, 28, 0.78)';
          ctx.lineWidth = 1.8;
          drawRoundRect(ctx, cc * cell + 2, rr * cell + 2, cell - 4, cell - 4, 4);
          ctx.fill();
          ctx.stroke();
        }
      }
    }
  }

  function updateUI() {
    const remP = usedP.filter((u) => !u).length;
    const remB = usedB.filter((u) => !u).length;
    ui.scoreP.textContent = `${placedCountP} pts`;
    ui.scoreB.textContent = `${placedCountB} pts`;
    ui.remP.textContent = `Tú · ${remP} piezas`;
    ui.remB.textContent = `Bot · ${remB} piezas`;

    ui.boxP.classList.toggle('is-turn-p', !gameOver && turn === 1);
    ui.boxB.classList.toggle('is-turn-b', !gameOver && turn === 2);
    ui.turnLabel.textContent = gameOver ? 'Fin' : turn === 1 ? 'Tu turno' : 'Bot…';

    const canAct = !gameOver && turn === 1;
    ui.rotBtn.disabled = !canAct || selPiece < 0 || usedP[selPiece];
    ui.flipBtn.disabled = !canAct || selPiece < 0 || usedP[selPiece];
    ui.hintBtn.disabled = !canAct;
    ui.passBtn.disabled = !canAct;

    ui.diffNormal.classList.toggle('is-active', difficulty === 'normal');
    ui.diffTact.classList.toggle('is-active', difficulty === 'tactical');

    // Bandeja de piezas
    ui.tray.innerHTML = PIECE_DEFS.map((def, i) => {
      const isUsed = usedP[i];
      const isSel = i === selPiece && !isUsed;
      const isPlayable = playableMask[i];
      const displayCells = isSel ? transformCells(def.base, selRot, selFlip) : def.base;
      const col = isUsed ? '#94A3B8' : isSel ? '#6D28D9' : '#7C3AED';
      return `<button type="button" class="mosaico-piece-btn${isSel ? ' is-selected' : ''}${!isUsed && !isPlayable ? ' is-unplayable' : ''}" data-piece="${i}" ${isUsed ? 'disabled' : ''} aria-label="Pieza de ${def.size} casillas${isUsed ? ', ya usada' : !isPlayable ? ', sin hueco actual' : ''}">${pieceSvg(displayCells, col, 5)}<span class="mosaico-piece-sz tabular">${def.size}</span></button>`;
    }).join('');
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
    rootEl.className = 'mosaico-root';
    rootEl.innerHTML = `
      <header class="mosaico-hud">
        <div class="mosaico-hud-left">
          <button type="button" class="hud-btn" data-action="menu" aria-label="Volver al menú">
            ${ICONS.back}
            <span class="hide-mobile">Menú</span>
          </button>
          <strong style="font-size:0.95rem;">Mosaico</strong>
        </div>
        <div class="mosaico-hud-right">
          <button type="button" class="hud-btn" data-action="restart">Nueva partida</button>
          <button type="button" class="hud-btn icon-only" data-action="sound" aria-label="Silenciar sonido"></button>
        </div>
      </header>

      <div class="mosaico-layout">
        <section class="mosaico-board-col">
          <div class="mosaico-scoreboard tabular">
            <div class="mosaico-player-box mosaico-pbox-p" data-el="boxP">
              <span class="mosaico-pname" data-el="remP">Tú · 14 piezas</span>
              <span class="mosaico-pscore" data-el="scoreP">0 pts</span>
            </div>
            <div class="mosaico-turn-label" data-el="turnLabel">Tu turno</div>
            <div class="mosaico-player-box mosaico-pbox-b is-bot" data-el="boxB">
              <span class="mosaico-pname" data-el="remB">Bot · 14 piezas</span>
              <span class="mosaico-pscore" data-el="scoreB">0 pts</span>
            </div>
          </div>

          <div class="mosaico-canvas-card">
            <canvas class="mosaico-canvas" aria-label="Tablero de Mosaico 12 por 12"></canvas>
          </div>

          <div class="mosaico-feedback" data-el="feedback" aria-live="polite"></div>
        </section>

        <aside class="mosaico-side">
          <div class="mosaico-side-head">
            <span>Tus piezas</span>
            <div class="mosaico-diff-seg" role="group" aria-label="Dificultad del bot">
              <button type="button" class="mosaico-diff-btn is-active" data-diff="normal">Normal</button>
              <button type="button" class="mosaico-diff-btn" data-diff="tactical">Táctico</button>
            </div>
          </div>

          <div class="mosaico-actions">
            <button type="button" class="btn-secondary" data-action="rotate">Girar ↻ (R)</button>
            <button type="button" class="btn-secondary" data-action="flip">Voltear ⇄ (F)</button>
            <button type="button" class="btn-secondary" data-action="hint">Sugerir (H)</button>
            <button type="button" class="btn-secondary" data-action="pass">Pasar turno</button>
          </div>

          <div class="mosaico-tray" data-el="tray" aria-label="Bandeja de piezas"></div>

          <div class="mosaico-rules-note">
            <strong>Reglas:</strong> toca tus propias piezas solo por las <strong>esquinas</strong> (nunca por los lados). Puedes rozar los lados del bot para bloquearlo. Bono <strong>+10</strong> si colocas todas tus piezas.
          </div>
        </aside>
      </div>

      <div class="game-modal-backdrop" data-el="endOverlay" role="dialog" aria-modal="true" aria-label="Resultado de la partida">
        <div class="game-modal" style="text-align:center;">
          <h2 data-el="endTitle" style="margin:0 0 6px;"></h2>
          <p data-el="endNote" style="margin:0 0 12px;font-size:0.86rem;color:var(--ink-secondary);"></p>
          <div class="pulso-stats-row tabular">
            <div class="pulso-stat-box">
              <span class="pulso-stat-label">Tú</span>
              <span class="pulso-stat-val" style="color:#6d28d9;" data-el="endScoreP">0</span>
            </div>
            <div class="pulso-stat-box">
              <span class="pulso-stat-label">Bot</span>
              <span class="pulso-stat-val" style="color:#0e7490;" data-el="endScoreB">0</span>
            </div>
            <div class="pulso-stat-box">
              <span class="pulso-stat-label">Historial</span>
              <span class="pulso-stat-val" data-el="endRecord">0/0</span>
            </div>
          </div>
          <div class="pulso-modal-actions">
            <button type="button" class="btn-primary" data-action="restart">Jugar otra vez</button>
            <button type="button" class="btn-secondary" data-action="menu">Menú</button>
          </div>
        </div>
      </div>
    `;
    container.appendChild(rootEl);

    canvas = rootEl.querySelector('canvas');
    ctx = canvas.getContext('2d', { alpha: false });
    ui = {
      soundBtn: rootEl.querySelector('[data-action="sound"]'),
      boxP: rootEl.querySelector('[data-el="boxP"]'),
      boxB: rootEl.querySelector('[data-el="boxB"]'),
      remP: rootEl.querySelector('[data-el="remP"]'),
      remB: rootEl.querySelector('[data-el="remB"]'),
      scoreP: rootEl.querySelector('[data-el="scoreP"]'),
      scoreB: rootEl.querySelector('[data-el="scoreB"]'),
      turnLabel: rootEl.querySelector('[data-el="turnLabel"]'),
      feedback: rootEl.querySelector('[data-el="feedback"]'),
      tray: rootEl.querySelector('[data-el="tray"]'),
      rotBtn: rootEl.querySelector('[data-action="rotate"]'),
      flipBtn: rootEl.querySelector('[data-action="flip"]'),
      hintBtn: rootEl.querySelector('[data-action="hint"]'),
      passBtn: rootEl.querySelector('[data-action="pass"]'),
      diffNormal: rootEl.querySelector('[data-diff="normal"]'),
      diffTact: rootEl.querySelector('[data-diff="tactical"]'),
      endOverlay: rootEl.querySelector('[data-el="endOverlay"]'),
      endTitle: rootEl.querySelector('[data-el="endTitle"]'),
      endNote: rootEl.querySelector('[data-el="endNote"]'),
      endScoreP: rootEl.querySelector('[data-el="endScoreP"]'),
      endScoreB: rootEl.querySelector('[data-el="endScoreB"]'),
      endRecord: rootEl.querySelector('[data-el="endRecord"]')
    };

    syncSoundBtn();
    unsubMute = apiRef.audio.onMuteChange(syncSoundBtn);

    bound.click = (ev) => {
      const pieceBtn = ev.target.closest('[data-piece]');
      if (pieceBtn && !pieceBtn.disabled) {
        selPiece = Number(pieceBtn.dataset.piece);
        selRot = 0;
        selFlip = false;
        hintMove = null;
        apiRef.audio.play('click');
        updateUI();
        renderBoard();
        return;
      }
      const diffBtn = ev.target.closest('[data-diff]');
      if (diffBtn) {
        difficulty = diffBtn.dataset.diff === 'tactical' ? 'tactical' : 'normal';
        apiRef.audio.play('click');
        updateUI();
        return;
      }
      const actBtn = ev.target.closest('[data-action]');
      if (!actBtn) return;
      const act = actBtn.dataset.action;
      if (act === 'menu') {
        apiRef.goToMenu();
      } else if (act === 'sound') {
        apiRef.audio.toggleMute();
      } else if (act === 'restart') {
        apiRef.audio.play('click');
        startNewGame();
      } else if (act === 'rotate') {
        if (gameOver || turn !== 1) return;
        selRot = (selRot + 1) % 4;
        hintMove = null;
        apiRef.audio.play('turn');
        updateUI();
        renderBoard();
      } else if (act === 'flip') {
        if (gameOver || turn !== 1) return;
        selFlip = !selFlip;
        hintMove = null;
        apiRef.audio.play('turn');
        updateUI();
        renderBoard();
      } else if (act === 'hint') {
        triggerHint();
      } else if (act === 'pass') {
        if (gameOver || turn !== 1) return;
        passedP = true;
        apiRef.audio.play('click');
        if (passedB || usedB.every(Boolean)) {
          finishGame();
        } else {
          setFeedback('Pasaste turno. Turno del bot…');
          advanceTurn(2);
        }
      }
    };

    bound.pointerMove = (ev) => {
      if (turn !== 1 || gameOver) return;
      const pt = getCellFromClient(ev.clientX, ev.clientY);
      if ((pt && (!hoverCell || pt.r !== hoverCell.r || pt.c !== hoverCell.c)) || (!pt && hoverCell)) {
        hoverCell = pt;
        renderBoard();
      }
    };

    bound.pointerLeave = () => {
      if (hoverCell) {
        hoverCell = null;
        renderBoard();
      }
    };

    bound.pointerUp = (ev) => {
      if (ev.button !== undefined && ev.button !== 0) return;
      if (performance.now() - lastTouchTs < 350 && ev.type === 'mousedown') return;
      const pt = getCellFromClient(ev.clientX, ev.clientY);
      if (pt) tryPlaceAt(pt.r, pt.c);
    };

    bound.touchStart = (ev) => {
      lastTouchTs = performance.now();
      if (!ev.touches || !ev.touches[0]) return;
      ev.preventDefault();
      hoverCell = getCellFromClient(ev.touches[0].clientX, ev.touches[0].clientY);
      renderBoard();
    };

    bound.touchMove = (ev) => {
      if (!ev.touches || !ev.touches[0]) return;
      ev.preventDefault();
      const pt = getCellFromClient(ev.touches[0].clientX, ev.touches[0].clientY);
      if (pt && (!hoverCell || pt.r !== hoverCell.r || pt.c !== hoverCell.c)) {
        hoverCell = pt;
        renderBoard();
      }
    };

    bound.touchEnd = (ev) => {
      lastTouchTs = performance.now();
      ev.preventDefault();
      const t = (ev.changedTouches && ev.changedTouches[0]) || null;
      const pt = t ? getCellFromClient(t.clientX, t.clientY) : hoverCell;
      if (pt) tryPlaceAt(pt.r, pt.c);
    };

    bound.keydown = (ev) => {
      const k = ev.key.toLowerCase();
      if (k === 'm') { apiRef.audio.toggleMute(); return; }
      if (gameOver) {
        if (k === 'enter' || k === ' ') { ev.preventDefault(); startNewGame(); }
        return;
      }
      if (turn !== 1) return;
      if (k === 'r') {
        selRot = (selRot + 1) % 4;
        hintMove = null;
        apiRef.audio.play('turn');
        updateUI();
        renderBoard();
      } else if (k === 'f') {
        selFlip = !selFlip;
        hintMove = null;
        apiRef.audio.play('turn');
        updateUI();
        renderBoard();
      } else if (k === 'h') {
        triggerHint();
      } else if (k === 'enter' && hintMove) {
        ev.preventDefault();
        if (validatePlacement(1, hintMove.cells, hintMove.r0, hintMove.c0).ok) {
          placePiece(1, hintMove.pieceIdx, hintMove.cells, hintMove.r0, hintMove.c0);
          setFeedback('Turno del bot…');
          advanceTurn(2);
        }
      }
    };

    bound.resize = () => resizeCanvas();

    rootEl.addEventListener('click', bound.click);
    if (window.PointerEvent) {
      canvas.addEventListener('pointermove', bound.pointerMove);
      canvas.addEventListener('pointerleave', bound.pointerLeave);
      canvas.addEventListener('pointerup', bound.pointerUp);
    } else {
      canvas.addEventListener('mousemove', bound.pointerMove);
      canvas.addEventListener('mouseleave', bound.pointerLeave);
      canvas.addEventListener('mousedown', bound.pointerUp);
      canvas.addEventListener('touchstart', bound.touchStart, { passive: false });
      canvas.addEventListener('touchmove', bound.touchMove, { passive: false });
      canvas.addEventListener('touchend', bound.touchEnd, { passive: false });
    }
    window.addEventListener('keydown', bound.keydown);
    window.addEventListener('resize', bound.resize);

    startNewGame();
    resizeCanvas();
  }

  function destroy() {
    clearTimeout(botTimer);
    botTimer = null;
    document.body.classList.remove('in-game');
    if (unsubMute) { unsubMute(); unsubMute = null; }
    if (rootEl) rootEl.removeEventListener('click', bound.click);
    if (canvas) {
      canvas.removeEventListener('pointermove', bound.pointerMove);
      canvas.removeEventListener('pointerleave', bound.pointerLeave);
      canvas.removeEventListener('pointerup', bound.pointerUp);
      canvas.removeEventListener('mousemove', bound.pointerMove);
      canvas.removeEventListener('mouseleave', bound.pointerLeave);
      canvas.removeEventListener('mousedown', bound.pointerUp);
      canvas.removeEventListener('touchstart', bound.touchStart);
      canvas.removeEventListener('touchmove', bound.touchMove);
      canvas.removeEventListener('touchend', bound.touchEnd);
    }
    window.removeEventListener('keydown', bound.keydown);
    window.removeEventListener('resize', bound.resize);
    if (rootEl && rootEl.parentNode) rootEl.parentNode.removeChild(rootEl);
    rootEl = null;
    canvas = null;
    ctx = null;
    ui = {};
  }

  return { init, destroy };
}
