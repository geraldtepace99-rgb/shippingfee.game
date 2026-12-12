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

  // ---------- Canvas sizing ----------
  let W = 0;
  let H = 0;

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    W = rect.width;
    H = rect.height;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ---------- Game state ----------
  const STATE = { MENU: "menu", PLAYING: "playing", OVER: "over" };
  let state = STATE.MENU;
  let score = 0;
  let lives = 3;
  let level = 1;
  let best = 0;

  let ship;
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

  const FIRE_KEYS = [" ", "ArrowUp", "w", "W"];
  const LEFT_KEYS = ["ArrowLeft", "a", "A"];
  const RIGHT_KEYS = ["ArrowRight", "d", "D"];

  window.addEventListener("keydown", (e) => {
    if ([...LEFT_KEYS, ...RIGHT_KEYS, ...FIRE_KEYS].includes(e.key)) {
      e.preventDefault();
    }
    keys[e.key] = true;

    if (e.key === " ") {
      if (state !== STATE.PLAYING) startGame();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys[e.key] = false;
  });

  function getCanvasX(e) {
    const rect = canvas.getBoundingClientRect();
    return e.clientX - rect.left;
  }

  canvas.addEventListener("pointerdown", (e) => {
    pointerX = getCanvasX(e);
    firing = true;
  });

  canvas.addEventListener("pointermove", (e) => {
    if (pointerX !== null) pointerX = getCanvasX(e);
  });

  window.addEventListener("pointerup", () => {
    pointerX = null;
    firing = false;
  });

  startButton.addEventListener("click", startGame);

  // ---------- Storage (best score) ----------
  try {
    best = Number(localStorage.getItem("asteroidDodgeBest")) || 0;
  } catch (e) {
    best = 0;
  }

  function saveBest() {
    if (score > best) {
      best = score;
      try {
        localStorage.setItem("asteroidDodgeBest", String(best));
      } catch (e) {
        // Storage unavailable; keep the score in memory only.
      }
    }
  }

  // ---------- Helpers ----------
  function makeStars() {
    return Array.from({ length: 70 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      size: Math.random() * 1.6 + 0.4,
      speed: Math.random() * 40 + 20,
    }));
  }

  function updateHud() {
    scoreEl.textContent = "Score: " + score;
    levelEl.textContent = "Level " + level;
    livesEl.textContent = lives > 0 ? "♥".repeat(lives) : "✕";
  }

  function resetGame() {
    ship = { x: W / 2, y: H - 60, w: 34, h: 28, speed: 380 };
    bullets = [];
    rocks = [];
    particles = [];
    spawnTimer = 0;
    shotCooldown = 0;
    invulnerable = 0;
    score = 0;
    lives = 3;
    level = 1;
    updateHud();
  }

  function startGame() {
    resetGame();
    state = STATE.PLAYING;
    overlay.classList.add("hidden");
  }

  function endGame() {
    const isNewBest = score > best;
    saveBest();
    state = STATE.OVER;
    titleEl.textContent = "GAME OVER";
    messageEl.textContent =
      "Final score: " + score + (isNewBest ? "  •  New best!" : "") + "\nBest: " + best;
    startButton.textContent = "Play again";
    overlay.classList.remove("hidden");
  }

  // ---------- Spawning and effects ----------
  function spawnRock() {
    const size = 14 + Math.random() * 22;
    const speed = (60 + Math.random() * 60) * (1 + (level - 1) * 0.15);
    rocks.push({
      x: size + Math.random() * (W - size * 2),
      y: -size,
      r: size,
      vy: speed,
      spin: (Math.random() - 0.5) * 2,
      angle: Math.random() * Math.PI * 2,
      hp: size > 26 ? 2 : 1,
    });
  }

  function burst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 150 + 40;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        color,
      });
    }
  }

  // ---------- Update ----------
  function update(dt) {
    // Background stars drift down.
    for (const s of stars) {
      s.y += s.speed * dt;
      if (s.y > H) {
        s.y = 0;
        s.x = Math.random() * W;
      }
    }

    // Ship movement: keyboard, or drag toward the pointer.
    let dir = 0;
    if (LEFT_KEYS.some((k) => keys[k])) dir -= 1;
    if (RIGHT_KEYS.some((k) => keys[k])) dir += 1;
    if (pointerX !== null) {
      const diff = pointerX - ship.x;
      dir = Math.abs(diff) > 4 ? Math.sign(diff) : 0;
    }
    ship.x += dir * ship.speed * dt;
    ship.x = Math.max(ship.w / 2, Math.min(W - ship.w / 2, ship.x));

    // Firing.
    shotCooldown -= dt;
    const wantsToFire = FIRE_KEYS.some((k) => keys[k]) || firing;
    if (wantsToFire && shotCooldown <= 0) {
      bullets.push({ x: ship.x, y: ship.y - ship.h / 2, vy: 520 });
      shotCooldown = 0.22;
    }

    for (const b of bullets) b.y -= b.vy * dt;
    bullets = bullets.filter((b) => b.y > -10 && !b.hit);

    // Spawning gets faster as the level goes up.
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnRock();
      const interval = Math.max(0.35, 1.1 - level * 0.08);
      spawnTimer = interval * (0.6 + Math.random() * 0.8);
    }

    // Move rocks.
    for (const r of rocks) {
      r.y += r.vy * dt;
      r.angle += r.spin * dt;
    }

    // Bullets hitting rocks.
    for (const b of bullets) {
      for (const r of rocks) {
        if (r.hp <= 0) continue;
        const dx = b.x - r.x;
        const dy = b.y - r.y;
        if (dx * dx + dy * dy < r.r * r.r) {
          b.hit = true;
          r.hp -= 1;
          if (r.hp <= 0) {
            score += Math.round(r.r);
            burst(r.x, r.y, "#ffd166", 14);
          } else {
            burst(r.x, r.y, "#cfd8ff", 6);
          }
          break;
        }
      }
    }

    // Rocks that slip past lose a few points.
    rocks = rocks.filter((r) => {
      if (r.hp <= 0) return false;
      if (r.y - r.r > H) {
        score = Math.max(0, score - 2);
        return false;
      }
      return true;
    });

    // Rocks hitting the ship.
    invulnerable -= dt;
    if (invulnerable <= 0) {
      for (const r of rocks) {
        const dx = ship.x - r.x;
        const dy = ship.y - r.y;
        const reach = r.r + ship.w * 0.4;
        if (dx * dx + dy * dy < reach * reach) {
          lives -= 1;
          burst(ship.x, ship.y, "#ff6b6b", 26);
          r.hp = 0;
          invulnerable = 1.5;
          break;
        }
      }
      rocks = rocks.filter((r) => r.hp > 0);
    }

    if (lives <= 0) {
      updateHud();
      endGame();
      return;
    }

    // Level goes up every 300 points.
    level = 1 + Math.floor(score / 300);

    // Particles fade out.
    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt * 1.8;
    }
    particles = particles.filter((p) => p.life > 0);

    updateHud();
  }

  // ---------- Drawing ----------
  function drawStars() {
    ctx.fillStyle = "#fff";
    for (const s of stars) {
      ctx.globalAlpha = 0.35 + s.size * 0.3;
      ctx.fillRect(s.x, s.y, s.size, s.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawRock(r) {
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(r.angle);
    ctx.fillStyle = r.hp > 1 ? "#7d6e8f" : "#8a7f6a";
    ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    const sides = 9;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const rr = r.r * (0.78 + 0.22 * Math.sin(i * 2.3 + r.r));
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawShip() {
  // Blink while invulnerable.
  const blinkOff = invulnerable > 0 && Math.floor(invulnerable * 12) % 2 === 0;
  if (blinkOff) return;

  const hw = ship.w / 2;
  const hh = ship.h / 2;
  const w = ship.w;
  const h = ship.h;
  const flicker = 0.6 + 0.4 * Math.sin(performance.now() / 40);

  ctx.save();
  ctx.translate(ship.x, ship.y);

  // Engine flame (behind the tail)
  ctx.shadowColor = "#5ce1ff";
  ctx.shadowBlur = 16;
  ctx.fillStyle = "rgba(92, 225, 255, 0.85)";
  ctx.beginPath();
  ctx.moveTo(-w * 0.1, hh * 0.9);
  ctx.lineTo(w * 0.1, hh * 0.9);
  ctx.lineTo(0, hh + h * 0.35 * flicker);
  ctx.closePath();
  ctx.fill();

  // Jet body: nose, swept wings, and tail fins
  ctx.shadowBlur = 14;
  ctx.shadowColor = "#5ce1ff";
  ctx.fillStyle = "#dff6ff";
  ctx.strokeStyle = "#5ce1ff";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -hh);                      // nose
  ctx.lineTo(w * 0.12, -hh * 0.35);        // right fuselage
  ctx.lineTo(w * 0.12, hh * 0.1);          // wing root (front)
  ctx.lineTo(hw, hh * 0.55);               // right wingtip (front)
  ctx.lineTo(hw, hh * 0.72);               // right wingtip (back)
  ctx.lineTo(w * 0.12, hh * 0.4);          // wing root (back)
  ctx.lineTo(w * 0.12, hh * 0.7);          // right fuselage (rear)
  ctx.lineTo(w * 0.3, hh);                 // right tail fin
  ctx.lineTo(0, hh * 0.7);                 // tail notch
  ctx.lineTo(-w * 0.3, hh);                // left tail fin
  ctx.lineTo(-w * 0.12, hh * 0.7);         // left fuselage (rear)
  ctx.lineTo(-w * 0.12, hh * 0.4);         // wing root (back)
  ctx.lineTo(-hw, hh * 0.72);              // left wingtip (back)
  ctx.lineTo(-hw, hh * 0.55);              // left wingtip (front)
  ctx.lineTo(-w * 0.12, hh * 0.1);         // wing root (front)
  ctx.lineTo(-w * 0.12, -hh * 0.35);       // left fuselage
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cockpit canopy
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#0b3a5c";
  ctx.beginPath();
  ctx.ellipse(0, -hh * 0.25, w * 0.09, hh * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
  ctx.beginPath();
  ctx.ellipse(-w * 0.03, -hh * 0.32, w * 0.03, hh * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

  function drawBullets() {
    ctx.fillStyle = "#ffd166";
    ctx.shadowColor = "#ffd166";
    ctx.shadowBlur = 8;
    for (const b of bullets) {
      ctx.fillRect(b.x - 2, b.y - 8, 4, 12);
    }
    ctx.shadowBlur = 0;
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, 3, 3);
    }
    ctx.globalAlpha = 1;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    drawStars();
    for (const r of rocks) drawRock(r);
    drawBullets();
    if (state === STATE.PLAYING) drawShip();
    drawParticles();
  }

  // ---------- Main loop ----------
  function loop(now) {
    const dt = Math.min(0.05, (now - (lastTime || now)) / 1000);
    lastTime = now;

    if (state === STATE.PLAYING) update(dt);
    draw();

    requestAnimationFrame(loop);
  }

  // ---------- Init ----------
  function init() {
    resizeCanvas();
    stars = makeStars();
    ship = { x: W / 2, y: H - 60, w: 34, h: 28, speed: 380 };
    updateHud();
    window.addEventListener("resize", () => {
      resizeCanvas();
      stars = makeStars();
    });
    requestAnimationFrame(loop);
  }

  init();
})();
