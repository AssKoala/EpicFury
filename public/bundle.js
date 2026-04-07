"use strict";
(() => {
  // client/game.ts
  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");
  canvas.width = 800;
  canvas.height = 600;
  var FOCAL_LENGTH = 300;
  var HORIZON_Y = canvas.height * 0.4;
  var GROUND_LEVEL = canvas.height - HORIZON_Y;
  var SPAWN_Z = 280;
  var MIN_Z = 2;
  var gameState = "start";
  var score = 0;
  var lives = 3;
  var wave = 1;
  var missiles = 20;
  var crosshairX = canvas.width / 2;
  var crosshairY = canvas.height / 2;
  var targets = [];
  var particles = [];
  var firedMissiles = [];
  var warnings = [];
  var waveTimer = 0;
  var spawnTimer = 0;
  var spawnedCount = 0;
  var totalToSpawn = 15;
  var screenFlash = { r: 0, g: 0, b: 0, a: 0, timer: 0 };
  var planeBank = 0;
  var keys = {};
  var lastTime = 0;
  var animationId = 0;
  var sandDunes = [];
  var groundScrollOffset = 0;
  function getSpeed() {
    return 30 + wave * 8;
  }
  function initDunes() {
    sandDunes = [];
    for (let i = 0; i < 20; i++) {
      sandDunes.push({
        x: (Math.random() - 0.5) * 600,
        z: 20 + Math.random() * 260,
        width: 30 + Math.random() * 80,
        height: 5 + Math.random() * 15
      });
    }
  }
  function project(worldX, worldZ, worldY = 0) {
    if (worldZ <= 0)
      return null;
    const scale = FOCAL_LENGTH / worldZ;
    const sx = canvas.width / 2 + worldX / worldZ * FOCAL_LENGTH;
    const sy = HORIZON_Y + GROUND_LEVEL / worldZ * FOCAL_LENGTH - worldY * scale;
    return { sx, sy, scale };
  }
  function spawnTarget() {
    const militaryTypes = ["tank", "sam", "radar", "truck", "fighter"];
    const civilianTypes = ["school", "hospital", "bus"];
    let subtype;
    let type;
    if (Math.random() < 0.72) {
      subtype = militaryTypes[Math.floor(Math.random() * militaryTypes.length)];
      type = "military";
    } else {
      subtype = civilianTypes[Math.floor(Math.random() * civilianTypes.length)];
      type = "civilian";
    }
    const scoreMap = {
      tank: 200,
      sam: 300,
      radar: 150,
      truck: 100,
      fighter: 500,
      school: -750,
      hospital: -1e3,
      bus: -500
    };
    const airborne = subtype === "fighter";
    const worldX = (Math.random() - 0.5) * 380;
    targets.push({
      type,
      subtype,
      worldX,
      worldZ: SPAWN_Z,
      health: 1,
      destroyed: false,
      scoreValue: scoreMap[subtype],
      enemyFireTimer: type === "military" ? 1.5 + Math.random() * 3 : void 0,
      airborne,
      worldY: airborne ? 40 + Math.random() * 60 : 0
    });
  }
  function resetWave() {
    spawnTimer = 0;
    spawnedCount = 0;
    totalToSpawn = 10 + wave * 5;
    missiles = 20;
  }
  function startGame() {
    score = 0;
    lives = 3;
    wave = 1;
    targets = [];
    particles = [];
    firedMissiles = [];
    warnings = [];
    screenFlash = { r: 0, g: 0, b: 0, a: 0, timer: 0 };
    initDunes();
    resetWave();
    gameState = "playing";
  }
  function drawSky() {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, HORIZON_Y);
    skyGrad.addColorStop(0, "#1a4a8a");
    skyGrad.addColorStop(0.6, "#4a7fc1");
    skyGrad.addColorStop(1, "#e8952a");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, canvas.width, HORIZON_Y);
  }
  function drawMountains() {
    ctx.fillStyle = "#8b6a3a";
    ctx.beginPath();
    ctx.moveTo(0, HORIZON_Y);
    const peaks = [
      [0, 0],
      [60, -28],
      [120, -12],
      [200, -40],
      [280, -20],
      [340, -50],
      [420, -18],
      [500, -38],
      [580, -22],
      [650, -44],
      [720, -15],
      [800, -30],
      [800, 0]
    ];
    for (const [x, dy] of peaks) {
      ctx.lineTo(x, HORIZON_Y + dy);
    }
    ctx.closePath();
    ctx.fill();
  }
  function drawGround() {
    const groundGrad = ctx.createLinearGradient(0, HORIZON_Y, 0, canvas.height);
    groundGrad.addColorStop(0, "#C8A96E");
    groundGrad.addColorStop(0.4, "#b8924a");
    groundGrad.addColorStop(1, "#a07838");
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, HORIZON_Y, canvas.width, canvas.height - HORIZON_Y);
    ctx.strokeStyle = "rgba(100, 70, 20, 0.35)";
    ctx.lineWidth = 1;
    const vpX = canvas.width / 2;
    for (let i = -8; i <= 8; i++) {
      const groundX = i * 80;
      const farX = vpX + groundX / SPAWN_Z * FOCAL_LENGTH;
      ctx.beginPath();
      ctx.moveTo(farX, HORIZON_Y);
      ctx.lineTo(vpX + groundX * 2.5, canvas.height);
      ctx.stroke();
    }
    for (let d = 1; d <= 10; d++) {
      const z = d * 28 - groundScrollOffset % 28;
      if (z <= 0)
        continue;
      const y = HORIZON_Y + GROUND_LEVEL / z * FOCAL_LENGTH;
      if (y > canvas.height)
        continue;
      const scale = FOCAL_LENGTH / z;
      const x1 = vpX - 500 * scale;
      const x2 = vpX + 500 * scale;
      ctx.beginPath();
      ctx.moveTo(Math.max(0, x1), y);
      ctx.lineTo(Math.min(canvas.width, x2), y);
      ctx.stroke();
    }
  }
  function drawDunes() {
    for (const dune of sandDunes) {
      const proj = project(dune.x, dune.z);
      if (!proj)
        continue;
      const s = proj.scale;
      const w = dune.width * s;
      const h = dune.height * s;
      if (proj.sy < HORIZON_Y || proj.sy > canvas.height + h)
        continue;
      ctx.fillStyle = "#c9a060";
      ctx.beginPath();
      ctx.ellipse(proj.sx, proj.sy, w, h * 0.5, 0, Math.PI, 0);
      ctx.fill();
    }
  }
  function drawTank(sx, sy, s) {
    const w = 36 * s, h = 16 * s;
    ctx.fillStyle = "#4a5a28";
    ctx.fillRect(sx - w / 2, sy - h / 2, w, h);
    ctx.fillStyle = "#3a4a1e";
    ctx.beginPath();
    ctx.arc(sx, sy - h / 2, 9 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2a3a12";
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(sx, sy - h / 2);
    ctx.lineTo(sx + 20 * s, sy - h / 2 - 4 * s);
    ctx.stroke();
    ctx.fillStyle = "#2a2a14";
    ctx.fillRect(sx - w / 2, sy + h / 2 - 4 * s, w, 4 * s);
  }
  function drawSAM(sx, sy, s) {
    ctx.fillStyle = "#606060";
    ctx.fillRect(sx - 18 * s, sy - 5 * s, 36 * s, 10 * s);
    ctx.fillStyle = "#888";
    ctx.fillRect(sx - 4 * s, sy - 32 * s, 8 * s, 30 * s);
    ctx.fillStyle = "#cc2222";
    ctx.beginPath();
    ctx.moveTo(sx, sy - 42 * s);
    ctx.lineTo(sx - 4 * s, sy - 32 * s);
    ctx.lineTo(sx + 4 * s, sy - 32 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#666";
    ctx.beginPath();
    ctx.moveTo(sx - 4 * s, sy - 10 * s);
    ctx.lineTo(sx - 12 * s, sy);
    ctx.lineTo(sx - 4 * s, sy);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(sx + 4 * s, sy - 10 * s);
    ctx.lineTo(sx + 12 * s, sy);
    ctx.lineTo(sx + 4 * s, sy);
    ctx.closePath();
    ctx.fill();
  }
  function drawRadar(sx, sy, s) {
    ctx.fillStyle = "#707070";
    ctx.fillRect(sx - 3 * s, sy - 30 * s, 6 * s, 30 * s);
    ctx.fillStyle = "#a0a0a0";
    ctx.beginPath();
    ctx.ellipse(sx, sy - 30 * s, 18 * s, 10 * s, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#606060";
    ctx.lineWidth = 2 * s;
    ctx.stroke();
    ctx.strokeStyle = "#888";
    ctx.lineWidth = 1 * s;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(sx + i * 6 * s, sy - 38 * s);
      ctx.lineTo(sx + i * 4 * s, sy - 22 * s);
      ctx.stroke();
    }
  }
  function drawTruck(sx, sy, s) {
    ctx.fillStyle = "#4a6a28";
    ctx.fillRect(sx - 22 * s, sy - 16 * s, 44 * s, 16 * s);
    ctx.fillStyle = "#3a5a1e";
    ctx.fillRect(sx + 6 * s, sy - 26 * s, 18 * s, 14 * s);
    ctx.fillStyle = "#88aacc";
    ctx.fillRect(sx + 9 * s, sy - 24 * s, 12 * s, 8 * s);
    ctx.fillStyle = "#222";
    ctx.beginPath();
    ctx.arc(sx - 12 * s, sy, 5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sx + 14 * s, sy, 5 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  function drawFighter(sx, sy, s) {
    ctx.fillStyle = "#808080";
    ctx.beginPath();
    ctx.moveTo(sx, sy - 24 * s);
    ctx.lineTo(sx - 28 * s, sy + 12 * s);
    ctx.lineTo(sx - 8 * s, sy + 6 * s);
    ctx.lineTo(sx, sy + 2 * s);
    ctx.lineTo(sx + 8 * s, sy + 6 * s);
    ctx.lineTo(sx + 28 * s, sy + 12 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#606060";
    ctx.fillRect(sx - 4 * s, sy - 28 * s, 8 * s, 36 * s);
    ctx.fillStyle = "#4488cc";
    ctx.beginPath();
    ctx.ellipse(sx, sy - 16 * s, 4 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  function drawSchool(sx, sy, s) {
    ctx.fillStyle = "#f0e050";
    ctx.fillRect(sx - 28 * s, sy - 36 * s, 56 * s, 36 * s);
    ctx.fillStyle = "#c04040";
    ctx.beginPath();
    ctx.moveTo(sx - 32 * s, sy - 36 * s);
    ctx.lineTo(sx, sy - 54 * s);
    ctx.lineTo(sx + 32 * s, sy - 36 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#8b4513";
    ctx.fillRect(sx - 6 * s, sy - 16 * s, 12 * s, 16 * s);
    ctx.fillStyle = "#88ccff";
    ctx.fillRect(sx - 22 * s, sy - 30 * s, 10 * s, 10 * s);
    ctx.fillRect(sx + 12 * s, sy - 30 * s, 10 * s, 10 * s);
    ctx.fillStyle = "#cc0000";
    ctx.font = `bold ${Math.max(6, 7 * s)}px Arial`;
    ctx.textAlign = "center";
    ctx.fillText("SCHOOL", sx, sy - 38 * s);
    ctx.fillStyle = "#aaa";
    ctx.fillRect(sx + 24 * s, sy - 70 * s, 2 * s, 34 * s);
    ctx.fillStyle = "#cc3333";
    ctx.fillRect(sx + 26 * s, sy - 70 * s, 12 * s, 8 * s);
  }
  function drawHospital(sx, sy, s) {
    ctx.fillStyle = "#f0f0f0";
    ctx.fillRect(sx - 26 * s, sy - 42 * s, 52 * s, 42 * s);
    ctx.fillStyle = "#d0d0d0";
    ctx.fillRect(sx - 28 * s, sy - 44 * s, 56 * s, 5 * s);
    ctx.fillStyle = "#dd0000";
    ctx.fillRect(sx - 4 * s, sy - 32 * s, 8 * s, 22 * s);
    ctx.fillRect(sx - 12 * s, sy - 26 * s, 24 * s, 8 * s);
    ctx.fillStyle = "#4488aa";
    ctx.fillRect(sx - 7 * s, sy - 16 * s, 14 * s, 16 * s);
    ctx.fillStyle = "#88ccff";
    ctx.fillRect(sx - 20 * s, sy - 38 * s, 8 * s, 8 * s);
    ctx.fillRect(sx + 12 * s, sy - 38 * s, 8 * s, 8 * s);
    ctx.fillStyle = "#cc0000";
    ctx.font = `bold ${Math.max(6, 6 * s)}px Arial`;
    ctx.textAlign = "center";
    ctx.fillText("HOSPITAL", sx, sy - 46 * s);
  }
  function drawBus(sx, sy, s) {
    ctx.fillStyle = "#5599cc";
    ctx.fillRect(sx - 30 * s, sy - 20 * s, 60 * s, 20 * s);
    ctx.fillStyle = "#4488bb";
    ctx.beginPath();
    ctx.moveTo(sx - 28 * s + 5 * s, sy - 26 * s);
    ctx.lineTo(sx + 28 * s - 5 * s, sy - 26 * s);
    ctx.arcTo(sx + 28 * s, sy - 26 * s, sx + 28 * s, sy - 26 * s + 5 * s, 5 * s);
    ctx.lineTo(sx + 28 * s, sy - 16 * s);
    ctx.lineTo(sx - 28 * s, sy - 16 * s);
    ctx.lineTo(sx - 28 * s, sy - 26 * s + 5 * s);
    ctx.arcTo(sx - 28 * s, sy - 26 * s, sx - 28 * s + 5 * s, sy - 26 * s, 5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#aaddff";
    for (let i = -2; i <= 1; i++) {
      ctx.fillRect(sx + i * 14 * s + 1 * s, sy - 19 * s, 11 * s, 8 * s);
    }
    ctx.fillStyle = "#222";
    ctx.beginPath();
    ctx.arc(sx - 16 * s, sy, 5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sx + 16 * s, sy, 5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = `bold ${Math.max(5, 6 * s)}px Arial`;
    ctx.textAlign = "center";
    ctx.fillText("BUS", sx, sy - 9 * s);
  }
  function drawTarget(t) {
    if (t.destroyed)
      return;
    const proj = project(t.worldX, t.worldZ, t.worldY || 0);
    if (!proj)
      return;
    const { sx, sy, scale } = proj;
    if (sx < -100 || sx > canvas.width + 100)
      return;
    if (sy < HORIZON_Y - 80 || sy > canvas.height + 80)
      return;
    const s = Math.max(0.1, Math.min(3, scale));
    ctx.save();
    switch (t.subtype) {
      case "tank":
        drawTank(sx, sy, s);
        break;
      case "sam":
        drawSAM(sx, sy, s);
        break;
      case "radar":
        drawRadar(sx, sy, s);
        break;
      case "truck":
        drawTruck(sx, sy, s);
        break;
      case "fighter":
        drawFighter(sx, sy, s);
        break;
      case "school":
        drawSchool(sx, sy, s);
        break;
      case "hospital":
        drawHospital(sx, sy, s);
        break;
      case "bus":
        drawBus(sx, sy, s);
        break;
    }
    if (t.type === "civilian" && t.worldZ < 80) {
      const pulse = Math.abs(Math.sin(Date.now() * 8e-3));
      ctx.fillStyle = `rgba(255, 220, 0, ${pulse})`;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 60 * s - 20);
      ctx.lineTo(sx - 12, sy - 60 * s - 40);
      ctx.lineTo(sx + 12, sy - 60 * s - 40);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#000";
      ctx.font = "bold 14px Arial";
      ctx.textAlign = "center";
      ctx.fillText("!", sx, sy - 60 * s - 26);
    }
    ctx.restore();
  }
  function drawCockpit() {
    const cw = canvas.width, ch = canvas.height;
    ctx.fillStyle = "#1a1a1a";
    ctx.beginPath();
    ctx.moveTo(0, ch);
    ctx.lineTo(0, ch * 0.65);
    ctx.lineTo(cw * 0.12, ch * 0.58);
    ctx.lineTo(cw * 0.22, ch * 0.55);
    ctx.lineTo(cw * 0.3, ch * 0.7);
    ctx.lineTo(cw * 0.3, ch);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cw, ch);
    ctx.lineTo(cw, ch * 0.65);
    ctx.lineTo(cw * 0.88, ch * 0.58);
    ctx.lineTo(cw * 0.78, ch * 0.55);
    ctx.lineTo(cw * 0.7, ch * 0.7);
    ctx.lineTo(cw * 0.7, ch);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#111";
    ctx.fillRect(0, ch * 0.85, cw, ch * 0.15);
    ctx.fillStyle = "#1c1c1c";
    ctx.fillRect(cw * 0.2, ch * 0.82, cw * 0.6, ch * 0.18);
    const instruments = [
      { x: cw * 0.35, y: ch * 0.91, r: 22 },
      { x: cw * 0.5, y: ch * 0.91, r: 25 },
      { x: cw * 0.65, y: ch * 0.91, r: 22 }
    ];
    for (const inst of instruments) {
      ctx.beginPath();
      ctx.arc(inst.x, inst.y, inst.r, 0, Math.PI * 2);
      ctx.strokeStyle = "#555";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#0a0a1a";
      ctx.fill();
      ctx.strokeStyle = "#00ff88";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(inst.x, inst.y);
      ctx.lineTo(inst.x + Math.cos(-0.5) * inst.r * 0.7, inst.y + Math.sin(-0.5) * inst.r * 0.7);
      ctx.stroke();
    }
    ctx.strokeStyle = "#2a2a2a";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(cw / 2, ch);
    ctx.lineTo(cw / 2, ch * 0.5);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cw * 0.3, ch * 0.7);
    ctx.lineTo(cw * 0.42, ch * 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cw * 0.7, ch * 0.7);
    ctx.lineTo(cw * 0.58, ch * 0.5);
    ctx.stroke();
    if (Math.abs(planeBank) > 0.01) {
      ctx.save();
      ctx.translate(cw / 2, ch / 2);
      ctx.rotate(planeBank * 0.08);
      ctx.strokeStyle = "rgba(255,180,0,0.3)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-200, 0);
      ctx.lineTo(200, 0);
      ctx.stroke();
      ctx.restore();
    }
  }
  function drawCrosshair(x, y) {
    const size = 20;
    ctx.strokeStyle = "#00ff44";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#00ff44";
    ctx.beginPath();
    ctx.arc(x, y, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - size - 6, y);
    ctx.lineTo(x - size + 6, y);
    ctx.moveTo(x + size - 6, y);
    ctx.lineTo(x + size + 6, y);
    ctx.moveTo(x, y - size - 6);
    ctx.lineTo(x, y - size + 6);
    ctx.moveTo(x, y + size - 6);
    ctx.lineTo(x, y + size + 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 8, y - 14);
    ctx.lineTo(x - 14, y - 14);
    ctx.lineTo(x - 14, y - 8);
    ctx.moveTo(x + 8, y - 14);
    ctx.lineTo(x + 14, y - 14);
    ctx.lineTo(x + 14, y - 8);
    ctx.moveTo(x - 8, y + 14);
    ctx.lineTo(x - 14, y + 14);
    ctx.lineTo(x - 14, y + 8);
    ctx.moveTo(x + 8, y + 14);
    ctx.lineTo(x + 14, y + 14);
    ctx.lineTo(x + 14, y + 8);
    ctx.stroke();
  }
  function drawHUD() {
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(0, 0, canvas.width, 36);
    ctx.font = 'bold 18px "Courier New", monospace';
    ctx.textAlign = "left";
    ctx.fillStyle = "#00ff88";
    ctx.fillText(`SCORE: ${score.toString().padStart(6, "0")}`, 14, 24);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffdd00";
    ctx.fillText(`WAVE ${wave}`, canvas.width / 2, 24);
    ctx.textAlign = "right";
    ctx.fillStyle = "#00ccff";
    ctx.fillText(`MISSILES: ${missiles}`, canvas.width - 160, 24);
    const heartsStr = "\u2665".repeat(lives) + "\u2661".repeat(Math.max(0, 3 - lives));
    ctx.fillStyle = lives > 1 ? "#ff4444" : "#ff0000";
    ctx.fillText(`LIVES: ${heartsStr}`, canvas.width - 14, 24);
    for (const w of warnings) {
      const alpha = w.timer / w.maxTimer;
      ctx.globalAlpha = alpha;
      ctx.font = `bold 28px "Courier New", monospace`;
      ctx.fillStyle = w.color;
      ctx.textAlign = "center";
      ctx.fillText(w.text, canvas.width / 2, canvas.height / 2 - 40);
      ctx.globalAlpha = 1;
    }
  }
  function drawParticles() {
    for (const p of particles) {
      const alpha = p.life / p.maxLife;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function drawFiredMissiles() {
    for (const m of firedMissiles) {
      const alpha = Math.min(1, m.life);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "#ffaa00";
      ctx.beginPath();
      ctx.arc(m.screenX, m.screenY, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ff6600";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(m.screenX, m.screenY);
      ctx.lineTo(m.targetX, m.targetY);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  function spawnExplosion(sx, sy, big) {
    const count = big ? 24 : 14;
    const colors = ["#ff4400", "#ff8800", "#ffcc00", "#ffffff", "#ff2200"];
    for (let i = 0; i < count; i++) {
      const angle = Math.PI * 2 * i / count + Math.random() * 0.4;
      const speed = 60 + Math.random() * (big ? 120 : 70);
      const life = 0.5 + Math.random() * 0.6;
      particles.push({
        x: sx,
        y: sy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (big ? 30 : 10),
        life,
        maxLife: life,
        color: colors[Math.floor(Math.random() * colors.length)],
        radius: 4 + Math.random() * (big ? 10 : 5)
      });
    }
  }
  function checkHit(clickX, clickY) {
    if (missiles <= 0)
      return;
    missiles--;
    const sorted = [...targets].sort((a, b) => b.worldZ - a.worldZ);
    for (const t of sorted) {
      if (t.destroyed)
        continue;
      const proj = project(t.worldX, t.worldZ, t.worldY || 0);
      if (!proj)
        continue;
      const s = Math.max(0.1, Math.min(3, proj.scale));
      const hitRadius = 30 * s;
      const dx = proj.sx - clickX;
      const dy = proj.sy - clickY;
      if (dx * dx + dy * dy < hitRadius * hitRadius) {
        t.destroyed = true;
        spawnExplosion(proj.sx, proj.sy, true);
        score += t.scoreValue;
        if (t.type === "civilian") {
          warnings.push({
            text: `CIVILIAN CASUALTY! ${t.scoreValue} PTS`,
            color: "#ff0000",
            timer: 2.5,
            maxTimer: 2.5
          });
          screenFlash = { r: 255, g: 0, b: 0, a: 0.6, timer: 0.5 };
        } else {
          warnings.push({
            text: `+${t.scoreValue} PTS`,
            color: "#00ff88",
            timer: 1,
            maxTimer: 1
          });
        }
        firedMissiles.push({
          screenX: canvas.width / 2,
          screenY: canvas.height * 0.8,
          targetX: proj.sx,
          targetY: proj.sy,
          speed: 400,
          life: 0.3
        });
        return;
      }
    }
    firedMissiles.push({
      screenX: canvas.width / 2,
      screenY: canvas.height * 0.8,
      targetX: clickX,
      targetY: clickY,
      speed: 300,
      life: 0.3
    });
  }
  function drawStartScreen() {
    ctx.fillStyle = "#0a0a14";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawSky();
    drawMountains();
    drawGround();
    ctx.fillStyle = "rgba(0,0,0,0.75)";
    ctx.fillRect(canvas.width * 0.1, canvas.height * 0.15, canvas.width * 0.8, canvas.height * 0.6);
    ctx.strokeStyle = "#886600";
    ctx.lineWidth = 3;
    ctx.strokeRect(canvas.width * 0.1, canvas.height * 0.15, canvas.width * 0.8, canvas.height * 0.6);
    ctx.font = 'bold 56px "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffdd00";
    ctx.fillText("DESERT STORM", canvas.width / 2, canvas.height * 0.32);
    ctx.font = 'bold 22px "Courier New", monospace';
    ctx.fillStyle = "#aabbcc";
    ctx.fillText("F-15 RAIL SHOOTER", canvas.width / 2, canvas.height * 0.42);
    ctx.font = '15px "Courier New", monospace';
    ctx.fillStyle = "#cccccc";
    const lines = [
      "AIM: Destroy military targets, AVOID civilians",
      "TANK +200 | SAM +300 | RADAR +150 | TRUCK +100 | JET +500",
      "SCHOOL -750 | HOSPITAL -1000 | BUS -500",
      "",
      "MOUSE: Aim    CLICK: Fire missile",
      "WASD / ARROWS: Bank plane"
    ];
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], canvas.width / 2, canvas.height * 0.52 + i * 20);
    }
    const pulse = 0.6 + 0.4 * Math.abs(Math.sin(Date.now() * 3e-3));
    ctx.fillStyle = `rgba(0, 200, 100, ${pulse})`;
    ctx.font = 'bold 24px "Courier New", monospace';
    ctx.fillText("[ PRESS ENTER OR CLICK TO START ]", canvas.width / 2, canvas.height * 0.72);
  }
  function drawWaveCompleteScreen() {
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = 'bold 48px "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffdd00";
    ctx.fillText(`WAVE ${wave} COMPLETE!`, canvas.width / 2, canvas.height / 2 - 30);
    ctx.font = 'bold 24px "Courier New", monospace';
    ctx.fillStyle = "#00ff88";
    ctx.fillText(`SCORE: ${score}`, canvas.width / 2, canvas.height / 2 + 20);
    ctx.font = '18px "Courier New", monospace';
    ctx.fillStyle = "#aaaaaa";
    const remaining = Math.ceil(3 - waveTimer);
    ctx.fillText(`Next wave in ${remaining}...`, canvas.width / 2, canvas.height / 2 + 60);
  }
  function drawGameOverScreen() {
    ctx.fillStyle = "rgba(0,0,0,0.85)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = 'bold 56px "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = "#ff2222";
    ctx.fillText("MISSION FAILED", canvas.width / 2, canvas.height / 2 - 60);
    ctx.font = 'bold 30px "Courier New", monospace';
    ctx.fillStyle = "#ffdd00";
    ctx.fillText(`FINAL SCORE: ${score}`, canvas.width / 2, canvas.height / 2);
    const pulse = 0.6 + 0.4 * Math.abs(Math.sin(Date.now() * 3e-3));
    ctx.fillStyle = `rgba(200, 200, 200, ${pulse})`;
    ctx.font = 'bold 20px "Courier New", monospace';
    ctx.fillText("[ PRESS ENTER OR CLICK TO RESTART ]", canvas.width / 2, canvas.height / 2 + 60);
  }
  function update(dt) {
    const bankDir = (keys["ArrowLeft"] || keys["a"] || keys["A"] ? -1 : 0) + (keys["ArrowRight"] || keys["d"] || keys["D"] ? 1 : 0);
    planeBank += (bankDir * 1.2 - planeBank) * Math.min(1, dt * 4);
    const speed = getSpeed();
    groundScrollOffset += speed * dt;
    for (const dune of sandDunes) {
      dune.z -= speed * dt;
      if (dune.z < 5) {
        dune.z = SPAWN_Z + Math.random() * 30;
        dune.x = (Math.random() - 0.5) * 600;
      }
    }
    spawnTimer -= dt;
    if (spawnTimer <= 0 && spawnedCount < totalToSpawn) {
      spawnTarget();
      spawnedCount++;
      spawnTimer = 0.6 + Math.random() * 1 - wave * 0.04;
      if (spawnTimer < 0.3)
        spawnTimer = 0.3;
    }
    for (const t of targets) {
      if (t.destroyed)
        continue;
      t.worldZ -= speed * dt;
      if (t.type === "military" && t.enemyFireTimer !== void 0 && !t.destroyed) {
        t.enemyFireTimer -= dt;
        if (t.enemyFireTimer <= 0 && t.worldZ < 100 && t.worldZ > 15) {
          screenFlash = { r: 255, g: 60, b: 0, a: 0.25, timer: 0.2 };
          t.enemyFireTimer = 2 + Math.random() * 3;
          if (Math.random() < 0.12) {
            lives--;
            screenFlash = { r: 255, g: 0, b: 0, a: 0.7, timer: 0.5 };
            warnings.push({ text: "HIT! -1 LIFE", color: "#ff4400", timer: 1.5, maxTimer: 1.5 });
            if (lives <= 0) {
              gameState = "game_over";
              return;
            }
          }
        }
      }
      if (t.worldZ < MIN_Z && !t.destroyed) {
        t.destroyed = true;
      }
    }
    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 60 * dt;
      p.life -= dt;
    }
    particles = particles.filter((p) => p.life > 0);
    for (const m of firedMissiles) {
      m.life -= dt * 2;
    }
    firedMissiles = firedMissiles.filter((m) => m.life > 0);
    for (const w of warnings) {
      w.timer -= dt;
    }
    warnings = warnings.filter((w) => w.timer > 0);
    if (screenFlash.timer > 0) {
      screenFlash.timer -= dt;
      if (screenFlash.timer < 0)
        screenFlash.timer = 0;
    }
    if (score < -3e3) {
      gameState = "game_over";
      return;
    }
    const alive = targets.filter((t) => !t.destroyed);
    if (spawnedCount >= totalToSpawn && alive.length === 0) {
      gameState = "wave_complete";
      waveTimer = 0;
      return;
    }
  }
  function updateWaveComplete(dt) {
    waveTimer += dt;
    if (waveTimer >= 3) {
      wave++;
      targets = [];
      resetWave();
      gameState = "playing";
    }
  }
  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (gameState === "start") {
      drawStartScreen();
      return;
    }
    drawSky();
    drawMountains();
    drawGround();
    drawDunes();
    const sorted = [...targets].sort((a, b) => b.worldZ - a.worldZ);
    for (const t of sorted) {
      drawTarget(t);
    }
    drawParticles();
    drawFiredMissiles();
    drawCockpit();
    drawCrosshair(crosshairX, crosshairY);
    drawHUD();
    if (screenFlash.timer > 0) {
      const alpha = screenFlash.a * (screenFlash.timer / 0.5);
      ctx.fillStyle = `rgba(${screenFlash.r},${screenFlash.g},${screenFlash.b},${Math.min(0.8, alpha)})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    if (gameState === "wave_complete") {
      drawWaveCompleteScreen();
    } else if (gameState === "game_over") {
      drawGameOverScreen();
    }
  }
  function loop(timestamp) {
    const dt = Math.min(0.05, (timestamp - lastTime) / 1e3);
    lastTime = timestamp;
    if (gameState === "playing") {
      update(dt);
    } else if (gameState === "wave_complete") {
      update(dt);
      updateWaveComplete(dt);
    }
    render();
    animationId = requestAnimationFrame(loop);
  }
  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    crosshairX = (e.clientX - rect.left) * scaleX;
    crosshairY = (e.clientY - rect.top) * scaleY;
  });
  canvas.addEventListener("click", (e) => {
    if (gameState === "start" || gameState === "game_over") {
      startGame();
      return;
    }
    if (gameState === "playing") {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const x = (e.clientX - rect.left) * scaleX;
      const y = (e.clientY - rect.top) * scaleY;
      checkHit(x, y);
    }
  });
  document.addEventListener("keydown", (e) => {
    keys[e.key] = true;
    if (e.key === "Enter") {
      if (gameState === "start" || gameState === "game_over") {
        startGame();
      }
    }
  });
  document.addEventListener("keyup", (e) => {
    keys[e.key] = false;
  });
  initDunes();
  lastTime = performance.now();
  animationId = requestAnimationFrame(loop);
})();
