(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const CONFIG = {
    LOADING_DURATION: 1.4, // seconds
    FADE_DURATION: 0.45,
    BUBBLE_COUNT: 34,
    MOTE_COUNT: 48,
    KELP_COUNT: 14,
  };

  const state = {
    width: 0,
    height: 0,
    dpr: 1,
    time: 0,
    lastTimestamp: 0,
    loadingProgress: 0,
    phase: "loading", // "loading" | "fading" | "ready"
    fadeAlpha: 1,
    bubbles: [],
    motes: [],
    kelp: [],
  };

  function randomRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function initEntities() {
    state.bubbles = Array.from({ length: CONFIG.BUBBLE_COUNT }, () => ({
      x: Math.random(),
      y: Math.random(),
      radius: randomRange(1.5, 5.5),
      speed: randomRange(0.03, 0.085),
      wobbleAmp: randomRange(0.004, 0.014),
      wobbleFreq: randomRange(1.2, 2.8),
      phase: randomRange(0, Math.PI * 2),
      alpha: randomRange(0.18, 0.55),
    }));

    state.motes = Array.from({ length: CONFIG.MOTE_COUNT }, () => ({
      x: Math.random(),
      y: Math.random(),
      radius: randomRange(0.8, 2.4),
      vx: randomRange(-0.008, 0.008),
      vy: randomRange(-0.006, 0.006),
      pulseSpeed: randomRange(1.0, 2.5),
      phase: randomRange(0, Math.PI * 2),
      hue: Math.random() > 0.35 ? 185 : 42, // cyan bioluminescence or warm amber
    }));

    state.kelp = Array.from({ length: CONFIG.KELP_COUNT }, (_, i) => ({
      x: (i + 0.5) / CONFIG.KELP_COUNT + randomRange(-0.02, 0.02),
      height: randomRange(0.08, 0.18),
      segments: 5,
      phase: randomRange(0, Math.PI * 2),
      speed: randomRange(1.0, 1.8),
      thickness: randomRange(3, 6),
    }));
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = Math.max(1, Math.floor(rect.width));
    state.height = Math.max(1, Math.floor(rect.height));

    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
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
        state.phase = "ready";
      }
    }

    for (const b of state.bubbles) {
      b.y -= b.speed * dt;
      if (b.y < -0.05) {
        b.y = 1.05;
        b.x = Math.random();
      }
    }

    for (const m of state.motes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.x < 0) m.x = 1;
      if (m.x > 1) m.x = 0;
      if (m.y < 0) m.y = 1;
      if (m.y > 1) m.y = 0;
    }
  }

  function drawOceanBackground(w, h) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#0a2a3f");
    grad.addColorStop(0.45, "#061928");
    grad.addColorStop(1, "#020910");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle volumetric light shafts from the surface
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const sway = Math.sin(state.time * 0.35 + i * 1.4) * 0.03;
      const topX = w * (0.18 + i * 0.22 + sway);
      const bottomX = topX + w * 0.14;
      const rayGrad = ctx.createLinearGradient(topX, 0, bottomX, h * 0.85);
      rayGrad.addColorStop(0, "rgba(110, 215, 245, 0.09)");
      rayGrad.addColorStop(0.6, "rgba(65, 165, 200, 0.03)");
      rayGrad.addColorStop(1, "rgba(10, 40, 60, 0)");

      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(topX - w * 0.04, 0);
      ctx.lineTo(topX + w * 0.06, 0);
      ctx.lineTo(bottomX + w * 0.12, h * 0.88);
      ctx.lineTo(bottomX - w * 0.08, h * 0.88);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSunkenGalleon(w, h) {
    const cx = w * 0.5;
    const baseY = h * 0.84;
    const scale = Math.min(w / 1280, h / 720) * 1.05;

    ctx.save();
    ctx.translate(cx, baseY);
    ctx.rotate(-0.06); // Slight list on the seabed
    ctx.scale(scale, scale);

    // Distant hull silhouette
    ctx.fillStyle = "#04101a";
    ctx.strokeStyle = "rgba(80, 160, 195, 0.16)";
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(-260, -40);
    ctx.quadraticCurveTo(-180, 45, 0, 50);
    ctx.quadraticCurveTo(190, 45, 250, -55);
    ctx.lineTo(220, -105);
    ctx.lineTo(130, -90);
    ctx.lineTo(115, -60);
    ctx.lineTo(-140, -60);
    ctx.lineTo(-185, -85);
    ctx.lineTo(-245, -75);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Broken masts
    ctx.strokeStyle = "#051420";
    ctx.lineWidth = 9;
    ctx.lineCap = "round";

    // Main mast (snapped)
    ctx.beginPath();
    ctx.moveTo(-20, -60);
    ctx.lineTo(-14, -230);
    ctx.lineTo(8, -265);
    ctx.stroke();

    // Foremast
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-135, -60);
    ctx.lineTo(-142, -175);
    ctx.stroke();

    // Mizzen mast
    ctx.beginPath();
    ctx.moveTo(135, -85);
    ctx.lineTo(145, -185);
    ctx.stroke();

    // Crossbeams (yards)
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-95, -180);
    ctx.lineTo(65, -195);
    ctx.moveTo(-185, -135);
    ctx.lineTo(-95, -142);
    ctx.stroke();

    // Tattered sail silhouette
    ctx.fillStyle = "rgba(8, 28, 42, 0.72)";
    ctx.beginPath();
    ctx.moveTo(-88, -180);
    ctx.quadraticCurveTo(-15, -155, 58, -193);
    ctx.quadraticCurveTo(35, -120, -12, -132);
    ctx.quadraticCurveTo(-55, -110, -88, -180);
    ctx.fill();

    // Glowing portholes
    const pulse = 0.55 + 0.45 * Math.sin(state.time * 1.8);
    const portholeXs = [-115, -65, -15, 35, 85, 165, 195];
    for (let i = 0; i < portholeXs.length; i++) {
      const px = portholeXs[i];
      const py = i >= 5 ? -72 : -22;
      const glow = ctx.createRadialGradient(px, py, 1, px, py, 14);
      glow.addColorStop(0, `rgba(255, 190, 95, ${0.55 * pulse})`);
      glow.addColorStop(1, "rgba(255, 160, 60, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(px, py, 14, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 215, 140, ${0.65 * pulse})`;
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawSeabed(w, h) {
    // Kelp silhouettes behind sand ridge
    ctx.save();
    for (const k of state.kelp) {
      const baseX = k.x * w;
      const baseY = h * 0.94;
      const segH = (k.height * h) / k.segments;

      ctx.strokeStyle = "rgba(7, 36, 42, 0.85)";
      ctx.lineWidth = k.thickness;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);

      let px = baseX;
      let py = baseY;
      for (let s = 1; s <= k.segments; s++) {
        const sway = Math.sin(state.time * k.speed + k.phase + s * 0.65) * (s * 4.5);
        px = baseX + sway;
        py = baseY - s * segH;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Sand floor
    const sandGrad = ctx.createLinearGradient(0, h * 0.85, 0, h);
    sandGrad.addColorStop(0, "#05141f");
    sandGrad.addColorStop(1, "#02080e");
    ctx.fillStyle = sandGrad;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.9);
    ctx.quadraticCurveTo(w * 0.25, h * 0.86, w * 0.52, h * 0.91);
    ctx.quadraticCurveTo(w * 0.78, h * 0.95, w, h * 0.88);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
  }

  function drawParticles(w, h) {
    // Bioluminescent motes
    for (const m of state.motes) {
      const pulse = 0.4 + 0.6 * Math.sin(state.time * m.pulseSpeed + m.phase);
      const x = m.x * w;
      const y = m.y * h;
      ctx.fillStyle = `hsla(${m.hue}, 85%, 70%, ${0.35 * pulse})`;
      ctx.beginPath();
      ctx.arc(x, y, m.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rising bubbles
    for (const b of state.bubbles) {
      const x = (b.x + Math.sin(state.time * b.wobbleFreq + b.phase) * b.wobbleAmp) * w;
      const y = b.y * h;
      ctx.strokeStyle = `rgba(175, 235, 255, ${b.alpha})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x, y, b.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = `rgba(220, 248, 255, ${b.alpha * 0.5})`;
      ctx.beginPath();
      ctx.arc(x - b.radius * 0.3, y - b.radius * 0.3, b.radius * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTitleBanner(w, h) {
    ctx.save();
    ctx.textAlign = "center";

    ctx.fillStyle = "rgba(224, 244, 255, 0.92)";
    ctx.font = `700 ${Math.max(24, Math.min(44, w * 0.036))}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillText("G1262: GALLEON BELLOWS", w / 2, h * 0.18);

    ctx.fillStyle = "rgba(130, 205, 230, 0.72)";
    ctx.font = `500 ${Math.max(12, Math.min(16, w * 0.014))}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillText("PHASE 01 — ENGINE FOUNDATION READY", w / 2, h * 0.18 + 30);

    ctx.restore();
  }

  function drawLoadingOverlay(w, h) {
    if (state.phase === "ready") return;

    ctx.save();
    ctx.globalAlpha = state.fadeAlpha;

    ctx.fillStyle = "#030b12";
    ctx.fillRect(0, 0, w, h);

    const barW = Math.min(340, w * 0.65);
    const barH = 8;
    const barX = (w - barW) / 2;
    const barY = h * 0.54;

    ctx.textAlign = "center";
    ctx.fillStyle = "#dff4ff";
    ctx.font = `700 ${Math.max(22, Math.min(38, w * 0.032))}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillText("G1262: GALLEON BELLOWS", w / 2, h * 0.44);

    ctx.fillStyle = "rgba(130, 205, 230, 0.75)";
    ctx.font = `500 13px "Segoe UI", system-ui, sans-serif`;
    ctx.fillText("Diving to the wreck...", w / 2, h * 0.49);

    // Progress track
    ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 4);
    ctx.fill();

    // Progress fill
    const fillW = Math.max(8, barW * state.loadingProgress);
    const fillGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    fillGrad.addColorStop(0, "#2aa8cc");
    fillGrad.addColorStop(1, "#7ce8ff");
    ctx.fillStyle = fillGrad;
    ctx.beginPath();
    ctx.roundRect(barX, barY, fillW, barH, 4);
    ctx.fill();

    ctx.restore();
  }

  function render() {
    const { width: w, height: h } = state;
    drawOceanBackground(w, h);
    drawSunkenGalleon(w, h);
    drawSeabed(w, h);
    drawParticles(w, h);
    drawTitleBanner(w, h);
    drawLoadingOverlay(w, h);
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

  function init() {
    initEntities();
    resize();
    window.addEventListener("resize", resize);
    requestAnimationFrame(loop);
  }

  init();
})();
