// input.js — keyboard turns. Arrows/WASD/numpad move or bump-attack;
// single letters are the verbs gear gives you. One press, one turn.

const MOVES = {
  ArrowUp: [0, -1], KeyW: [0, -1], Numpad8: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1], Numpad2: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], Numpad4: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0], Numpad6: [1, 0],
  Numpad7: [-1, -1], Numpad9: [1, -1], Numpad1: [-1, 1], Numpad3: [1, 1],
};

const VERBS = {
  Period: 'brace', Space: 'wait', KeyF: 'shove', KeyT: 'throw',
  KeyR: 'bell', KeyE: 'eat', KeyH: 'herb', KeyL: 'flare',
};

export function actionForEvent(event) {
  if (event.code === 'Slash' && event.shiftKey) return { type: 'help' };
  if (event.code === 'Escape') return { type: 'help' };
  if (event.code === 'KeyN') return { type: 'new-seed' };
  if (MOVES[event.code]) {
    const [dx, dy] = MOVES[event.code];
    return { type: 'move', dx, dy };
  }
  if (VERBS[event.code]) return { type: VERBS[event.code] };
  return null;
}

export function createInput(handler) {
  window.addEventListener('keydown', (event) => {
    const action = actionForEvent(event);
    if (!action) return;
    event.preventDefault();
    handler(action);
  });
  // Clicking a neighbouring tile also moves/attacks: mouse as a courtesy,
  // keyboard remains the game's native tongue.
  return {
    clickToAction(state, tileX, tileY) {
      const dx = Math.sign(tileX - state.player.x);
      const dy = Math.sign(tileY - state.player.y);
      if (!dx && !dy) return { type: 'brace' };
      if (Math.max(Math.abs(tileX - state.player.x),
        Math.abs(tileY - state.player.y)) > 1) return null;
      return { type: 'move', dx, dy };
    },
  };
}
