// Kampung Kick — the brains: teammates make runs, opponents press,
// the carrier shapes a move, and the keeper guards his line.
// One clear job: decide where every non-controlled player runs.

import {
  PITCH, CENTRE, AI_SPEED, WALK_SPEED, FORMATION, SHOOT_RANGE,
  PRESSURE_RANGE, TACKLE_RANGE,
} from './config.js';
import { ballSpeed } from './physics.js';

function clampToPitch(p, margin = 18) {
  p.x = Math.max(PITCH.left + margin, Math.min(PITCH.right - margin, p.x));
  p.y = Math.max(PITCH.top + margin, Math.min(PITCH.bottom - margin, p.y));
}

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) return;
  const s = Math.min(speed, d / dt);
  p.vx = (dx / d) * s;
  p.vy = (dy / d) * s;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.faceX = dx / d;
  p.faceY = dy / d;
}

function stopPlayer(p) {
  p.vx = 0;
  p.vy = 0;
}

// Where a player stands when the ball is elsewhere: their formation anchor,
// shifted toward the ball so the team keeps its shape.
export function formationSpot(player, ball) {
  const anchor = FORMATION[player.slot];
  const attackDir = player.team === 'home' ? 1 : -1;
  const homeX = PITCH.left + anchor.x * (PITCH.right - PITCH.left);
  const x = player.team === 'home'
    ? homeX
    : PITCH.right - anchor.x * (PITCH.right - PITCH.left);
  const y = PITCH.top + anchor.y * (PITCH.bottom - PITCH.top);
  const shift = player.role === 'GK' ? 0.02 : 0.12;
  const sx = x + (ball.x - CENTRE.x) * shift * attackDir * 0.4;
  const sy = y + (ball.y - CENTRE.y) * shift;
  return { x: sx, y: sy };
}

function goalTargetX(player) {
  return player.team === 'home' ? PITCH.right : PITCH.left;
}

// The carrier dribbles at the goal, shoots in range, passes when pressed.
export function carrierDecision(player, mates, foes, ball, diff, dt) {
  const gx = goalTargetX(player);
  const gy = CENTRE.y + (player.y - CENTRE.y) * 0.25;
  const distGoal = Math.hypot(gx - player.x, gy - player.y);
  const nearestFoe = foes.reduce((best, f) => {
    const d = Math.hypot(f.x - player.x, f.y - player.y);
    return d < best.d ? { f, d } : best;
  }, { f: null, d: Infinity });

  if (distGoal < SHOOT_RANGE && Math.random() < diff.aiShoot * dt * 2.2) {
    return { action: 'shoot', tx: gx, ty: gy + (Math.random() * 70 - 35) };
  }
  if (nearestFoe.d < PRESSURE_RANGE && Math.random() < dt * 1.6) {
    // Pick the mate furthest upfield who is not marked.
    let bestMate = null;
    let bestScore = -Infinity;
    for (const m of mates) {
      if (m === player || m.role === 'GK') continue;
      const forward = (m.x - player.x) * (player.team === 'home' ? 1 : -1);
      const foeNear = foes.reduce((mn, f) => Math.min(mn, Math.hypot(f.x - m.x, f.y - m.y)), Infinity);
      const score = forward * 1.2 + foeNear;
      if (score > bestScore) {
        bestScore = score;
        bestMate = m;
      }
    }
    if (bestMate) return { action: 'pass', to: bestMate };
  }
  // Dribble: toward goal, veering away from the nearest defender.
  let tx = gx;
  let ty = gy;
  if (nearestFoe.f) {
    const awayX = player.x - nearestFoe.f.x;
    const awayY = player.y - nearestFoe.f.y;
    const ad = Math.hypot(awayX, awayY) || 1;
    tx = gx + (awayX / ad) * 90;
    ty = gy + (awayY / ad) * 90;
  }
  return { action: 'dribble', tx, ty };
}

// The keeper lives on his line, tracking the ball, and dives at a shot.
export function keeperDecision(player, ball, dt) {
  const ownGoalX = player.team === 'home' ? PITCH.left + 16 : PITCH.right - 16;
  const incoming = ball.owner === null && ballSpeed(ball) > 380 &&
    ((player.team === 'home' && ball.vx < 0) || (player.team === 'away' && ball.vx > 0));
  const distToGoal = Math.abs(ball.x - ownGoalX);
  if (incoming && distToGoal < 420) {
    // Dive: sprint at the ball's line.
    moveToward(player, ball.x, ball.y, AI_SPEED * 1.7, dt);
    return;
  }
  const ty = CENTRE.y + (ball.y - CENTRE.y) * 0.42;
  const tx = ownGoalX + (player.team === 'home' ? 1 : -1) * (ball.x - CENTRE.x) * 0.02;
  moveToward(player, tx, ty, AI_SPEED * 0.9, dt);
}

export function updateAI(player, ctx, dt) {
  const { ball, diff, controlled, now } = ctx;
  const mates = ctx.players.filter((p) => p.team === player.team);
  const foes = ctx.players.filter((p) => p.team !== player.team);
  if (player === controlled) return; // the human drives this one
  if (player.role === 'GK') {
    keeperDecision(player, ball, dt);
    clampToPitch(player);
    return;
  }
  // Reaction delay: weaker sides hesitate before moving.
  if (!player.reactAt || now >= player.reactAt) {
    player.reactAt = now + diff.aiReact * (0.2 + Math.random() * 0.3);
  } else {
    stopPlayer(player);
    clampToPitch(player);
    return;
  }

  const ourBall = ball.owner && ball.owner.team === player.team;
  if (ball.owner === player) {
    const decision = carrierDecision(player, mates, foes, ball, diff, dt);
    ctx.aiAction = ctx.aiAction || {};
    if (decision.action === 'shoot') ctx.aiAction[player.id] = decision;
    else if (decision.action === 'pass') ctx.aiAction[player.id] = decision;
    else moveToward(player, decision.tx, decision.ty, AI_SPEED * diff.aiSpeed, dt);
    clampToPitch(player);
    return;
  }
  if (ourBall) {
    // Support run: push upfield into space ahead of the carrier.
    const spot = formationSpot(player, ball);
    const attackDir = player.team === 'home' ? 1 : -1;
    const tx = spot.x + attackDir * 70;
    const ty = spot.y + (player.role === 'FW' ? (ball.y - CENTRE.y) * 0.2 : 0);
    moveToward(player, tx, ty, AI_SPEED * 0.85 * diff.aiSpeed, dt);
    clampToPitch(player);
    return;
  }
  // Defending: the closest outfielder presses, the rest hold shape.
  const outfield = mates.filter((m) => m.role !== 'GK' && m !== controlled);
  const closest = outfield.reduce((best, m) => {
    const d = Math.hypot(m.x - ball.x, m.y - ball.y);
    return d < best.d ? { m, d } : best;
  }, { m: null, d: Infinity });
  if (closest.m === player) {
    const speed = AI_SPEED * diff.aiSpeed * (ball.owner ? 1.08 : 0.95);
    moveToward(player, ball.x, ball.y, speed, dt);
  } else {
    const spot = formationSpot(player, ball);
    moveToward(player, spot.x, spot.y, AI_SPEED * 0.8 * diff.aiSpeed, dt);
  }
  clampToPitch(player);
}

export { TACKLE_RANGE, WALK_SPEED };
