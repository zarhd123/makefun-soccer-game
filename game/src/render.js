// Kampung Kick — everything the eye sees: stands and crowd, striped grass,
// marked pitch, goals with nets, players, the ball, and goal confetti.
// One clear job: draw the current state, nothing else.

import { CANVAS_W, CANVAS_H, PITCH, CENTRE, GOAL_MOUTH_HALF, GOAL_DEPTH, PLAYER_RADIUS, BALL_RADIUS } from './config.js';

// A fixed crowd: 520 dots seeded once so the stands never flicker.
const crowdDots = [];
{
  let seed = 20261208;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const palette = ['#ffd23f', '#ff6b6b', '#4ecdc4', '#f7f7f7', '#ff9f43', '#a29bfe', '#fd79a8'];
  for (let i = 0; i < 520; i++) {
    const side = i % 4; // 0 top, 1 bottom, 2 left, 3 right
    let x;
    let y;
    if (side === 0) { x = 30 + rnd() * (CANVAS_W - 60); y = 78 + rnd() * 52; }
    else if (side === 1) { x = 30 + rnd() * (CANVAS_W - 60); y = 748 + rnd() * 40; }
    else if (side === 2) { x = 12 + rnd() * 38; y = 150 + rnd() * 560; }
    else { x = 1230 + rnd() * 38; y = 150 + rnd() * 560; }
    crowdDots.push({ x, y, color: palette[Math.floor(rnd() * palette.length)], phase: rnd() * Math.PI * 2 });
  }
}

function drawCrowd(ctx, excitement, time) {
  for (const d of crowdDots) {
    const jump = excitement > 0.15 ? Math.abs(Math.sin(time * 9 + d.phase)) * 7 * excitement : 0;
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(d.x, d.y - jump, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPitch(ctx) {
  const { left, right, top, bottom } = PITCH;
  // Grass stripes.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8f3e';
    ctx.fillRect(left + (i * (right - left)) / stripes, top, (right - left) / stripes + 1, bottom - top);
  }
  // Mowing sheen.
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  ctx.fillRect(left, top, right - left, (bottom - top) / 2);
  // Boundary and markings.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(left, top, right - left, bottom - top);
  ctx.beginPath();
  ctx.moveTo(CENTRE.x, top);
  ctx.lineTo(CENTRE.x, bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CENTRE.x, CENTRE.y, 86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(CENTRE.x, CENTRE.y, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const dir of [1, -1]) {
    const x0 = dir === 1 ? left : right;
    const w = 150;
    ctx.strokeRect(dir === 1 ? x0 : x0 - w, CENTRE.y - 130, w, 260);
    ctx.strokeRect(dir === 1 ? x0 : x0 - 62, CENTRE.y - 78, 62, 156);
    const px = dir === 1 ? x0 + 104 : x0 - 104;
    ctx.beginPath();
    ctx.arc(px, CENTRE.y, 4, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    ctx.beginPath();
    ctx.arc(x0, dir === 1 ? top : top, 14, 0, Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  const { top, bottom } = goalMouthYRange();
  for (const side of ['left', 'right']) {
    const x = side === 'left' ? PITCH.left : PITCH.right;
    const depth = side === 'left' ? -GOAL_DEPTH : GOAL_DEPTH;
    // Net: faint grid behind the mouth.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = top + ((bottom - top) * i) / 4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + depth, y);
      ctx.stroke();
    }
    for (let i = 0; i <= 3; i++) {
      const nx = x + (depth * i) / 3;
      ctx.beginPath();
      ctx.moveTo(nx, top);
      ctx.lineTo(nx, bottom);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + depth, top);
    ctx.lineTo(x + depth, bottom);
    ctx.lineTo(x, bottom);
    ctx.stroke();
  }
}

function goalMouthYRange() {
  return { top: CENTRE.y - GOAL_MOUTH_HALF, bottom: CENTRE.y + GOAL_MOUTH_HALF };
}

function drawPlayer(ctx, p, isControlled, time) {
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x + 2, p.y + PLAYER_RADIUS - 2, PLAYER_RADIUS * 0.9, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled-player ring.
  if (isControlled) {
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS + 6 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Body: shirt circle, shorts arc, head.
  ctx.fillStyle = p.shirt;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = p.trim;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = p.shorts;
  ctx.beginPath();
  ctx.arc(p.x, p.y + 7, 7, 0, Math.PI);
  ctx.fill();
  // Facing tick.
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + p.faceX * (PLAYER_RADIUS + 5), p.y + p.faceY * (PLAYER_RADIUS + 5));
  ctx.stroke();
  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), p.x, p.y - 1);
  // Stamina arc under a sprinting controlled player.
  if (isControlled && p.stamina < 99) {
    ctx.strokeStyle = p.stamina > 30 ? '#ffd23f' : '#ff6b6b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS + 11, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * p.stamina) / 100);
    ctx.stroke();
  }
}

function drawBall(ctx, ball) {
  const lift = ball.z;
  const scale = 1 + lift / 220;
  const x = ball.x;
  const y = ball.y - lift;
  // Shadow stays on the grass and shrinks as the ball rises.
  const shadowScale = Math.max(0.4, 1 - lift / 260);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 4, BALL_RADIUS * shadowScale, 3.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  // The ball: white with black patches, readable at speed.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, BALL_RADIUS * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(x, y, 3 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - 5 * scale, y - 3 * scale, 1.8, 0, Math.PI * 2);
  ctx.arc(x + 5 * scale, y + 2 * scale, 1.8, 0, Math.PI * 2);
  ctx.fill();
}

function drawParticles(ctx, particles) {
  for (const pt of particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - 3, pt.y - 3, 6, 6);
  }
  ctx.globalAlpha = 1;
}

export function renderWorld(ctx, state, time) {
  // Night match under floodlights: dark surround, bright pitch.
  ctx.fillStyle = '#0d3319';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  // Floodlight glow.
  const glow = ctx.createRadialGradient(CENTRE.x, CENTRE.y, 100, CENTRE.x, CENTRE.y, 900);
  glow.addColorStop(0, 'rgba(255,255,210,0.10)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  drawCrowd(ctx, state.crowdExcite, time);
  drawPitch(ctx);
  drawGoals(ctx);
  // Advertising boards along the touchlines, original kampung copy.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(PITCH.left, PITCH.bottom + 4, PITCH.right - PITCH.left, 16);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NASI WARTEG 10RB  •  ES TEH MANIS  •  KAMPUNG KICK  •  GORENGAN ANGET', CENTRE.x, PITCH.bottom + 12);
  for (const p of state.players) drawPlayer(ctx, p, p === state.controlled, time);
  drawBall(ctx, state.ball);
  drawParticles(ctx, state.particles);
}
