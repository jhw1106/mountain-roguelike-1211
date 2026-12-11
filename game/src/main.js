// main.js — boot: seed from the URL (?seed=N), screenshot scenes
// (?shot=encounter|gear|return|end), keyboard turns, click-to-step.
// Turn-based, so there is no animation loop to feed: draw after each turn.
import { createGame, act } from './game.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';
import { MAP } from './config.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) && seedParam > 0
  ? seedParam : Math.floor(Math.random() * 90000) + 1;
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
let state = shot ? stageShot(shot, seed) : createGame(seed);
let showHelp = false;

function draw() {
  renderer.draw(state, showHelp);
  const region = state.world.regions[state.regionIndex];
  status.textContent =
    `Region ${state.regionIndex + 1} of 9, ${region.name}. ` +
    `HP ${state.player.hp}. ${state.log[state.log.length - 1] || ''}`;
}

const input = createInput((action) => {
  if (action.type === 'help') { showHelp = !showHelp; draw(); return; }
  if (action.type === 'new-seed') {
    const next = Math.floor(Math.random() * 90000) + 1;
    window.location.search = `?seed=${next}`;
    return;
  }
  if (showHelp) { showHelp = false; draw(); return; }
  act(state, action);
  draw();
});

canvas.addEventListener('click', (event) => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const tileX = Math.floor(((event.clientX - rect.left) * scaleX - MAP.x) / MAP.tileW);
  const tileY = Math.floor(((event.clientY - rect.top) * scaleY - MAP.y) / MAP.tileH);
  const action = input.clickToAction(state, tileX, tileY);
  if (action) { act(state, action); draw(); }
});

draw();
if (shot) {
  // Paint twice so fonts settle, then tell the screenshotter we are ready.
  requestAnimationFrame(() => { draw(); window.__shotReady = true; });
}
