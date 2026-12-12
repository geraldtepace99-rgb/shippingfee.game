(() => {
  // ---------- DOM ----------
  const canvas = document.getElementById("canvas");
  const ctx = canvas.getContext("2d");
  const overlay = document.getElementById("overlay");
  const titleEl = document.getElementById("title");
  const messageEl = document.getElementById("message");
  const startButton = document.getElementById("startButton");
  const scoreEl = document.getElementById("score");
  const levelEl = document.getElementById("level");
  const livesEl = document.getElementById("lives");

  // ---------- Constants ----------
  const STATE = { MENU: "menu", PLAYING: "playing", OVER: "over" };
  const BEST_KEY = "asteroidDodgeBest";
  const FIRE_KEYS = [" ", "ArrowUp", "w", "W"];
  const LEFT_KEYS = ["ArrowLeft", "a", "A"];
  const RIGHT_KEYS = ["ArrowRight", "d", "D"];
  const ALL_GAME_KEYS = [...FIRE_KEYS, ...LEFT_KEYS, ...RIGHT_KEYS];
  const SHIP_SPEED = 380;
  const SHOT_INTERVAL = 0.22;
  const BULLET_SPEED = 520;
  const INVULNERABLE_TIME = 1.5;
  const DRAG_DEADZONE = 4;

  // ---------- Game state ----------
  let W = 0;
  let H = 0;
  let state = STATE.MENU;
  let score = 0;
  let lives = 3;
  let level = 1;
  let best = loadBest();

  let ship = { x: 0, y: 0, w: 34, h: 28 };
  let bullets = [];
  let rocks = [];
  let particles = [];
  let stars = [];
  let spawnTimer = 0;
  let shotCooldown = 0;
  let invulnerable = 0;
  let lastTime = 0;

  // ---------- Input ----------
  const keys = {};
  let pointerX = null;
  let firing = false;

  window.addEventListener("keydown", (e) => {
    if (ALL_GAME_KEYS.includes(e.key)) e.preventDefault();
    keys[e.key] = true;

    // Ignore auto-repeat so holding Space through a death doesn't restart the game.
    if (e.key === " " && !e.repeat && state !== STATE.PLAYING) {
      startGame();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys[e.key] = false;
  });

  // If the window loses focus, keyup never fires, so clear held input.
  window.addEventListener("blur", () => {
    for (const k in keys) keys[k] = false;
    pointerX = null;
    firing = false;
  });

  function getCanvasX(e) {
    return e.clientX - canvas.getBoundingClientRect().left;
  }

  canvas.addEventListener("pointerdown", (e) => {
    pointerX = getCanvasX(e);
    firing = true;
    if (state !== STATE.PLAYING) startGame();
  });

  canvas.addEventListener("pointermove", (e) => {
    if (pointerX !== null) pointerX = getCanvasX(e);
  });

  window.addEventListener("pointerup", () => {
    pointerX = null;
    firing = false;
  });

  startButton.addEventListener("click", startGame);

  // ---------- Best score storage ----------
  function loadBest() {
    try {
      return Number(localStorage.getItem(BEST_KEY)) || 0;
    } catch (e) {
      return 0;
    }
  }

  function saveBest() {
    if (score > best) {
      best = score;
      try {
        localStorage.setItem(BEST_KEY, String(best));
      } catch (e) {
        // Storage unavailable; keep the best score in memory only.
      }
    }
  }

  // ---------- Canvas sizing ----------
  function
