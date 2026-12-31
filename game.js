(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // Virtual coordinate space: all gameplay objects live inside 1280x720
  const WORLD = {
    WIDTH: 1280,
    HEIGHT: 720,
  };

  const CONFIG = {
    LOADING_DURATION: 1.2,
    FADE_DURATION: 0.4,
    BUBBLE_COUNT: 28,
    MOTE_COUNT: 42,
    EMBER_COUNT: 30,
    COMPRESS_DURATION: 0.22,
    RELEASE_DURATION: 0.42,
    BLADDER_COOLDOWN: 0.6,
    HEARTH_MIN_TEMP: 0,
    HEARTH_MAX_TEMP: 100,
    HEARTH_BOOST: 14,
    LEVEL1_HOLD_TARGET: 3.0,
    LEVEL2_HOLD_TARGET: 5.0,
    LEVEL3_HOLD_TARGET: 6.0,
  };

  const VICTORY_BUTTONS = {
    continue: { x: 420, y: 415, width: 195, height: 46, radius: 10 },
    restart: { x: 665, y: 415, width: 195, height: 46, radius: 10 },
  };

  const LEVEL_SELECT_BUTTONS = [
    { level: 1, x: 46, y: 20, width: 42, height: 28, radius: 6, label: "L1" },
    { level: 2, x: 96, y: 20, width: 42, height: 28, radius: 6, label: "L2" },
    { level: 3, x: 146, y: 20, width: 42, height: 28, radius: 6, label: "L3" },
  ];

  const BRIEFING_BUTTON = { x: 520, y: 415, width: 240, height: 46, radius: 10 };

  function createBladders() {
    return BLADDER_POSITIONS.map((pos) => ({
      x: pos.x,
      y: pos.y,
      phase: "idle", // "idle" | "compress" | "release"
      phaseTimer: 0,
      cooldown: 0,
      shakeTimer: 0,
    }));
  }

  function createHearths(level = 1) {
    const rate = level === 1 ? 1.6 : level === 2 ? 2.8 : 3.0;
    return [
      { x: 300, y: 265, label: "PORT HEARTH", temp: 52, safeMin: 40, safeMax: 75, coolingRate: rate, surge: 0 },
      { x: 640, y: 265, label: "MAIN HEARTH", temp: 56, safeMin: 40, safeMax: 75, coolingRate: rate, surge: 0 },
      { x: 980, y: 265, label: "STARBOARD HEARTH", temp: level === 1 ? 34 : 48, safeMin: 40, safeMax: 75, coolingRate: rate, surge: 0 },
    ];
  }

  const COMPRESS_BUTTON = {
    x: 520,
    y: 652,
    width: 240,
    height: 44,
    radius: 10,
  };

  const HEARTH_POSITIONS = [
    { x: 300, y: 265, label: "PORT HEARTH" },
    { x: 640, y: 265, label: "MAIN HEARTH" },
    { x: 980, y: 265, label: "STARBOARD HEARTH" },
  ];

  const BLADDER_POSITIONS = [
    { x: 300, y: 600 },
    { x: 640, y: 600 },
    { x: 980, y: 600 },
  ];

  function createConveyorLanes() {
    return [
      { y: 395, height: 42, speed: 48, dir: 1 },
      { y: 475, height: 42, speed: 38, dir: -1 },
    ];
  }

  const BALLAST_LANE = {
    y: 416,
    minX: 145,
    maxX: 1135,
    dangerX: 575,
    dangerWidth: 130,
    warnDistance: 140,
  };

  function createBallast(y = BALLAST_LANE.y, x = 200, vx = 92) {
    return {
      x,
      y,
      radius: 17,
      vx,
      rotation: 0,
      warningActive: false,
    };
  }

  const state = {
    width: 0,
    height: 0,
    dpr: 1,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    time: 0,
    lastTimestamp: 0,
    loadingProgress: 0,
    phase: "loading", // "loading" | "fading" | "ready"
    fadeAlpha: 1,
    bubbles: [],
    motes: [],
    embers: [],
    pipePuffs: [],
    airPulses: [],
    feedbacks: [],
    hearths: createHearths(1),
    bladders: createBladders(),
    ballast: createBallast(),
    ballast2: createBallast(496, 1080, -82),
    conveyors: createConveyorLanes(),
    level: 1,
    activationCount: 0,
    conveyorNotice: { text: "", timer: 0 },
    level2HoldTimer: 0,
    loseReason: "",
    selectedHearth: 1, // Start at Main Hearth so selecting Bladder 1 is an active step
    hoveredBladder: -1,
    pressedBladder: -1,
    hoveredButton: false,
    pressedButton: false,
    tutorial: {
      step: 0, // 0: select bladder 1, 1: compress, 2: read bars, 3: hold all 3 safe, 4: victory
      readTimer: 0,
      holdTimer: 0,
      hint: "",
    },
    hoveredVictoryBtn: null,
    player: {
      x: BLADDER_POSITIONS[1].x - 86,
      targetX: BLADDER_POSITIONS[1].x - 86,
      y: 590,
    },
  };

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  }

  function randomRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function initEntities() {
    state.bubbles = Array.from({ length: CONFIG.BUBBLE_COUNT }, () => ({
      x: randomRange(40, WORLD.WIDTH - 40),
      y: randomRange(0, WORLD.HEIGHT),
      radius: randomRange(2, 5.5),
      speed: randomRange(22, 55),
      wobbleAmp: randomRange(4, 12),
      wobbleFreq: randomRange(1.2, 2.6),
      phase: randomRange(0, Math.PI * 2),
      alpha: randomRange(0.15, 0.45),
    }));

    state.motes = Array.from({ length: CONFIG.MOTE_COUNT }, () => ({
      x: randomRange(0, WORLD.WIDTH),
      y: randomRange(0, WORLD.HEIGHT),
      radius: randomRange(1, 2.5),
      vx: randomRange(-10, 10),
      vy: randomRange(-8, 8),
      pulseSpeed: randomRange(1.0, 2.5),
      phase: randomRange(0, Math.PI * 2),
      hue: Math.random() > 0.3 ? 188 : 38,
    }));

    state.embers = Array.from({ length: CONFIG.EMBER_COUNT }, (_, i) => {
      const hearth = HEARTH_POSITIONS[i % HEARTH_POSITIONS.length];
      return {
        hearthIndex: i % HEARTH_POSITIONS.length,
        x: hearth.x + randomRange(-36, 36),
        y: hearth.y + randomRange(-10, 15),
        vy: randomRange(18, 42),
        vx: randomRange(-12, 12),
        life: randomRange(0, 1),
        size: randomRange(1.5, 3.5),
      };
    });
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = Math.max(1, Math.floor(rect.width));
    state.height = Math.max(1, Math.floor(rect.height));

    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);

    state.scale = Math.min(state.width / WORLD.WIDTH, state.height / WORLD.HEIGHT);
    state.offsetX = (state.width - WORLD.WIDTH * state.scale) * 0.5;
    state.offsetY = (state.height - WORLD.HEIGHT * state.scale) * 0.5;
  }

  function clientToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left - state.offsetX) / state.scale;
    const y = (clientY - rect.top - state.offsetY) / state.scale;
    return { x, y };
  }

  function hitTestBladder(wx, wy) {
    for (let i = 0; i < BLADDER_POSITIONS.length; i++) {
      const b = BLADDER_POSITIONS[i];
      const dx = (wx - b.x) / 62;
      const dy = (wy - b.y) / 44;
      if (dx * dx + dy * dy <= 1) {
        return i;
      }
    }
    return -1;
  }

  function startLevel(level) {
    state.level = level;
    state.hearths = createHearths(level);
    state.bladders = createBladders();
    state.ballast = createBallast();
    state.ballast2 = createBallast(496, 1080, -82);
    if (level === 2) {
      state.ballast.vx = 78;
    } else if (level === 3) {
      state.ballast.vx = 88;
      state.ballast2.vx = -82;
    }
    state.conveyors = createConveyorLanes();
    state.activationCount = 0;
    state.conveyorNotice.timer = 0;
    state.level2HoldTimer = 0;
    state.loseReason = "";
    state.selectedHearth = 1;
    state.player.x = BLADDER_POSITIONS[1].x - 86;
    state.player.targetX = BLADDER_POSITIONS[1].x - 86;
    state.airPulses = [];
    state.pipePuffs = [];
    state.feedbacks = [];
    state.tutorial.step = level === 1 ? 0 : 3;
    state.tutorial.readTimer = 0;
    state.tutorial.holdTimer = 0;
    state.tutorial.hint = "";
    state.phase = "briefing";
  }

  function hitTestRect(wx, wy, rect) {
    return wx >= rect.x && wx <= rect.x + rect.width && wy >= rect.y && wy <= rect.y + rect.height;
  }

  function hitTestButton(wx, wy) {
    return hitTestRect(wx, wy, COMPRESS_BUTTON);
  }

  function selectHearth(index) {
    if (index < 0 || index >= HEARTH_POSITIONS.length) return;
    state.selectedHearth = index;
    state.player.targetX = BLADDER_POSITIONS[index].x - 86;

    if (state.tutorial.step === 0 && index === 0) {
      state.tutorial.step = 1;
    }
  }

  function playGentleAlert() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!state.audioCtx) state.audioCtx = new AudioCtx();
      const osc = state.audioCtx.createOscillator();
      const gain = state.audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, state.audioCtx.currentTime);
      gain.gain.setValueAtTime(0.03, state.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, state.audioCtx.currentTime + 0.14);
      osc.connect(gain);
      gain.connect(state.audioCtx.destination);
      osc.start();
      osc.stop(state.audioCtx.currentTime + 0.15);
    } catch {
      // Ignore audio errors if autoplay policy blocks it
    }
  }

  function addFeedback(x, y, text, color) {
    state.feedbacks.push({
      x,
      y,
      text,
      color,
      life: 0,
      maxLife: 0.9,
    });
  }

  function triggerCompress() {
    if (state.phase !== "ready") return;

    const idx = state.selectedHearth;
    const bladder = state.bladders[idx];
    const hearth = state.hearths[idx];

    if (bladder.cooldown > 0) {
      bladder.shakeTimer = 0.25;
      addFeedback(bladder.x, bladder.y - 54, "RECHARGING!", "#ff785a");
      return;
    }

    bladder.phase = "compress";
    bladder.phaseTimer = CONFIG.COMPRESS_DURATION;
    bladder.cooldown = CONFIG.BLADDER_COOLDOWN;

    // Level 2 & 3: forgiving route-blockage check for the center hearth (idx === 1)
    const activeBallasts = state.level === 3 ? [state.ballast, state.ballast2] : [state.ballast];
    const isRouteBlocked =
      state.level >= 2 &&
      idx === 1 &&
      activeBallasts.some(
        (b) =>
          b.x >= BALLAST_LANE.dangerX + 20 &&
          b.x <= BALLAST_LANE.dangerX + BALLAST_LANE.dangerWidth - 20
      );

    if (isRouteBlocked) {
      bladder.shakeTimer = 0.25;
      addFeedback(bladder.x, bladder.y - 54, "ROUTE BLOCKED — WAIT OR SWITCH!", "#ffd166");
      state.tutorial.hint = "Center route blocked by ballast! Wait for it to pass or select Hearth [1] / [3].";
      return;
    }

    hearth.temp = Math.max(
      CONFIG.HEARTH_MIN_TEMP,
      Math.min(CONFIG.HEARTH_MAX_TEMP, hearth.temp + CONFIG.HEARTH_BOOST)
    );
    hearth.surge = 1;

    addFeedback(bladder.x, bladder.y - 54, `AIR SURGE +${CONFIG.HEARTH_BOOST}°`, "#8cf0ff");

    state.activationCount += 1;
    if (state.activationCount % 3 === 0) {
      for (const lane of state.conveyors) {
        lane.dir *= -1;
      }
      state.ballast.vx *= -1;
      state.ballast2.vx *= -1;
      state.conveyorNotice.text = "3rd BELLOWS PUMP — CONVEYORS REVERSED!";
      state.conveyorNotice.timer = 2.2;
    }

    if (state.tutorial.step === 1 && idx === 0) {
      state.tutorial.step = 2;
      state.tutorial.readTimer = 0;
    }

    // Visible air pulse travelling up the brass pipe into the hearth
    state.airPulses.push({
      x: bladder.x,
      y: bladder.y - 40,
      targetY: hearth.y + 40,
      speed: 520,
      radius: 11,
    });

    for (let i = 0; i < 6; i++) {
      state.pipePuffs.push({
        x: bladder.x + randomRange(-5, 5),
        y: bladder.y - 45 - i * 10,
        vy: randomRange(320, 400),
        life: 0,
        maxLife: 0.72,
        size: randomRange(3, 6),
      });
    }
  }

  function update(dt) {
    state.time += dt;

    if (state.phase === "loading") {
      state.loadingProgress = Math.min(1, state.loadingProgress + dt / CONFIG.LOADING_DURATION);
      if (state.loadingProgress >= 1) {
        state.phase = "fading";
      }
    } else if (state.phase === "fading") {
      state.fadeAlpha = Math.max(0, state.fadeAlpha - dt / CONFIG.FADE_DURATION);
      if (state.fadeAlpha <= 0) {
        state.phase = "briefing";
      }
    }

    for (const b of state.bubbles) {
      b.y -= b.speed * dt;
      if (b.y < -20) {
        b.y = WORLD.HEIGHT + 20;
        b.x = randomRange(40, WORLD.WIDTH - 40);
      }
    }

    for (const m of state.motes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.x < 0) m.x = WORLD.WIDTH;
      if (m.x > WORLD.WIDTH) m.x = 0;
      if (m.y < 0) m.y = WORLD.HEIGHT;
      if (m.y > WORLD.HEIGHT) m.y = 0;
    }

    for (const e of state.embers) {
      e.life += dt * 0.9;
      e.x += (e.vx + Math.sin(state.time * 4 + e.life * 6) * 8) * dt;
      e.y -= e.vy * dt;
      if (e.life >= 1) {
        const hearth = HEARTH_POSITIONS[e.hearthIndex];
        e.life = 0;
        e.x = hearth.x + randomRange(-32, 32);
        e.y = hearth.y + randomRange(-8, 12);
      }
    }

    // Smooth player movement & per-bladder state machine
    state.player.x += (state.player.targetX - state.player.x) * Math.min(1, dt * 12);
    state.conveyorNotice.timer = Math.max(0, state.conveyorNotice.timer - dt);

    for (const b of state.bladders) {
      b.cooldown = Math.max(0, b.cooldown - dt);
      b.shakeTimer = Math.max(0, b.shakeTimer - dt);

      if (b.phase === "compress") {
        b.phaseTimer -= dt;
        if (b.phaseTimer <= 0) {
          b.phase = "release";
          b.phaseTimer = CONFIG.RELEASE_DURATION;
        }
      } else if (b.phase === "release") {
        b.phaseTimer -= dt;
        if (b.phaseTimer <= 0) {
          b.phase = "idle";
          b.phaseTimer = 0;
        }
      }
    }

    for (let i = state.airPulses.length - 1; i >= 0; i--) {
      const p = state.airPulses[i];
      p.y -= p.speed * dt;
      if (p.y <= p.targetY) {
        state.airPulses.splice(i, 1);
      }
    }

    for (let i = state.feedbacks.length - 1; i >= 0; i--) {
      const f = state.feedbacks[i];
      f.life += dt;
      f.y -= 28 * dt;
      if (f.life >= f.maxLife) {
        state.feedbacks.splice(i, 1);
      }
    }

    for (const h of state.hearths) {
      h.surge = Math.max(0, h.surge - dt * 1.8);
      if (state.phase === "ready") {
        h.temp = Math.max(
          CONFIG.HEARTH_MIN_TEMP,
          Math.min(CONFIG.HEARTH_MAX_TEMP, h.temp - h.coolingRate * dt)
        );
      }
    }

    // Cannon-ballast movement & lane blocker collision
    if (state.phase === "ready") {
      const ballasts = state.level === 3 ? [state.ballast, state.ballast2] : [state.ballast];
      for (const b of ballasts) {
        b.x += b.vx * dt;
        b.rotation += (b.vx / b.radius) * dt;

        if (b.x - b.radius <= BALLAST_LANE.minX) {
          b.x = BALLAST_LANE.minX + b.radius;
          b.vx = Math.abs(b.vx);
        } else if (b.x + b.radius >= BALLAST_LANE.maxX) {
          b.x = BALLAST_LANE.maxX - b.radius;
          b.vx = -Math.abs(b.vx);
        }

        const dangerStart = BALLAST_LANE.dangerX;
        const dangerEnd = BALLAST_LANE.dangerX + BALLAST_LANE.dangerWidth;
        const distToDanger =
          b.x < dangerStart ? dangerStart - b.x : b.x > dangerEnd ? b.x - dangerEnd : 0;
        const wasWarning = b.warningActive;
        b.warningActive = distToDanger <= BALLAST_LANE.warnDistance;
        if (b.warningActive && !wasWarning && state.level >= 2) {
          playGentleAlert();
        }
      }
    }

    // Level 1 guided tutorial & objective progression
    if (state.phase === "ready") {
      // Friendly cool / hot hint
      const coolHearth = state.hearths.find((h) => h.temp < h.safeMin);
      const hotHearth = state.hearths.find((h) => h.temp > h.safeMax);
      if (coolHearth) {
        const idx = state.hearths.indexOf(coolHearth) + 1;
        state.tutorial.hint = `${coolHearth.label} is too cool — pump [${idx}]!`;
      } else if (hotHearth) {
        state.tutorial.hint = `${hotHearth.label} is too hot — let it cool!`;
      } else {
        state.tutorial.hint = "All hearths are in the safe range!";
      }

      if (state.level === 1) {
        if (state.tutorial.step === 2) {
          state.tutorial.readTimer += dt;
          if (state.tutorial.readTimer >= 2.8) {
            state.tutorial.step = 3;
          }
        } else if (state.tutorial.step === 3) {
          const allSafe = !coolHearth && !hotHearth;
          if (allSafe) {
            state.tutorial.holdTimer = Math.min(
              CONFIG.LEVEL1_HOLD_TARGET,
              state.tutorial.holdTimer + dt
            );
            if (state.tutorial.holdTimer >= CONFIG.LEVEL1_HOLD_TARGET) {
              state.tutorial.step = 4;
              state.phase = "victory";
            }
          } else {
            state.tutorial.holdTimer = Math.max(0, state.tutorial.holdTimer - dt * 0.5);
          }
        }
      } else if (state.level >= 2) {
        const extinguished = state.hearths.find((h) => h.temp <= CONFIG.HEARTH_MIN_TEMP);
        const overheated = state.hearths.find((h) => h.temp >= CONFIG.HEARTH_MAX_TEMP);
        if (extinguished) {
          state.loseReason = `${extinguished.label} went cold (0°)!`;
          state.phase = "gameover";
          return;
        }
        if (overheated) {
          state.loseReason = `${overheated.label} overheated (100°)!`;
          state.phase = "gameover";
          return;
        }

        const target = state.level === 2 ? CONFIG.LEVEL2_HOLD_TARGET : CONFIG.LEVEL3_HOLD_TARGET;
        const allSafe = !coolHearth && !hotHearth;
        if (allSafe) {
          state.level2HoldTimer = Math.min(target, state.level2HoldTimer + dt);
          if (state.level2HoldTimer >= target) {
            state.phase = "victory";
          }
        } else {
          state.level2HoldTimer = Math.max(0, state.level2HoldTimer - dt * 0.4);
        }
      }
    }

    for (let i = state.pipePuffs.length - 1; i >= 0; i--) {
      const p = state.pipePuffs[i];
      p.life += dt;
      p.y -= p.vy * dt;
      if (p.life >= p.maxLife || p.y < 285) {
        state.pipePuffs.splice(i, 1);
      }
    }
  }

  function drawAbyssalBackdrop() {
    const grad = ctx.createLinearGradient(0, 0, 0, WORLD.HEIGHT);
    grad.addColorStop(0, "#082234");
    grad.addColorStop(0.45, "#051624");
    grad.addColorStop(1, "#020910");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);

    // Subtle underwater light shafts
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const sway = Math.sin(state.time * 0.35 + i * 1.3) * 28;
      const topX = 210 + i * 280 + sway;
      const rayGrad = ctx.createLinearGradient(topX, 0, topX + 120, 460);
      rayGrad.addColorStop(0, "rgba(110, 215, 245, 0.08)");
      rayGrad.addColorStop(1, "rgba(10, 40, 60, 0)");
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(topX - 45, 0);
      ctx.lineTo(topX + 65, 0);
      ctx.lineTo(topX + 190, 460);
      ctx.lineTo(topX - 10, 460);
      ctx.closePath();
      ctx.fill();
    }
    // Pump counter, conveyor direction badge & brief reversal HUD message
    const cycleCount = state.activationCount % 3;
    const dir0 = state.conveyors[0].dir > 0 ? "→" : "←";
    const dir1 = state.conveyors[1].dir > 0 ? "→" : "←";
    ctx.fillStyle = "#dff4ff";
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "right";
    ctx.fillText(`⇄ Lanes: ${dir0} / ${dir1}   •   Reverse: ${cycleCount}/3`, WORLD.WIDTH - 46, 36);

    if (state.conveyorNotice.timer > 0) {
      const alpha = Math.min(1, state.conveyorNotice.timer / 0.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(12, 34, 48, 0.92)";
      ctx.strokeStyle = "#7ce8ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(WORLD.WIDTH / 2 - 220, 444, 440, 28, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#dff8ff";
      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.conveyorNotice.text, WORLD.WIDTH / 2, 458);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawGalleonSuperstructure() {
    // Distant upper hull ribs & railing behind the forge deck (subtle parallax)
    ctx.save();
    const parallaxX = (WORLD.WIDTH * 0.5 - state.player.x) * 0.02;
    ctx.translate(parallaxX, 0);
    ctx.fillStyle = "#0b1822";
    ctx.strokeStyle = "rgba(95, 165, 195, 0.14)";
    ctx.lineWidth = 2;

    // Upper bulwark silhouette
    ctx.beginPath();
    ctx.moveTo(40, 145);
    ctx.lineTo(1240, 145);
    ctx.lineTo(1265, 215);
    ctx.lineTo(15, 215);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Vertical timber ribs
    for (let x = 90; x <= 1190; x += 110) {
      ctx.fillStyle = "#10212e";
      ctx.fillRect(x - 8, 95, 16, 120);
      ctx.strokeStyle = "rgba(120, 185, 210, 0.12)";
      ctx.strokeRect(x - 8, 95, 16, 120);
    }

    // Hanging rigging ropes
    ctx.strokeStyle = "rgba(155, 128, 88, 0.42)";
    ctx.lineWidth = 3;
    const ropeAnchors = [140, 460, 820, 1140];
    for (let i = 0; i < ropeAnchors.length; i++) {
      const rx = ropeAnchors[i];
      const sway = Math.sin(state.time * 1.1 + i) * 6;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.quadraticCurveTo(rx + sway, 85, rx + (i % 2 === 0 ? 35 : -35), 150);
      ctx.stroke();
    }
    // Pump counter, conveyor direction badge & brief reversal HUD message
    const cycleCount = state.activationCount % 3;
    const dir0 = state.conveyors[0].dir > 0 ? "→" : "←";
    const dir1 = state.conveyors[1].dir > 0 ? "→" : "←";
    ctx.fillStyle = "#dff4ff";
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "right";
    ctx.fillText(`⇄ Lanes: ${dir0} / ${dir1}   •   Reverse: ${cycleCount}/3`, WORLD.WIDTH - 46, 36);

    if (state.conveyorNotice.timer > 0) {
      const alpha = Math.min(1, state.conveyorNotice.timer / 0.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(12, 34, 48, 0.92)";
      ctx.strokeStyle = "#7ce8ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(WORLD.WIDTH / 2 - 220, 444, 440, 28, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#dff8ff";
      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.conveyorNotice.text, WORLD.WIDTH / 2, 458);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawWoodenForgeDeck() {
    const deckTop = 205;
    const deckBottom = 695;

    ctx.save();
    // Main deck base
    const deckGrad = ctx.createLinearGradient(0, deckTop, 0, deckBottom);
    deckGrad.addColorStop(0, "#2c1c14");
    deckGrad.addColorStop(0.5, "#3a2519");
    deckGrad.addColorStop(1, "#20130d");
    ctx.fillStyle = deckGrad;

    ctx.beginPath();
    ctx.roundRect(36, deckTop, WORLD.WIDTH - 72, deckBottom - deckTop, 18);
    ctx.fill();

    // Wooden planks
    const plankHeight = 36;
    ctx.strokeStyle = "rgba(12, 7, 4, 0.65)";
    ctx.lineWidth = 2;
    for (let y = deckTop + plankHeight; y < deckBottom; y += plankHeight) {
      ctx.beginPath();
      ctx.moveTo(40, y);
      ctx.lineTo(WORLD.WIDTH - 40, y);
      ctx.stroke();

      // Subtle highlight along plank top edge
      ctx.strokeStyle = "rgba(255, 195, 130, 0.05)";
      ctx.beginPath();
      ctx.moveTo(40, y + 2);
      ctx.lineTo(WORLD.WIDTH - 40, y + 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(12, 7, 4, 0.65)";
    }

    // Staggered plank joints & iron nails
    for (let row = 0; row < 13; row++) {
      const y = deckTop + row * plankHeight;
      const offset = (row % 2) * 95;
      for (let x = 140 + offset; x < WORLD.WIDTH - 90; x += 210) {
        ctx.strokeStyle = "rgba(12, 7, 4, 0.65)";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, Math.min(y + plankHeight, deckBottom));
        ctx.stroke();

        ctx.fillStyle = "rgba(20, 14, 10, 0.75)";
        ctx.beginPath();
        ctx.arc(x - 8, y + 10, 2.2, 0, Math.PI * 2);
        ctx.arc(x - 8, y + 26, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Brass-trimmed deck border
    ctx.strokeStyle = "#8a6230";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(36, deckTop, WORLD.WIDTH - 72, deckBottom - deckTop, 18);
    ctx.stroke();
    // Pump counter, conveyor direction badge & brief reversal HUD message
    const cycleCount = state.activationCount % 3;
    const dir0 = state.conveyors[0].dir > 0 ? "→" : "←";
    const dir1 = state.conveyors[1].dir > 0 ? "→" : "←";
    ctx.fillStyle = "#dff4ff";
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "right";
    ctx.fillText(`⇄ Lanes: ${dir0} / ${dir1}   •   Reverse: ${cycleCount}/3`, WORLD.WIDTH - 46, 36);

    if (state.conveyorNotice.timer > 0) {
      const alpha = Math.min(1, state.conveyorNotice.timer / 0.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(12, 34, 48, 0.92)";
      ctx.strokeStyle = "#7ce8ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(WORLD.WIDTH / 2 - 220, 444, 440, 28, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#dff8ff";
      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.conveyorNotice.text, WORLD.WIDTH / 2, 458);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawBrassPipes() {
    ctx.save();
    for (let i = 0; i < HEARTH_POSITIONS.length; i++) {
      const h = HEARTH_POSITIONS[i];
      const b = BLADDER_POSITIONS[i];

      // Pipe shadow
      ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
      ctx.lineWidth = 18;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(b.x, b.y - 38);
      ctx.lineTo(h.x, h.y + 42);
      ctx.stroke();

      // Main brass pipe
      const pipeGrad = ctx.createLinearGradient(h.x - 10, 0, h.x + 10, 0);
      pipeGrad.addColorStop(0, "#704d1f");
      pipeGrad.addColorStop(0.45, "#d8a854");
      pipeGrad.addColorStop(1, "#5c3d16");
      ctx.strokeStyle = pipeGrad;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y - 40);
      ctx.lineTo(h.x, h.y + 40);
      ctx.stroke();

      // Pipe flanges
      const flangeYs = [345, 535];
      for (const fy of flangeYs) {
        ctx.fillStyle = "#b8873d";
        ctx.strokeStyle = "#3a250d";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(h.x - 12, fy - 5, 24, 10, 3);
        ctx.fill();
        ctx.stroke();
      }
    }
    // Pump counter, conveyor direction badge & brief reversal HUD message
    const cycleCount = state.activationCount % 3;
    const dir0 = state.conveyors[0].dir > 0 ? "→" : "←";
    const dir1 = state.conveyors[1].dir > 0 ? "→" : "←";
    ctx.fillStyle = "#dff4ff";
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "right";
    ctx.fillText(`⇄ Lanes: ${dir0} / ${dir1}   •   Reverse: ${cycleCount}/3`, WORLD.WIDTH - 46, 36);

    if (state.conveyorNotice.timer > 0) {
      const alpha = Math.min(1, state.conveyorNotice.timer / 0.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(12, 34, 48, 0.92)";
      ctx.strokeStyle = "#7ce8ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(WORLD.WIDTH / 2 - 220, 444, 440, 28, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#dff8ff";
      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.conveyorNotice.text, WORLD.WIDTH / 2, 458);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawConveyorLanes() {
    ctx.save();
    for (const lane of state.conveyors) {
      const left = 110;
      const width = WORLD.WIDTH - 220;

      // Lane trough
      ctx.fillStyle = "#161b21";
      ctx.strokeStyle = "#5b6773";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(left, lane.y, width, lane.height, 8);
      ctx.fill();
      ctx.stroke();

      // Animated conveyor slats
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(left + 3, lane.y + 3, width - 6, lane.height - 6, 6);
      ctx.clip();

      const spacing = 36;
      const offset = ((state.time * lane.speed * lane.dir) % spacing + spacing) % spacing;
      ctx.fillStyle = "#2b333c";
      for (let x = left - spacing + offset; x < left + width + spacing; x += spacing) {
        ctx.fillRect(x, lane.y + 5, 16, lane.height - 10);
      }

      // Animated direction chevrons
      const arrowSpacing = 120;
      const arrowOffset = ((state.time * lane.speed * lane.dir) % arrowSpacing + arrowSpacing) % arrowSpacing;
      ctx.strokeStyle =
        state.conveyorNotice.timer > 0 ? "rgba(124, 232, 255, 0.85)" : "rgba(216, 168, 84, 0.55)";
      ctx.lineWidth = 2.5;
      for (let x = left - arrowSpacing + arrowOffset; x < left + width + arrowSpacing; x += arrowSpacing) {
        const cy = lane.y + lane.height * 0.5;
        const d = lane.dir;
        ctx.beginPath();
        ctx.moveTo(x - 7 * d, cy - 8);
        ctx.lineTo(x + 7 * d, cy);
        ctx.lineTo(x - 7 * d, cy + 8);
        ctx.stroke();
      }
      ctx.restore();

      // Brass end caps
      ctx.fillStyle = "#9e7232";
      ctx.fillRect(left - 6, lane.y - 2, 12, lane.height + 4);
      ctx.fillRect(left + width - 6, lane.y - 2, 12, lane.height + 4);
    }
    // Pump counter, conveyor direction badge & brief reversal HUD message
    const cycleCount = state.activationCount % 3;
    const dir0 = state.conveyors[0].dir > 0 ? "→" : "←";
    const dir1 = state.conveyors[1].dir > 0 ? "→" : "←";
    ctx.fillStyle = "#dff4ff";
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "right";
    ctx.fillText(`⇄ Lanes: ${dir0} / ${dir1}   •   Reverse: ${cycleCount}/3`, WORLD.WIDTH - 46, 36);

    if (state.conveyorNotice.timer > 0) {
      const alpha = Math.min(1, state.conveyorNotice.timer / 0.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(12, 34, 48, 0.92)";
      ctx.strokeStyle = "#7ce8ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(WORLD.WIDTH / 2 - 220, 444, 440, 28, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#dff8ff";
      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.conveyorNotice.text, WORLD.WIDTH / 2, 458);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawBallastAndLane() {
    const b = state.ballast;
    const laneY = BALLAST_LANE.y;

    ctx.save();

    // Danger zone highlight on the upper conveyor lane
    const dzX = BALLAST_LANE.dangerX;
    const dzW = BALLAST_LANE.dangerWidth;
    const warnPulse = b.warningActive ? 0.55 + 0.45 * Math.sin(state.time * 10) : 0.2;

    ctx.fillStyle = `rgba(255, 90, 50, ${0.14 + warnPulse * 0.22})`;
    ctx.fillRect(dzX, laneY - 19, dzW, 38);
    ctx.strokeStyle = `rgba(255, 135, 70, ${0.35 + warnPulse * 0.55})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(dzX, laneY - 19, dzW, 38);

    // Warning marker & gentle route pulse when ballast approaches danger zone
    if (b.warningActive) {
      ctx.fillStyle = `rgba(255, 200, 75, ${0.65 + warnPulse * 0.35})`;
      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText("⚠ BALLAST CROSSING — CENTER ROUTE", dzX + dzW / 2, laneY - 26);

      if (state.level === 2) {
        ctx.strokeStyle = `rgba(255, 190, 75, ${0.25 + warnPulse * 0.45})`;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(640, 305);
        ctx.lineTo(640, 560);
        ctx.stroke();
      }
    }

    // Lane end blockers
    ctx.fillStyle = "#5a432b";
    ctx.strokeStyle = "#d8a854";
    ctx.lineWidth = 2;
    ctx.fillRect(BALLAST_LANE.minX - 10, laneY - 18, 10, 36);
    ctx.strokeRect(BALLAST_LANE.minX - 10, laneY - 18, 10, 36);
    ctx.fillRect(BALLAST_LANE.maxX, laneY - 18, 10, 36);
    ctx.strokeRect(BALLAST_LANE.maxX, laneY - 18, 10, 36);

    // Cannon-ballast iron sphere
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rotation);

    const ballGrad = ctx.createRadialGradient(-5, -5, 3, 0, 0, b.radius);
    ballGrad.addColorStop(0, "#7c8996");
    ballGrad.addColorStop(0.6, "#343c45");
    ballGrad.addColorStop(1, "#14181c");
    ctx.fillStyle = ballGrad;
    ctx.strokeStyle = "#0b0e12";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rolling band highlight
    ctx.strokeStyle = "rgba(216, 168, 84, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-b.radius + 4, 0);
    ctx.lineTo(b.radius - 4, 0);
    ctx.stroke();

    // Pump counter, conveyor direction badge & brief reversal HUD message
    const cycleCount = state.activationCount % 3;
    const dir0 = state.conveyors[0].dir > 0 ? "→" : "←";
    const dir1 = state.conveyors[1].dir > 0 ? "→" : "←";
    ctx.fillStyle = "#dff4ff";
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "right";
    ctx.fillText(`⇄ Lanes: ${dir0} / ${dir1}   •   Reverse: ${cycleCount}/3`, WORLD.WIDTH - 46, 36);

    if (state.conveyorNotice.timer > 0) {
      const alpha = Math.min(1, state.conveyorNotice.timer / 0.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(12, 34, 48, 0.92)";
      ctx.strokeStyle = "#7ce8ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(WORLD.WIDTH / 2 - 220, 444, 440, 28, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#dff8ff";
      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.conveyorNotice.text, WORLD.WIDTH / 2, 458);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawHearths() {
    for (let i = 0; i < state.hearths.length; i++) {
      const h = state.hearths[i];
      const surge = h.surge;
      const isSelected = state.selectedHearth === i;
      const tempRatio = (h.temp - CONFIG.HEARTH_MIN_TEMP) / (CONFIG.HEARTH_MAX_TEMP - CONFIG.HEARTH_MIN_TEMP);
      const flicker = 0.85 + 0.15 * Math.sin(state.time * 7.5 + i * 2.1) + surge * 0.35;

      ctx.save();
      // Warm forge radial glow
      const glow = ctx.createRadialGradient(h.x, h.y + 5, 12, h.x, h.y + 5, 155 * flicker);
      glow.addColorStop(0, `rgba(255, 145, 45, ${(0.22 + tempRatio * 0.32) + surge * 0.3})`);
      glow.addColorStop(0.5, "rgba(235, 85, 20, 0.16)");
      glow.addColorStop(1, "rgba(235, 85, 20, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(h.x, h.y + 5, 155 * flicker, 0, Math.PI * 2);
      ctx.fill();

      // Iron & brick hearth body
      ctx.fillStyle = "#262224";
      ctx.strokeStyle = isSelected ? "#ffb84d" : "#5c4d45";
      ctx.lineWidth = isSelected ? 4 : 3;
      ctx.beginPath();
      ctx.roundRect(h.x - 64, h.y - 48, 128, 92, 12);
      ctx.fill();
      ctx.stroke();

      // Hearth arch opening
      ctx.fillStyle = "#120806";
      ctx.beginPath();
      ctx.arc(h.x, h.y + 12, 36, Math.PI, 0);
      ctx.lineTo(h.x + 36, h.y + 34);
      ctx.lineTo(h.x - 36, h.y + 34);
      ctx.closePath();
      ctx.fill();

      // Glowing ember bed & animated flame
      const flameH = 10 + tempRatio * 24 + Math.sin(state.time * 9 + i) * 4 + surge * 20;
      const flameGrad = ctx.createLinearGradient(h.x, h.y + 32, h.x, h.y + 32 - flameH);
      flameGrad.addColorStop(0, "#ff5500");
      flameGrad.addColorStop(0.55, "#ffae22");
      flameGrad.addColorStop(1, "#fff1a8");
      ctx.fillStyle = flameGrad;

      ctx.beginPath();
      ctx.moveTo(h.x - 24, h.y + 32);
      ctx.quadraticCurveTo(h.x - 14, h.y + 32 - flameH * 0.9, h.x, h.y + 32 - flameH);
      ctx.quadraticCurveTo(h.x + 14, h.y + 32 - flameH * 0.9, h.x + 24, h.y + 32);
      ctx.closePath();
      ctx.fill();

      // Hearth label plate
      ctx.fillStyle = "rgba(224, 198, 150, 0.85)";
      ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(h.label, h.x, h.y - 82);

      // Temperature bar above hearth
      const barW = 128;
      const barH = 14;
      const barX = h.x - barW / 2;
      const barY = h.y - 72;

      ctx.fillStyle = "#10161d";
      ctx.strokeStyle = "#4c5a66";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, barH, 4);
      ctx.fill();
      ctx.stroke();

      // Safe range highlight band
      const safeStart = barX + (h.safeMin / CONFIG.HEARTH_MAX_TEMP) * barW;
      const safeWidth = ((h.safeMax - h.safeMin) / CONFIG.HEARTH_MAX_TEMP) * barW;
      ctx.fillStyle = "rgba(95, 215, 140, 0.18)";
      ctx.fillRect(safeStart, barY + 2, safeWidth, barH - 4);

      // Temperature fill
      let fillColor = "#42b8e8"; // cool
      if (h.temp > h.safeMax) fillColor = "#ff5a36"; // overheating
      else if (h.temp >= h.safeMin) fillColor = "#ffb84d"; // safe forge heat

      const fillW = Math.max(0, Math.min(barW - 4, tempRatio * (barW - 4)));
      if (fillW > 0) {
        ctx.fillStyle = fillColor;
        ctx.beginPath();
        ctx.roundRect(barX + 2, barY + 2, fillW, barH - 4, 2);
        ctx.fill();
      }

      // Safe range tick marks
      ctx.strokeStyle = "rgba(220, 245, 230, 0.65)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(safeStart, barY);
      ctx.lineTo(safeStart, barY + barH);
      ctx.moveTo(safeStart + safeWidth, barY);
      ctx.lineTo(safeStart + safeWidth, barY + barH);
      ctx.stroke();

      // Readable numeric temperature readout + non-colour status icon
      const statusIcon = h.temp < h.safeMin ? "❄" : h.temp > h.safeMax ? "▲" : "✓";
      ctx.fillStyle = "#ffffff";
      ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(`${statusIcon} ${Math.round(h.temp)}°`, h.x, barY + 11);

      ctx.restore();
    }

    // Rising hearth embers
    for (const e of state.embers) {
      const alpha = (1 - e.life) * 0.85;
      ctx.fillStyle = `rgba(255, 185, 70, ${alpha})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawAirBladders() {
    for (let i = 0; i < state.bladders.length; i++) {
      const b = state.bladders[i];
      const isSelected = state.selectedHearth === i;
      const isHovered = state.hoveredBladder === i;
      const isPressed = state.pressedBladder === i;

      let squash = 0;
      if (b.phase === "compress") {
        squash = easeOutCubic(1 - b.phaseTimer / CONFIG.COMPRESS_DURATION);
      } else if (b.phase === "release") {
        squash = 1 - easeOutCubic(1 - b.phaseTimer / CONFIG.RELEASE_DURATION);
      }

      const shakeX = b.shakeTimer > 0 ? Math.sin(state.time * 55) * 5 : 0;
      const breathe = 1 + Math.sin(state.time * 2.2 + i * 1.4) * 0.04;
      const scaleX = (isPressed ? 1.06 : breathe) + squash * 0.18;
      const scaleY = (isPressed ? 0.92 : 2 - breathe) - squash * 0.32;

      ctx.save();
      ctx.translate(b.x + shakeX, b.y + squash * 9);

      // Selection / hover halo
      if (isSelected || isHovered) {
        ctx.strokeStyle = isSelected ? "rgba(255, 195, 85, 0.85)" : "rgba(130, 220, 255, 0.6)";
        ctx.lineWidth = isSelected ? 3 : 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 62, 41, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.save();
      ctx.scale(scaleX, scaleY);

      // Leather bellows body
      const bodyGrad = ctx.createRadialGradient(0, -8, 8, 0, 0, 56);
      bodyGrad.addColorStop(0, isHovered ? "#8c5b37" : "#754b2c");
      bodyGrad.addColorStop(1, "#3d2414");
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = isSelected ? "#ffb84d" : "#1c1008";
      ctx.lineWidth = 3;

      ctx.beginPath();
      ctx.ellipse(0, 0, 54, 34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Ribbed leather folds
      ctx.strokeStyle = "rgba(255, 205, 150, 0.16)";
      ctx.lineWidth = 2;
      for (const rx of [-24, 0, 24]) {
        ctx.beginPath();
        ctx.moveTo(rx, -26);
        ctx.lineTo(rx, 26);
        ctx.stroke();
      }

      // Brass nozzle collar
      ctx.fillStyle = "#c89646";
      ctx.strokeStyle = "#3a250d";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-16, -42, 32, 12, 4);
      ctx.fill();
      ctx.stroke();

      ctx.restore();

      // Keybind badge [1], [2], [3] & cooldown indicator
      ctx.fillStyle = isSelected ? "#ffb84d" : "rgba(220, 235, 245, 0.78)";
      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(`[${i + 1}]`, 0, 50);

      if (b.cooldown > 0) {
        const cdRatio = b.cooldown / CONFIG.BLADDER_COOLDOWN;
        ctx.fillStyle = "rgba(255, 140, 80, 0.35)";
        ctx.fillRect(-32, 36, 64 * cdRatio, 4);
      }

      ctx.restore();
    }

    // Visible air pulses travelling up the brass pipes
    for (const p of state.airPulses) {
      const pulseGrad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.radius * 1.8);
      pulseGrad.addColorStop(0, "rgba(225, 252, 255, 0.95)");
      pulseGrad.addColorStop(0.5, "rgba(90, 220, 255, 0.65)");
      pulseGrad.addColorStop(1, "rgba(90, 220, 255, 0)");
      ctx.fillStyle = pulseGrad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Air puffs shooting up brass pipes
    for (const p of state.pipePuffs) {
      const alpha = 1 - p.life / p.maxLife;
      ctx.fillStyle = `rgba(190, 240, 255, ${alpha * 0.75})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floating activation / not-ready feedback
    for (const f of state.feedbacks) {
      const alpha = 1 - f.life / f.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = f.color;
      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  function drawPlayerOperator() {
    const px = state.player.x;
    const py = state.player.y;
    const activeBladder = state.bladders[state.selectedHearth];
    const compressRatio =
      activeBladder.phase === "compress"
        ? 1 - activeBladder.phaseTimer / CONFIG.COMPRESS_DURATION
        : activeBladder.phase === "release"
          ? activeBladder.phaseTimer / CONFIG.RELEASE_DURATION
          : 0;
    const bob = Math.sin(state.time * 3.2) * 2.5 + compressRatio * 8;

    ctx.save();
    ctx.translate(px, py + bob);

    // Shadow on deck
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.ellipse(0, 34 - bob, 22, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Boots
    ctx.fillStyle = "#261a12";
    ctx.fillRect(-13, 18, 10, 14);
    ctx.fillRect(3, 18, 10, 14);

    // Torso / diving suit + leather apron
    ctx.fillStyle = "#2e4856";
    ctx.strokeStyle = "#121f26";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-16, -16, 32, 36, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#6e4628";
    ctx.fillRect(-11, -10, 22, 24);

    // Reaching arm toward the bladder
    ctx.strokeStyle = "#3a5a6b";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(12, -6);
    ctx.lineTo(36, 4 + compressRatio * 10);
    ctx.stroke();

    // Brass diving helmet
    ctx.fillStyle = "#c89646";
    ctx.strokeStyle = "#4d3210";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, -28, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing visor
    ctx.fillStyle = "#7be3ff";
    ctx.beginPath();
    ctx.arc(5, -28, 6.5, 0, Math.PI * 2);
    ctx.fill();

    // Pump counter, conveyor direction badge & brief reversal HUD message
    const cycleCount = state.activationCount % 3;
    const dir0 = state.conveyors[0].dir > 0 ? "→" : "←";
    const dir1 = state.conveyors[1].dir > 0 ? "→" : "←";
    ctx.fillStyle = "#dff4ff";
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "right";
    ctx.fillText(`⇄ Lanes: ${dir0} / ${dir1}   •   Reverse: ${cycleCount}/3`, WORLD.WIDTH - 46, 36);

    if (state.conveyorNotice.timer > 0) {
      const alpha = Math.min(1, state.conveyorNotice.timer / 0.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(12, 34, 48, 0.92)";
      ctx.strokeStyle = "#7ce8ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(WORLD.WIDTH / 2 - 220, 444, 440, 28, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#dff8ff";
      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.conveyorNotice.text, WORLD.WIDTH / 2, 458);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawControlsHUD() {
    const btn = COMPRESS_BUTTON;
    const activeBladder = state.bladders[state.selectedHearth];
    const isCooldown = activeBladder.cooldown > 0;
    const isPressed = state.pressedButton || activeBladder.phase === "compress";

    ctx.save();
    // Main on-screen Compress button
    const yOffset = isPressed ? 2 : 0;
    const btnGrad = ctx.createLinearGradient(btn.x, btn.y, btn.x, btn.y + btn.height);
    if (isPressed) {
      btnGrad.addColorStop(0, "#b85d19");
      btnGrad.addColorStop(1, "#8c4210");
    } else if (state.hoveredButton) {
      btnGrad.addColorStop(0, "#f0963c");
      btnGrad.addColorStop(1, "#c8681f");
    } else {
      btnGrad.addColorStop(0, "#d97b29");
      btnGrad.addColorStop(1, "#a85214");
    }

    ctx.fillStyle = btnGrad;
    ctx.strokeStyle = state.hoveredButton ? "#ffe1a8" : "#5e2c09";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(btn.x, btn.y + yOffset, btn.width, btn.height, btn.radius);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isCooldown ? "rgba(255, 245, 225, 0.75)" : "#fff7e6";
    ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("COMPRESS BELLOWS [SPACE]", btn.x + btn.width / 2, btn.y + btn.height / 2 + yOffset);

    // Selected hearth & cooldown status on left of button; pump count on right
    const hearthName = state.hearths[state.selectedHearth].label;
    ctx.fillStyle = "#ffd98e";
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "right";
    const cdText = isCooldown ? `WAIT ${activeBladder.cooldown.toFixed(1)}s` : "READY";
    ctx.fillText(`[${state.selectedHearth + 1}] ${hearthName} • ${cdText}`, btn.x - 16, btn.y + btn.height / 2);

    // Activation counter near bellows controls
    const cycleCount = state.activationCount % 3;
    ctx.fillStyle = cycleCount === 2 ? "#ffd166" : "rgba(155, 225, 245, 0.88)";
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "left";
    const pumpText =
      cycleCount === 2 ? `Pumps: ${cycleCount}/3 (NEXT REVERSES!)` : `Pumps: ${cycleCount}/3`;
    ctx.fillText(pumpText, btn.x + btn.width + 16, btn.y + btn.height / 2);

    // Control hint bar
    ctx.fillStyle = "rgba(180, 225, 240, 0.78)";
    ctx.font = '500 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      "Select Hearth: Click Bladder or Press 1 / 2 / 3   •   Pump Air: Space or Button",
      WORLD.WIDTH / 2,
      708
    );
    // Pump counter, conveyor direction badge & brief reversal HUD message
    const cycleCount = state.activationCount % 3;
    const dir0 = state.conveyors[0].dir > 0 ? "→" : "←";
    const dir1 = state.conveyors[1].dir > 0 ? "→" : "←";
    ctx.fillStyle = "#dff4ff";
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "right";
    ctx.fillText(`⇄ Lanes: ${dir0} / ${dir1}   •   Reverse: ${cycleCount}/3`, WORLD.WIDTH - 46, 36);

    if (state.conveyorNotice.timer > 0) {
      const alpha = Math.min(1, state.conveyorNotice.timer / 0.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(12, 34, 48, 0.92)";
      ctx.strokeStyle = "#7ce8ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(WORLD.WIDTH / 2 - 220, 444, 440, 28, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#dff8ff";
      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.conveyorNotice.text, WORLD.WIDTH / 2, 458);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawRopesAndProps() {
    // Coiled ropes on deck corners
    const coils = [
      { x: 108, y: 632 },
      { x: 1172, y: 632 },
    ];
    ctx.save();
    for (const c of coils) {
      for (let r = 24; r >= 8; r -= 6) {
        ctx.strokeStyle = r % 12 === 0 ? "#8f6f47" : "#735736";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Pump counter, conveyor direction badge & brief reversal HUD message
    const cycleCount = state.activationCount % 3;
    const dir0 = state.conveyors[0].dir > 0 ? "→" : "←";
    const dir1 = state.conveyors[1].dir > 0 ? "→" : "←";
    ctx.fillStyle = "#dff4ff";
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "right";
    ctx.fillText(`⇄ Lanes: ${dir0} / ${dir1}   •   Reverse: ${cycleCount}/3`, WORLD.WIDTH - 46, 36);

    if (state.conveyorNotice.timer > 0) {
      const alpha = Math.min(1, state.conveyorNotice.timer / 0.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(12, 34, 48, 0.92)";
      ctx.strokeStyle = "#7ce8ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(WORLD.WIDTH / 2 - 220, 444, 440, 28, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#dff8ff";
      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.conveyorNotice.text, WORLD.WIDTH / 2, 458);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawWaterAmbience() {
    for (const m of state.motes) {
      const pulse = 0.4 + 0.6 * Math.sin(state.time * m.pulseSpeed + m.phase);
      ctx.fillStyle = `hsla(${m.hue}, 85%, 70%, ${0.28 * pulse})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const b of state.bubbles) {
      const x = b.x + Math.sin(state.time * b.wobbleFreq + b.phase) * b.wobbleAmp;
      ctx.strokeStyle = `rgba(175, 235, 255, ${b.alpha})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x, b.y, b.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawTutorialPanel() {
    if (state.level >= 2) {
      const target = state.level === 2 ? CONFIG.LEVEL2_HOLD_TARGET : CONFIG.LEVEL3_HOLD_TARGET;
      const ratio = state.level2HoldTimer / target;
      const panelW = 680;
      const panelH = 44;
      const panelX = (WORLD.WIDTH - panelW) / 2;
      const panelY = 92;

      ctx.save();
      ctx.fillStyle = "rgba(10, 26, 38, 0.88)";
      ctx.strokeStyle = "#ffb84d";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(panelX, panelY, panelW, panelH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#eef8ff";
      ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        state.level === 2
          ? "LEVEL 2: Keep all 3 hearths in the safe range (40°–75°) — avoid pumping during Ballast Crossing!"
          : "LEVEL 3 MASTERY: Dual ballasts active! Keep all 3 hearths in 40°–75° for 6s.",
        WORLD.WIDTH / 2,
        panelY + panelH / 2
      );

      const barW = 280;
      const barH = 8;
      const barX = (WORLD.WIDTH - barW) / 2;
      const barY = panelY + panelH + 8;
      ctx.fillStyle = "rgba(10, 26, 38, 0.85)";
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, barH, 4);
      ctx.fill();
      if (ratio > 0) {
        ctx.fillStyle = "#66e0a3";
        ctx.beginPath();
        ctx.roundRect(barX, barY, Math.max(6, barW * ratio), barH, 4);
        ctx.fill();
      }
      if (state.tutorial.hint) {
        ctx.fillStyle = "#ffd98e";
        ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(state.tutorial.hint, WORLD.WIDTH / 2, barY + 20);
      }
      ctx.restore();
      return;
    }

    const steps = [
      "STEP 1/4: Click Bladder [1] or press 1 to select the Port Hearth.",
      "STEP 2/4: Press SPACE or click COMPRESS BELLOWS to pump air.",
      "STEP 3/4: Watch the temperature bar — keep heat in the green safe zone (40°–75°).",
      "STEP 4/4: Pump the Starboard Hearth [3] so all three hearths stay in the safe range!",
      "PRACTICE COMPLETE! All three hearths are steady in the safe range.",
    ];

    const stepIdx = Math.min(state.tutorial.step, steps.length - 1);
    const isComplete = stepIdx === steps.length - 1;
    const panelW = 680;
    const panelH = 44;
    const panelX = (WORLD.WIDTH - panelW) / 2;
    const panelY = 92;

    ctx.save();
    ctx.fillStyle = isComplete ? "rgba(18, 62, 42, 0.88)" : "rgba(10, 26, 38, 0.88)";
    ctx.strokeStyle = isComplete ? "#66e0a3" : "#6ec8e8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(panelX, panelY, panelW, panelH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#eef8ff";
    ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(steps[stepIdx], WORLD.WIDTH / 2, panelY + panelH / 2);

    // Objective progress bar & friendly hint during Step 3
    if (state.tutorial.step === 3) {
      const ratio = state.tutorial.holdTimer / CONFIG.LEVEL1_HOLD_TARGET;
      const barW = 280;
      const barH = 8;
      const barX = (WORLD.WIDTH - barW) / 2;
      const barY = panelY + panelH + 8;

      ctx.fillStyle = "rgba(10, 26, 38, 0.85)";
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, barH, 4);
      ctx.fill();

      if (ratio > 0) {
        ctx.fillStyle = "#66e0a3";
        ctx.beginPath();
        ctx.roundRect(barX, barY, Math.max(6, barW * ratio), barH, 4);
        ctx.fill();
      }

      if (state.tutorial.hint) {
        ctx.fillStyle = "#ffd98e";
        ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(state.tutorial.hint, WORLD.WIDTH / 2, barY + 20);
      }
    }

    // Highlight Bladder [1] during Step 0
    if (state.tutorial.step === 0) {
      const b = BLADDER_POSITIONS[0];
      const pulse = 0.5 + 0.5 * Math.sin(state.time * 5);
      ctx.strokeStyle = `rgba(110, 230, 255, ${0.45 + pulse * 0.55})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, 70 + pulse * 6, 48 + pulse * 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Pump counter, conveyor direction badge & brief reversal HUD message
    const cycleCount = state.activationCount % 3;
    const dir0 = state.conveyors[0].dir > 0 ? "→" : "←";
    const dir1 = state.conveyors[1].dir > 0 ? "→" : "←";
    ctx.fillStyle = "#dff4ff";
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "right";
    ctx.fillText(`⇄ Lanes: ${dir0} / ${dir1}   •   Reverse: ${cycleCount}/3`, WORLD.WIDTH - 46, 36);

    if (state.conveyorNotice.timer > 0) {
      const alpha = Math.min(1, state.conveyorNotice.timer / 0.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(12, 34, 48, 0.92)";
      ctx.strokeStyle = "#7ce8ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(WORLD.WIDTH / 2 - 220, 444, 440, 28, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#dff8ff";
      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.conveyorNotice.text, WORLD.WIDTH / 2, 458);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawTitleHeader() {
    ctx.save();
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(235, 245, 255, 0.9)";
    ctx.font = '700 28px "Segoe UI", system-ui, sans-serif';
    ctx.fillText("G1262: GALLEON BELLOWS", WORLD.WIDTH / 2, 54);

    ctx.fillStyle = "rgba(155, 215, 235, 0.72)";
    ctx.font = '500 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText("FORGE DECK — PHASE 02", WORLD.WIDTH / 2, 76);
    // Pump counter, conveyor direction badge & brief reversal HUD message
    const cycleCount = state.activationCount % 3;
    const dir0 = state.conveyors[0].dir > 0 ? "→" : "←";
    const dir1 = state.conveyors[1].dir > 0 ? "→" : "←";
    ctx.fillStyle = "#dff4ff";
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "right";
    ctx.fillText(`⇄ Lanes: ${dir0} / ${dir1}   •   Reverse: ${cycleCount}/3`, WORLD.WIDTH - 46, 36);

    if (state.conveyorNotice.timer > 0) {
      const alpha = Math.min(1, state.conveyorNotice.timer / 0.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(12, 34, 48, 0.92)";
      ctx.strokeStyle = "#7ce8ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(WORLD.WIDTH / 2 - 220, 444, 440, 28, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#dff8ff";
      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.conveyorNotice.text, WORLD.WIDTH / 2, 458);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawLevelSelect() {
    ctx.save();
    for (const btn of LEVEL_SELECT_BUTTONS) {
      const isActive = state.level === btn.level;
      ctx.fillStyle = isActive ? "#d97b29" : "rgba(15, 36, 52, 0.85)";
      ctx.strokeStyle = isActive ? "#ffd07a" : "#4b728c";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(btn.x, btn.y, btn.width, btn.height, btn.radius);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isActive ? "#ffffff" : "rgba(200, 230, 245, 0.85)";
      ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(btn.label, btn.x + btn.width / 2, btn.y + btn.height / 2);
    }
    ctx.restore();
  }

  function drawBriefingOverlay() {
    if (state.phase !== "briefing") return;

    const briefings = {
      1: {
        title: "LEVEL 1 — PRACTICE DECK",
        obj: "Follow the guided tutorial and keep all 3 hearths in 40°–75° for 3 seconds.",
        note: "Slow cooling, no ballast hazards.",
      },
      2: {
        title: "LEVEL 2 — GALLEON WATCH",
        obj: "Maintain all 3 hearths in 40°–75° for 5 seconds while avoiding ballast crossing.",
        note: "Moderate cooling • Conveyors reverse every 3rd pump.",
      },
      3: {
        title: "LEVEL 3 — MASTER FORGE",
        obj: "Hold all 3 hearths in 40°–75° for 6 seconds with dual moving ballasts.",
        note: "Watch crossing & reversal warnings • Keep hearths between 1° and 99°.",
      },
    };
    const info = briefings[state.level];

    ctx.save();
    ctx.fillStyle = "rgba(3, 11, 18, 0.72)";
    ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);

    const cardW = 580;
    const cardH = 240;
    const cardX = (WORLD.WIDTH - cardW) / 2;
    const cardY = (WORLD.HEIGHT - cardH) / 2 - 20;

    ctx.fillStyle = "#0b1e2c";
    ctx.strokeStyle = "#7ce8ff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, 16);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = "#7ce8ff";
    ctx.font = '700 24px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(info.title, WORLD.WIDTH / 2, cardY + 52);

    ctx.fillStyle = "#eef8ff";
    ctx.font = '500 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(info.obj, WORLD.WIDTH / 2, cardY + 98);

    ctx.fillStyle = "rgba(165, 220, 240, 0.78)";
    ctx.font = '500 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(info.note, WORLD.WIDTH / 2, cardY + 126);

    ctx.fillStyle = "#24a362";
    ctx.strokeStyle = "#a8ffd0";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(BRIEFING_BUTTON.x, BRIEFING_BUTTON.y, BRIEFING_BUTTON.width, BRIEFING_BUTTON.height, BRIEFING_BUTTON.radius);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = "middle";
    ctx.fillText("START WATCH [SPACE]", BRIEFING_BUTTON.x + BRIEFING_BUTTON.width / 2, BRIEFING_BUTTON.y + BRIEFING_BUTTON.height / 2);
    ctx.restore();
  }

  function drawVictoryOverlay() {
    if (state.phase !== "victory") return;

    ctx.save();
    ctx.fillStyle = "rgba(3, 11, 18, 0.78)";
    ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);

    const cardW = 540;
    const cardH = 260;
    const cardX = (WORLD.WIDTH - cardW) / 2;
    const cardY = (WORLD.HEIGHT - cardH) / 2 - 20;

    ctx.fillStyle = "#0b1e2c";
    ctx.strokeStyle = "#66e0a3";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, 16);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = "#7ef2b8";
    ctx.font = '700 28px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`LEVEL ${state.level} COMPLETE!`, WORLD.WIDTH / 2, cardY + 58);

    ctx.fillStyle = "rgba(225, 242, 255, 0.88)";
    ctx.font = '500 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      state.level === 1
        ? "You balanced all three hearths in the safe forge range."
        : "You mastered the forge deck and avoided ballast interference!",
      WORLD.WIDTH / 2,
      cardY + 102
    );
    ctx.fillStyle = "rgba(155, 215, 235, 0.75)";
    ctx.font = '500 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText("Ready for the next watch, Diver-Smith.", WORLD.WIDTH / 2, cardY + 128);

    const drawBtn = (btn, label, primary) => {
      const hovered = state.hoveredVictoryBtn === label;
      ctx.fillStyle = primary
        ? hovered
          ? "#34c77b"
          : "#24a362"
        : hovered
          ? "#3a5568"
          : "#253947";
      ctx.strokeStyle = hovered ? "#e8fff3" : "#6ea8c4";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(btn.x, btn.y, btn.width, btn.height, btn.radius);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
      ctx.textBaseline = "middle";
      ctx.fillText(label, btn.x + btn.width / 2, btn.y + btn.height / 2);
    };

    drawBtn(VICTORY_BUTTONS.continue, "CONTINUE", true);
    drawBtn(VICTORY_BUTTONS.restart, "RESTART", false);
    // Pump counter, conveyor direction badge & brief reversal HUD message
    const cycleCount = state.activationCount % 3;
    const dir0 = state.conveyors[0].dir > 0 ? "→" : "←";
    const dir1 = state.conveyors[1].dir > 0 ? "→" : "←";
    ctx.fillStyle = "#dff4ff";
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "right";
    ctx.fillText(`⇄ Lanes: ${dir0} / ${dir1}   •   Reverse: ${cycleCount}/3`, WORLD.WIDTH - 46, 36);

    if (state.conveyorNotice.timer > 0) {
      const alpha = Math.min(1, state.conveyorNotice.timer / 0.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(12, 34, 48, 0.92)";
      ctx.strokeStyle = "#7ce8ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(WORLD.WIDTH / 2 - 220, 444, 440, 28, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#dff8ff";
      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.conveyorNotice.text, WORLD.WIDTH / 2, 458);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawLoadingOverlay() {
    if (state.phase === "ready") return;

    ctx.save();
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.globalAlpha = state.fadeAlpha;
    ctx.fillStyle = "#030b12";
    ctx.fillRect(0, 0, state.width, state.height);

    const barW = Math.min(340, state.width * 0.65);
    const barH = 8;
    const barX = (state.width - barW) / 2;
    const barY = state.height * 0.54;

    ctx.textAlign = "center";
    ctx.fillStyle = "#dff4ff";
    ctx.font = `700 ${Math.max(22, Math.min(38, state.width * 0.032))}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillText("G1262: GALLEON BELLOWS", state.width / 2, state.height * 0.44);

    ctx.fillStyle = "rgba(130, 205, 230, 0.75)";
    ctx.font = '500 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText("Stoking the sunken forge...", state.width / 2, state.height * 0.49);

    ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 4);
    ctx.fill();

    const fillW = Math.max(8, barW * state.loadingProgress);
    const fillGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    fillGrad.addColorStop(0, "#d97b29");
    fillGrad.addColorStop(1, "#ffd07a");
    ctx.fillStyle = fillGrad;
    ctx.beginPath();
    ctx.roundRect(barX, barY, fillW, barH, 4);
    ctx.fill();
    // Pump counter, conveyor direction badge & brief reversal HUD message
    const cycleCount = state.activationCount % 3;
    const dir0 = state.conveyors[0].dir > 0 ? "→" : "←";
    const dir1 = state.conveyors[1].dir > 0 ? "→" : "←";
    ctx.fillStyle = "#dff4ff";
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "right";
    ctx.fillText(`⇄ Lanes: ${dir0} / ${dir1}   •   Reverse: ${cycleCount}/3`, WORLD.WIDTH - 46, 36);

    if (state.conveyorNotice.timer > 0) {
      const alpha = Math.min(1, state.conveyorNotice.timer / 0.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(12, 34, 48, 0.92)";
      ctx.strokeStyle = "#7ce8ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(WORLD.WIDTH / 2 - 220, 444, 440, 28, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#dff8ff";
      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.conveyorNotice.text, WORLD.WIDTH / 2, 458);
      ctx.restore();
    }
    ctx.restore();
  }

  function render() {
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.fillStyle = "#020910";
    ctx.fillRect(0, 0, state.width, state.height);

    // Apply uniform virtual-world scaling so all objects stay inside the screen
    ctx.save();
    ctx.translate(state.offsetX, state.offsetY);
    ctx.scale(state.scale, state.scale);

    drawAbyssalBackdrop();
    drawGalleonSuperstructure();
    drawWoodenForgeDeck();
    drawBrassPipes();
    drawConveyorLanes();
    drawBallastAndLane();
    drawHearths();
    drawAirBladders();
    drawPlayerOperator();
    drawRopesAndProps();
    drawWaterAmbience();
    drawTitleHeader();
    drawLevelSelect();
    drawTutorialPanel();
    drawControlsHUD();
    drawBriefingOverlay();
    drawVictoryOverlay();

    ctx.restore();
    drawLoadingOverlay();
  }

  function loop(timestamp) {
    if (!state.lastTimestamp) {
      state.lastTimestamp = timestamp;
    }
    const dt = Math.min((timestamp - state.lastTimestamp) / 1000, 0.1);
    state.lastTimestamp = timestamp;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  function bindEvents() {
    window.addEventListener("resize", resize);

    window.addEventListener("keydown", (e) => {
      if (e.repeat) return; // Prevent accidental repeated input
      if (e.key === "1") selectHearth(0);
      else if (e.key === "2") selectHearth(1);
      else if (e.key === "3") selectHearth(2);
      else if (e.code === "Space") {
        e.preventDefault();
        if (state.phase === "briefing") {
          state.phase = "ready";
        } else {
          triggerCompress();
        }
      }
    });

    canvas.addEventListener("mousemove", (e) => {
      const { x, y } = clientToWorld(e.clientX, e.clientY);
      if (state.phase === "briefing") {
        if (hitTestRect(x, y, BRIEFING_BUTTON)) {
          state.phase = "ready";
          return;
        }
      }
      for (const btn of LEVEL_SELECT_BUTTONS) {
        if (hitTestRect(x, y, btn)) {
          startLevel(btn.level);
          return;
        }
      }
      if (state.phase === "victory" || state.phase === "gameover") {
        const leftLabel = state.phase === "gameover" ? "RETRY LEVEL 2" : "CONTINUE";
        const rightLabel = state.phase === "gameover" ? "PRACTICE L1" : "RESTART";
        if (hitTestRect(x, y, VICTORY_BUTTONS.continue)) state.hoveredVictoryBtn = leftLabel;
        else if (hitTestRect(x, y, VICTORY_BUTTONS.restart)) state.hoveredVictoryBtn = rightLabel;
        else state.hoveredVictoryBtn = null;
        canvas.style.cursor = state.hoveredVictoryBtn ? "pointer" : "default";
        return;
      }
      state.hoveredBladder = hitTestBladder(x, y);
      state.hoveredButton = hitTestButton(x, y);
      canvas.style.cursor = state.hoveredBladder !== -1 || state.hoveredButton ? "pointer" : "default";
    });

    canvas.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      const { x, y } = clientToWorld(e.clientX, e.clientY);
      if (state.phase === "briefing") {
        if (hitTestRect(x, y, BRIEFING_BUTTON)) {
          state.phase = "ready";
          return;
        }
      }
      for (const btn of LEVEL_SELECT_BUTTONS) {
        if (hitTestRect(x, y, btn)) {
          startLevel(btn.level);
          return;
        }
      }
      if (state.phase === "victory" || state.phase === "gameover") {
        if (hitTestRect(x, y, VICTORY_BUTTONS.continue)) {
          const nextLevel = state.phase === "gameover" ? state.level : state.level < 3 ? state.level + 1 : 1;
          startLevel(nextLevel);
        } else if (hitTestRect(x, y, VICTORY_BUTTONS.restart)) {
          startLevel(state.phase === "gameover" ? 1 : state.level);
        }
        return;
      }
      const bladderIdx = hitTestBladder(x, y);
      if (bladderIdx !== -1) {
        state.pressedBladder = bladderIdx;
        selectHearth(bladderIdx);
        return;
      }
      if (hitTestButton(x, y)) {
        state.pressedButton = true;
        triggerCompress();
      }
    });

    window.addEventListener("mouseup", () => {
      state.pressedBladder = -1;
      state.pressedButton = false;
    });
  }

  function init() {
    initEntities();
    resize();
    bindEvents();
    requestAnimationFrame(loop);
  }

  init();
})();
