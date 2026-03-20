const MOUSE_SENSITIVITY = 0.002;
const PITCH_MIN = -Math.PI / 4;
const PITCH_MAX = Math.PI / 3;

export function setupControls(canvas) {
  const state = {
    keys: {
      forward: false,
      backward: false,
      left: false,
      right: false,
      jump: false,
      run: false,
      talk: false,
    },
    yaw: 0,
    pitch: 0.3,
    locked: false,
  };

  // --- Pointer lock ---
  canvas.addEventListener("click", () => {
    if (!state.locked) canvas.requestPointerLock();
  });

  document.addEventListener("pointerlockchange", () => {
    state.locked = document.pointerLockElement === canvas;
  });

  // --- Mouse look (pointer lock + right-click drag fallback) ---
  let dragging = false;

  canvas.addEventListener("mousedown", (e) => {
    if (e.button === 2) {
      dragging = true;
      e.preventDefault();
    }
  });

  document.addEventListener("mouseup", (e) => {
    if (e.button === 2) dragging = false;
  });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  document.addEventListener("mousemove", (e) => {
    if (!state.locked && !dragging) return;
    state.yaw -= e.movementX * MOUSE_SENSITIVITY;
    state.pitch += e.movementY * MOUSE_SENSITIVITY;
    state.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, state.pitch));
  });

  // --- Keyboard ---
  const keyMap = {
    KeyW: "forward",
    KeyS: "backward",
    KeyA: "left",
    KeyD: "right",
    ArrowUp: "forward",
    ArrowDown: "backward",
    ArrowLeft: "left",
    ArrowRight: "right",
    Space: "jump",
    ShiftLeft: "run",
    ShiftRight: "run",
    KeyT: "talk",
  };

  document.addEventListener("keydown", (e) => {
    const action = keyMap[e.code];
    if (action) {
      state.keys[action] = true;
      e.preventDefault();
    }
  });

  document.addEventListener("keyup", (e) => {
    const action = keyMap[e.code];
    if (action) {
      state.keys[action] = false;
      e.preventDefault();
    }
  });

  return state;
}
