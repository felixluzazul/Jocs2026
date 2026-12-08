# Trazo Arcade

Colección ligera de 5 mini-juegos en arquitectura multipágina con recursos compartidos, construida con HTML, CSS y JavaScript puro, sin librerías externas ni recursos descargados. Funciona tanto en servidor web (Vite / Netlify) como abriendo `index.html` directamente en local (`file://`).

## Estructura del proyecto
- `index.html` — Menú principal con tarjetas, filtros y récords en vivo.
- `shared/common.css` y `shared/common.js` — Tokens de diseño, estilos de HUD/modales, almacenamiento seguro (`Storage`), sintetizador Web Audio API (`SoundFX`), iconos SVG y cargador `mountStandaloneGame`.
- `juegos/<juego>.html`, `.css` y `.js` — Página independiente y recursos propios para cada título.

## Juegos incluidos
- **Frontera** (`juegos/frontera.html`): conquista de territorio en cuadrícula 80×80 con 6 bots, capturas por *flood fill*, minimapa, partículas, sonidos sintetizados con Web Audio API y récord guardado en `localStorage`.
- **Brecha** (`juegos/brecha.html`): puertas y hordas con niveles aleatorios infinitos (puertas sublineales, gemelas excluyentes, monopuestos negativos proporcionales y puertas permeables a los disparos al llegar a su máximo), táctica de tiro en abanico y reparto por objetivo, líderes (último 1/10) con armas equipables, láseres continuos sin límite al superar 60 disp./s, bloqueos físicos desde el nivel 41, control de velocidad (`↑`/`↓` o táctil), jefes tras superar todas las puertas con hordas cada 5 segundos proporcionales al nivel, rondas Bonus cada 3 niveles y mejoras permanentes en `localStorage`.
- **Pulso** (`juegos/pulso.html`): rompecabezas de cadenas de luz con 20 niveles (modos *Cruz*, *Fila y columna* y *Mixto*), pistas óptimas, estrellas y modo infinito en `localStorage`.
- **Mosaico** (`juegos/mosaico.html`): duelo geométrico por turnos en tablero 12×12 con 14 piezas por jugador contra un bot (*Normal* y *Táctico*), sugerencias e historial en `localStorage`.
- **Refugio** (`juegos/refugio.html`): *idle arcade* sin fin de economía circular invernal con turnos escalonados de 8h/8h/8h (4 entregas visibles por turno), **horno autoalimentado sin trabajo** (toma automáticamente el combustible más abundante del almacén), refugio comunitario gratuito, **reparto y obras por desempleados** (si nadie recoge el muelle de una sede, sus propios trabajadores llevan la producción al almacén), 3 solares de vivienda donde **los inquilinos compran y llevan su propio combustible**, 10 sedes con **Escuela** (XP inicial 3/6/10 y límite arquitectónico) y **Comercio Exterior** (exporta excedentes >60d, importa por trueque o monedas y gestiona caravanas automáticas más lentas entre núcleos lejanos, mientras los almacenes que se tocan comparten stock al instante), **inversión en campos de explotación** (+25%/+55%/+90%), XP progresiva (0–25), mejoras del líder (mochila, botas, trineo/carreta y radio de almacén), exploradores escalados por distancia, grupos de expansión, minimapa interactivo y autoguardado en `localStorage`.

## Despliegue en GitHub y Netlify
1. Sube este proyecto a un repositorio de GitHub (`index.html`, `shared/`, `juegos/` y `netlify.toml`).
2. En Netlify, pulsa **Add new site → Import an existing project** y selecciona tu repositorio.
3. Netlify leerá `netlify.toml` automáticamente y publicará `dist/` con `index.html`, `shared/` y `juegos/` en pocos segundos.

## Cómo añadir un juego nuevo
1. Crea `juegos/<id>.html`, `juegos/<id>.css` y `juegos/<id>.js` enlazando `../shared/common.css` y `../shared/common.js`, y monta tu fábrica con `mountStandaloneGame(createTuJuego, "../index.html")`.
2. Añade su tarjeta en el array `GAMES` dentro de `index.html` con el mismo `id`, descripción, miniatura SVG y `bestRecord()`.
3. Usa `api.goToMenu()`, `api.audio` y `api.storage` para integrarte con el menú, el sonido y `localStorage`.
