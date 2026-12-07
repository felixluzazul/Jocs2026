"use strict";

/* ============================================================================
   TRAZO ARCADE — Recursos compartidos (Storage, ICONS, SoundFX, helpers)
   Compatible con servidor web (Vite/Netlify) y apertura local file://
   ============================================================================ */

/* ===================================================================
   UTILIDADES COMPARTIDAS (Almacenamiento seguro y Web Audio API)
   =================================================================== */

const REDUCED_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Envoltorio seguro sobre localStorage (evita errores en modo privado/iframes). */
const Storage = {
  get(key, fallback = null) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw === null ? fallback : raw;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, String(value));
    } catch {
      // Ignorar si el navegador restringe almacenamiento
    }
  },
  remove(key) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignorar si el navegador restringe almacenamiento
    }
  }
};

/** Iconos SVG ligeros para controles de interfaz. */
const ICONS = {
  soundOn:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
  soundOff:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>',
  back:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>',
  pause:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
  play:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
  lock:
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>'
};

/**
 * Sintetizador minimalista con Web Audio API (sin archivos de audio).
 * Se inicializa en el primer gesto del usuario para cumplir la política del navegador.
 */
const SoundFX = (() => {
  let ctx = null;
  let muted = Storage.get('trazo_arcade_muted', '0') === '1';
  const listeners = new Set();

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freqStart, freqEnd, duration, type = 'sine', volume = 0.08, delay = 0) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  return {
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      Storage.set('trazo_arcade_muted', muted ? '1' : '0');
      if (!muted) this.play('click');
      listeners.forEach((fn) => fn(muted));
      return muted;
    },
    onMuteChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    play(kind, intensity = 1) {
      if (muted) return;
      switch (kind) {
        case 'click':
          tone(520, 620, 0.055, 'triangle', 0.045);
          break;
        case 'locked':
          tone(210, 175, 0.09, 'triangle', 0.04);
          break;
        case 'turn':
          tone(290, 345, 0.028, 'sine', 0.022);
          break;
        case 'capture': {
          // Acorde suave que sube de brillo según el tamaño capturado
          const boost = Math.min(1.45, 1 + intensity * 0.012);
          tone(392 * boost, 415 * boost, 0.14, 'triangle', 0.065, 0);
          tone(523.25 * boost, 523.25 * boost, 0.17, 'sine', 0.06, 0.04);
          if (intensity >= 18) {
            tone(659.25 * boost, 659.25 * boost, 0.22, 'sine', 0.055, 0.085);
          }
          if (intensity >= 55) {
            tone(783.99 * boost, 880 * boost, 0.28, 'triangle', 0.05, 0.13);
          }
          break;
        }
        case 'kill':
          tone(220, 140, 0.11, 'triangle', 0.09, 0);
          tone(523.25, 659.25, 0.14, 'sine', 0.08, 0.03);
          tone(783.99, 1046.5, 0.2, 'triangle', 0.07, 0.09);
          break;
        case 'death':
          tone(320, 115, 0.28, 'sawtooth', 0.045, 0);
          tone(200, 72, 0.34, 'triangle', 0.075, 0.05);
          break;
        case 'victory':
          [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
            tone(n, n, 0.26, 'triangle', 0.07, i * 0.09);
          });
          break;
        case 'shoot':
          tone(660, 420, 0.028, 'triangle', 0.016);
          break;
        case 'gateHit': {
          const p = 360 + Math.min(1, Math.max(0, intensity)) * 240;
          tone(p, p * 1.08, 0.032, 'sine', 0.022);
          break;
        }
        case 'gateUp':
          tone(587.33, 783.99, 0.08, 'triangle', 0.045);
          break;
        case 'gateFlip':
          tone(440, 554.37, 0.09, 'triangle', 0.06, 0);
          tone(659.25, 880, 0.14, 'sine', 0.06, 0.05);
          break;
        case 'gateGood':
          tone(523.25, 659.25, 0.12, 'triangle', 0.065, 0);
          tone(783.99, 1046.5, 0.16, 'sine', 0.055, 0.045);
          break;
        case 'gateBad':
          tone(210, 120, 0.15, 'triangle', 0.065);
          break;
        case 'enemyPop':
          tone(310, 190, 0.04, 'sine', 0.026);
          break;
        case 'bossHit':
          tone(150, 95, 0.045, 'triangle', 0.03);
          break;
        case 'upgrade':
          tone(523.25, 523.25, 0.08, 'triangle', 0.055, 0);
          tone(659.25, 783.99, 0.14, 'sine', 0.055, 0.055);
          break;
        case 'chop':
          tone(185, 88, 0.085, 'triangle', 0.085);
          break;
        case 'pick':
          tone(760, 420, 0.07, 'triangle', 0.055);
          break;
        case 'splash':
          tone(320, 580, 0.12, 'sine', 0.055, 0);
          tone(520, 740, 0.12, 'triangle', 0.04, 0.04);
          break;
        case 'fire':
          tone(170, 260, 0.14, 'sine', 0.06, 0);
          tone(330, 440, 0.16, 'triangle', 0.045, 0.04);
          break;
        case 'alert':
          tone(880, 1174.66, 0.13, 'sine', 0.065);
          break;
        case 'pulseFlip': {
          const base = 310 + Math.min(1, Math.max(0, intensity)) * 310;
          tone(base, base * 1.12, 0.065, 'triangle', 0.05);
          break;
        }
        case 'orbitJump':
          tone(intensity > 0 ? 340 : 480, intensity > 0 ? 540 : 300, 0.075, 'sine', 0.048);
          break;
        case 'orbPick': {
          const mult = Math.min(1.8, 1 + Math.max(0, intensity - 1) * 0.09);
          tone(523.25 * mult, 659.25 * mult, 0.11, 'triangle', 0.06);
          break;
        }
        case 'graze':
          tone(780, 1040, 0.06, 'sine', 0.035);
          break;
        case 'shieldBreak':
          tone(420, 140, 0.22, 'sawtooth', 0.05, 0);
          tone(640, 260, 0.18, 'triangle', 0.05, 0.03);
          break;
        case 'tilePlace':
          tone(intensity > 0 ? 390 : 280, intensity > 0 ? 490 : 240, 0.08, 'triangle', 0.06);
          break;
        case 'pickup': {
          const f = 420 + Math.min(14, Math.max(0, intensity)) * 22;
          tone(f, f * 1.18, 0.055, 'sine', 0.042);
          break;
        }
        case 'drop':
        case 'dropItem': {
          const f = 360 + Math.min(12, Math.max(0, intensity)) * 28;
          tone(f, f * 1.25, 0.075, 'triangle', 0.052);
          break;
        }
        case 'coin':
        case 'coinTick':
          tone(740, 880, 0.032, 'sine', 0.025);
          break;
        case 'score':
          tone(520, 780, 0.11, 'triangle', 0.055);
          break;
        case 'start':
          tone(440, 660, 0.12, 'triangle', 0.055);
          break;
        default:
          break;
      }
    }
  };
})();

/** Toast discreto para avisos en menú o juego. */
let _toastTimer = null;
function showToast(message) {
  const toastEl = document.getElementById("toast");
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.classList.add("is-visible");
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => {
    toastEl.classList.remove("is-visible");
  }, 2200);
}

/** Escapa texto seguro para atributos y contenido HTML. */
function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Monta un juego en su página independiente y gestiona salida/autoguardado. */
function mountStandaloneGame(createGameFn, menuHref) {
  const mountEl = document.getElementById("game-mount");
  if (!mountEl || typeof createGameFn !== "function") return null;
  const backUrl = menuHref || "../index.html";
  const instance = createGameFn();
  let destroyed = false;

  function cleanup() {
    if (destroyed) return;
    destroyed = true;
    try {
      instance.destroy();
    } catch (_) {
      // Evitar errores durante cierre de pestaña
    }
  }

  window.addEventListener("pagehide", cleanup);
  window.addEventListener("beforeunload", cleanup);

  instance.init(mountEl, {
    audio: SoundFX,
    storage: Storage,
    goToMenu() {
      SoundFX.play("click");
      cleanup();
      window.location.href = backUrl;
    },
  });

  return {
    instance,
    destroy: cleanup,
  };
}

window.TrazoShared = {
  REDUCED_MOTION,
  Storage,
  ICONS,
  SoundFX,
  showToast,
  escapeHtml,
  mountStandaloneGame,
};
