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

  // ---------- Constants ----------
  const STATE = { MENU: "menu", PLAYING: "playing", OVER: "over" };
  const CYAN = "#5ce1ff";
  const GOLD = "#ffd166";
  const RED = "#ff6b6b";
  const PINK = "#ff8fd8";
  const GREEN = "#7cff6b";
  const FIRE_KEYS = [" ", "ArrowUp", "w", "W"];
  const LEFT_KEYS = ["ArrowLeft", "a", "A"];
  const RIGHT_KEYS = ["ArrowRight", "d", "D"];

  const POWER_TYPES = [
    { id: "spread", label: "S", color: GOLD, duration: 8 },
    { id: "rapid", label: "R", color: GREEN, duration: 8 },
    { id: "shield", label: "H", color: PINK, duration: 0 },
  ];

  // ---------- Game state ----------
  let state = STATE.MENU;
  let score = 0;
  let lives = 3;
  let level = 1;
  let best = 0;

  let ship;
  let bullets = [];
  let enemyBullets = [];
  let rocks = [];
  let particles = [];
  let stars = [];
  let trails = [];
  let powerups = [];
  let upgrades = { spread: 0, rapid: 0, shield: 0 };
  let enemy = null;
  let enemyTimer = 12;
  let spawnTimer = 0;
  let shotCooldown = 0;
  let invulnerable = 0;
  let lastTime = 0;

  // ---------- Input ----------
  const keys = {};
  let pointerX = null;
  let firing = false;

  window.addEventListener("keydown", (e) => {
    if ([...LEFT_KEYS, ...RIGHT_KEYS, ...FIRE_KEYS].includes(e.key)) {
      e.preventDefault();
    }
    keys[e.key] = true;

    if (e.key === " " && state !== STATE.PLAYING) startGame();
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
    enemyBullets = [];
    rocks = [];
    particles = [];
    trails = [];
    powerups = [];
    upgrades = { spread: 0, rapid: 0, shield: 0 };
    enemy = null;
    enemyTimer = 12;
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

  // Applies one hit to the ship. Returns false if the ship is still invulnerable.
  function damageShip() {
    if (invulnerable > 0) return false;
    if (upgrades.shield > 0) {
      upgrades.shield = 0;
      burst(ship.x, ship.y, PINK, 20);
    } else {
      lives -= 1;
      burst(ship.x, ship.y, RED, 26);
    }
    invulnerable = 1.5;
    return true;
  }

  // ---------- Spawning ----------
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

  function dropPowerup(x, y) {
    const type = POWER_TYPES[Math.floor(Math.random() * POWER_TYPES.length)];
    powerups.push({ x, y, vy: 90, r: 10, type, taken: false });
  }

  function maybeDropPowerup(x, y) {
    if (Math.random() <= 0.18) dropPowerup(x, y);
  }

  function spawnEnemy() {
    const hp = 8 + level * 2;
    enemy = {
      x: W / 2,
      y: -40,
      w: 64,
      h: 40,
      targetY: 90,
      dir: Math.random() < 0.5 ? -1 : 1,
      speed: 110 + level * 10,
      hp,
      maxHp: hp,
      fireTimer: 1.2,
      flash: 0,
    };
  }

  function fireEnemyVolley() {
    const dx = ship.x - enemy.x;
    const dy = ship.y - enemy.y;
    const dist = Math.hypot(dx, dy) || 1;
    const speed = 240 + level * 15;
    const vx = (dx / dist) * speed;
    const vy = (dy / dist) * speed;
    enemyBullets.push({ x: enemy.x, y: enemy.y + enemy.h / 2, vx, vy, r: 4 });

    // From level 3, also fire a second shot angled slightly off.
    if (level >= 3) {
      const a = 0.25;
      enemyBullets.push({
        x: enemy.x,
        y: enemy.y + enemy.h / 2,
        vx: vx * Math.cos(a) - vy * Math.sin(a),
        vy: vx * Math.sin(a) + vy * Math.cos(a),
        r: 4,
      });
    }
  }

  // ---------- Update ----------
  function updateEnemy(dt) {
    if (!enemy) {
      enemyTimer -= dt;
      if (enemyTimer <= 0) spawnEnemy();
      return;
    }

    // Slide in from the top, then patrol side to side.
    if (enemy.y < enemy.targetY) {
      enemy.y += 80 * dt;
    } else {
      enemy.x += enemy.dir * enemy.speed * dt;
      const minX = enemy.w / 2 + 10;
      const maxX = W - enemy.w / 2 - 10;
      if (enemy.x < minX) {
        enemy.x = minX;
        enemy.dir = 1;
      }
      if (enemy.x > maxX) {
        enemy.x = maxX;
        enemy.dir = -1;
      }

      enemy.fireTimer -= dt;
      if (enemy.fireTimer <= 0) {
        fireEnemyVolley();
        enemy.fireTimer = Math.max(0.6, 1.4 - level * 0.08);
      }
    }

    enemy.flash = Math.max(0, enemy.flash - dt * 4);

    // Ramming the enemy hurts the ship too.
    const dx = ship.x - enemy.x;
    const dy = ship.y - enemy.y;
    if (
      Math.abs(dx) < enemy.w / 2 + ship.w * 0.3 &&
      Math.abs(dy) < enemy.h / 2 + ship.h * 0.3
    ) {
      damageShip();
    }
  }

  function update(dt) {
    // Background stars drift down.
    for (const s of stars) {
      s.y += s.speed * dt;
      if (s.y > H) {
        s.y = 0;
        s.x = Math.random() * W;
      }
    }

    // Ship movement: smooth pointer follow, or keyboard.
    let dir = 0;
    if (LEFT_KEYS.some((k) => keys[k])) dir -= 1;
    if (RIGHT_KEYS.some((k) => keys[k])) dir += 1;

    if (pointerX !== null) {
      const POINTER_RESPONSE = 18;
      const follow = 1 - Math.exp(-POINTER_RESPONSE * dt);
      ship.x += (pointerX - ship.x) * follow;
    } else {
      ship.x += dir * ship.speed * dt;
    }
    ship.x = Math.max(ship.w / 2, Math.min(W - ship.w / 2, ship.x));

    // Engine exhaust trail.
    trails.push({
      x: ship.x + (Math.random() - 0.5) * 4,
      y: ship.y + ship.h * 0.5,
      life: 1,
      size: 2 + Math.random() * 2,
    });
    for (const t of trails) {
      t.life -= dt * 2.5;
      t.y += 40 * dt;
    }
    trails = trails.filter((t) => t.life > 0);

    // Timed upgrades count down. Shield is not timed; it lasts until it blocks a hit.
    upgrades.spread = Math.max(0, upgrades.spread - dt);
    upgrades.rapid = Math.max(0, upgrades.rapid - dt);

    // Firing.
    shotCooldown -= dt;
    const wantsToFire = FIRE_KEYS.some((k) => keys[k]) || firing;
    if (wantsToFire && shotCooldown <= 0) {
      const wingX = ship.w * 0.45;
      const wingY = ship.y - ship.h * 0.2;
      bullets.push({ x: ship.x - wingX, y: wingY, vx: 0, vy: 520, trail: [] });
      bullets.push({ x: ship.x + wingX, y: wingY, vx: 0, vy: 520, trail: [] });
      if (upgrades.spread > 0) {
        const noseY = ship.y - ship.h * 0.5;
        bullets.push({ x: ship.x, y: noseY, vx: -140, vy: 500, trail: [] });
        bullets.push({ x: ship.x, y: noseY, vx: 140, vy: 500, trail: [] });
      }
      shotCooldown = upgrades.rapid > 0 ? 0.11 : 0.22;
    }

    for (const b of bullets) {
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 6) b.trail.shift();
      b.y -= b.vy * dt;
      b.x += (b.vx || 0) * dt;
    }
    bullets = bullets.filter(
      (b) => b.y > -10 && b.x > -10 && b.x < W + 10 && !b.hit
    );

    // Spawning rocks gets faster as the level goes up.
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

    // Enemy ship and its bullets.
    updateEnemy(dt);
    for (const b of enemyBullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    enemyBullets = enemyBullets.filter(
      (b) => b.y < H + 20 && b.y > -20 && b.x > -20 && b.x < W + 20
    );

    // Player bullets hitting the enemy.
    if (enemy) {
      for (const b of bullets) {
        if (b.hit) continue;
        if (
          Math.abs(b.x - enemy.x) < enemy.w / 2 &&
          Math.abs(b.y - enemy.y) < enemy.h / 2
        ) {
          b.hit = true;
          enemy.hp -= 1;
          enemy.flash = 1;
          score += 5;
          burst(b.x, b.y, GOLD, 6);
          if (enemy.hp <= 0) {
            score += 150;
            burst(enemy.x, enemy.y, RED, 40);
            dropPowerup(enemy.x, enemy.y);
            enemy = null;
            enemyTimer = 12 + Math.random() * 6;
            break;
          }
        }
      }
    }

    // Enemy bullets hitting the ship.
    for (const b of enemyBullets) {
      const dx = ship.x - b.x;
      const dy = ship.y - b.y;
      const reach = b.r + ship.w * 0.35;
      if (dx * dx + dy * dy < reach * reach) {
        b.hit = true;
        damageShip();
      }
    }
    enemyBullets = enemyBullets.filter((b) => !b.hit);

    // Player bullets hitting rocks.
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
            burst(r.x, r.y, CYAN, 14);
            maybeDropPowerup(r.x, r.y);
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
    for (const r of rocks) {
      const dx = ship.x - r.x;
      const dy = ship.y - r.y;
      const reach = r.r + ship.w * 0.4;
      if (dx * dx + dy * dy < reach * reach && damageShip()) {
        r.hp = 0;
        break;
      }
    }
    rocks = rocks.filter((r) => r.hp > 0);

    if (lives <= 0) {
      updateHud();
      endGame();
      return;
    }

    // Power-ups drift down and are collected on touch.
    for (const p of powerups) {
      p.y += p.vy * dt;
      const dx = ship.x - p.x;
      const dy = ship.y - p.y;
      const reach = p.r + ship.w * 0.5;
      if (!p.taken && dx * dx + dy * dy < reach * reach) {
        p.taken = true;
        if (p.type.id === "shield") upgrades.shield = 1;
        else upgrades[p.type.id] = p.type.duration;
        burst(p.x, p.y, p.type.color, 18);
      }
    }
    powerups = powerups.filter((p) => !p.taken && p.y < H + 20);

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
      ctx.globalAlpha = 0.5 + s.size * 0.4;
      ctx.fillRect(s.x, s.y, s.size, s.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawTrails() {
    ctx.fillStyle = CYAN;
    for (const t of trails) {
      ctx.globalAlpha = Math.max(0, t.life) * 0.6;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.size * t.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawRock(r) {
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(r.angle);
    ctx.fillStyle = "rgba(92, 225, 255, 0.06)";
    ctx.strokeStyle = r.hp > 1 ? "#ffffff" : CYAN;
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 10;
    ctx.lineWidth = 1.5;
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

  function drawPowerups() {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 12px system-ui, sans-serif";
    for (const p of powerups) {
      ctx.shadowColor = p.type.color;
      ctx.shadowBlur = 14;
      ctx.strokeStyle = p.type.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = p.type.color;
      ctx.fillText(p.type.label, p.x, p.y + 1);
    }
    ctx.restore();
  }

  function drawEnemy() {
    if (!enemy) return;
    const { w, h } = enemy;
    ctx.save();
    ctx.translate(enemy.x, enemy.y);

    // Hull: a downward-pointing fighter that faces the player.
    ctx.fillStyle = enemy.flash > 0 ? "#ffffff" : "#ff5577";
    ctx.shadowColor = "#ff5577";
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w / 2, -h / 4);
    ctx.lineTo(w * 0.18, -h * 0.1);
    ctx.lineTo(w * 0.18, -h / 2);
    ctx.lineTo(-w * 0.18, -h / 2);
    ctx.lineTo(-w * 0.18, -h * 0.1);
    ctx.lineTo(-w / 2, -h / 4);
    ctx.closePath();
    ctx.fill();

    // Dark canopy.
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#2a0a18";
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.09, h * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Health bar above the enemy.
    const barY = enemy.y - h / 2 - 10;
    const pct = Math.max(0, enemy.hp / enemy.maxHp);
    ctx.fillStyle = "rgba(255, 255, 255, 0.15)";
    ctx.fillRect(enemy.x - w / 2, barY, w, 4);
    ctx.fillStyle = "#ff5577";
    ctx.fillRect(enemy.x - w / 2, barY, w * pct, 4);
  }

  function drawEnemyBullets() {
    ctx.fillStyle = PINK;
    ctx.shadowColor = PINK;
    ctx.shadowBlur = 10;
    for (const b of enemyBullets) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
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

    // Engine flame behind the tail.
    ctx.shadowColor = CYAN;
    ctx.shadowBlur = 16;
    ctx.fillStyle = "rgba(92, 225, 255, 0.85)";
    ctx.beginPath();
    ctx.moveTo(-w * 0.1, hh * 0.9);
    ctx.lineTo(w * 0.1, hh * 0.9);
    ctx.lineTo(0, hh + h * 0.35 * flicker);
    ctx.closePath();
    ctx.fill();

    // Jet body with swept wings and tail fins.
    ctx.shadowBlur = 14;
    ctx.fillStyle = "#dff6ff";
    ctx.strokeStyle = CYAN;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -hh);
    ctx.lineTo(w * 0.12, -hh * 0.35);
    ctx.lineTo(w * 0.12, hh * 0.1);
    ctx.lineTo(hw, hh * 0.55);
    ctx.lineTo(hw, hh * 0.72);
    ctx.lineTo(w * 0.12, hh * 0.4);
    ctx.lineTo(w * 0.12, hh * 0.7);
    ctx.lineTo(w * 0.3, hh);
    ctx.lineTo(0, hh * 0.7);
    ctx.lineTo(-w * 0.3, hh);
    ctx.lineTo(-w * 0.12, hh * 0.7);
    ctx.lineTo(-w * 0.12, hh * 0.4);
    ctx.lineTo(-hw, hh * 0.72);
    ctx.lineTo(-hw, hh * 0.55);
    ctx.lineTo(-w * 0.12, hh * 0.1);
    ctx.lineTo(-w * 0.12, -hh * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cockpit canopy.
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

  function drawShield() {
    if (upgrades.shield <= 0 || state !== STATE.PLAYING) return;
    ctx.save();
    ctx.strokeStyle = PINK;
    ctx.shadowColor = PINK;
    ctx.shadowBlur = 12;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ship.x, ship.y, ship.w * 0.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawBullets() {
    ctx.shadowColor = CYAN;
    ctx.shadowBlur = 12;
    for (const b of bullets) {
      const n = b.trail.length;
      ctx.fillStyle = CYAN;
      for (let i = 0; i < n; i++) {
        ctx.globalAlpha = ((i + 1) / (n + 1)) * 0.5;
        ctx.fillRect(b.trail[i].x - 1, b.trail[i].y - 1, 2, 2);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(b.x - 1.5, b.y - 9, 3, 14);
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
    drawTrails();
    for (const r of rocks) drawRock(r);
    drawPowerups();
    drawEnemy();
    drawEnemyBullets();
    if (state === STATE.PLAYING) {
      drawShip();
      drawShield();
    }
    drawBullets();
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
