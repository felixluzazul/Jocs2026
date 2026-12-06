# Trazo Arcade

Colección ligera de mini-juegos en un único archivo HTML (`index.html`), construida con HTML, CSS y JavaScript puro, sin librerías externas ni recursos descargados.

## Juegos incluidos
- **Frontera** (disponible): conquista de territorio en cuadrícula 80×80 con 6 bots, capturas por *flood fill*, minimapa, partículas, sonidos sintetizados con Web Audio API y récord guardado en `localStorage`.
- **Brecha** (disponible): puertas y hordas con generador aleatorio de niveles infinitos (cada vez más largos según el nivel), jefe final, puertas mejorables con balas (azules, rojas y doradas), monedas y mejoras permanentes en `localStorage`.
- **Brasa** (disponible): supervivencia invernal de 30 días con 5 minijuegos (*Caza*, *Tala*, *Mina de carbón*, *Pesca en hielo* y *Expedición*), mejoras de edificios, eventos nocturnos y guardado automático en `localStorage`.
- **Pulso** (disponible): rompecabezas de cadenas de luz con 20 niveles (modos *Cruz*, *Fila y columna* y *Mixto*), pistas óptimas, estrellas y modo infinito en `localStorage`.
- **Órbita** (disponible): arcade gravitatorio de un toque con 3 anillos, combos, roces cercanos, escudo, inversión de giro y récord en `localStorage`.
- **Mosaico** (disponible): duelo geométrico por turnos en tablero 12×12 con 14 piezas por jugador contra un bot (*Normal* y *Táctico*), sugerencias e historial en `localStorage`.
- **Refugio** (disponible): *idle arcade* de supervivencia invernal en vista cenital con 4 zonas de recolección (*madera*, *pescado*, *carbón* y *carne*), pila visual en la espalda, horno, cocina, almacén, 12 mejoras en el suelo, 3 ayudantes NPC y récord en `localStorage`.

## Despliegue en GitHub y Netlify

### Opción A — Subir el repositorio completo (automático)
1. Sube este proyecto a un repositorio de GitHub.
2. En Netlify, pulsa **Add new site → Import an existing project** y selecciona tu repositorio.
3. Netlify leerá `netlify.toml` automáticamente y publicará `dist/index.html` en pocos segundos.

### Opción B — Repositorio mínimo de un solo archivo
1. Crea un repositorio en GitHub que contenga únicamente `index.html` (y opcionalmente `netlify.toml`).
2. Conéctalo en Netlify dejando el **Build command** vacío y **Publish directory** en `.` (si no incluyes `netlify.toml`).

## Cómo añadir un juego nuevo
1. Abre `index.html` y localiza el array `GAMES` dentro de `<script>`.
2. Añade (o desbloquea) una entrada con `status: 'available'` e implementa `init(container, api)` y `destroy()`.
3. Usa `api.goToMenu()`, `api.audio` y `api.storage` para integrarte con el menú, el sonido y `localStorage`.
