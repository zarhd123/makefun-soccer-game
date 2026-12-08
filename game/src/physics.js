// Kampung Kick — ball physics: rolling, bouncing off the street boards,
// flying shots that rise, goal detection, and winning the ball back.

import {
  PITCH, GOAL_MOUTH_HALF, GOAL_DEPTH, BALL_RADIUS, BALL_FRICTION,
  BALL_STOP_SPEED, PASS_SPEED, SHOT_SPEED, DRIBBLE_OFFSET,
  TACKLE_RANGE, TACKLE_COOLDOWN,
} from './config.js';
import { playBounce, playKick, playPass } from './audio.js';

export function createBall() {
  return { x: (PITCH.left + PITCH.right) / 2, y: (PITCH.top + PITCH.bottom) / 2, vx: 0, vy: 0, z: 0, vz: 0, owner: null };
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

export function goalMouthY() {
  const cy = (PITCH.top + PITCH.bottom) / 2;
  return { top: cy - GOAL_MOUTH_HALF, bottom: cy + GOAL_MOUTH_HALF };
}

// Home attacks right, away attacks left: a ball crossing the RIGHT line
// scores for home, the LEFT line for away.
export function goalScoredBy(ball) {
  const { top, bottom } = goalMouthY();
  if (ball.y < top || ball.y > bottom) return null;
  if (ball.x + BALL_RADIUS >= PITCH.right + GOAL_DEPTH) return 'home';
  if (ball.x - BALL_RADIUS <= PITCH.left - GOAL_DEPTH) return 'away';
  return null;
}

export function updateBall(ball, dt) {
  if (ball.owner) return; // glued to the carrier's feet
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  // A shot rises, then falls back to the grass.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 520 * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
      if (Math.abs(ball.vx) + Math.abs(ball.vy) > 240) playBounce();
    }
  }
  const friction = Math.pow(BALL_FRICTION, dt * 60);
  ball.vx *= friction;
  ball.vy *= friction;
  if (ballSpeed(ball) < BALL_STOP_SPEED) {
    ball.vx = 0;
    ball.vy = 0;
  }
  bounceOffBoards(ball);
}

function bounceOffBoards(ball) {
  const { top, bottom } = goalMouthY();
  const inMouth = ball.y > top && ball.y < bottom;
  if (!inMouth) {
    if (ball.x < PITCH.left + BALL_RADIUS) { ball.x = PITCH.left + BALL_RADIUS; ball.vx = Math.abs(ball.vx) * 0.72; playBounce(); }
    if (ball.x > PITCH.right - BALL_RADIUS) { ball.x = PITCH.right - BALL_RADIUS; ball.vx = -Math.abs(ball.vx) * 0.72; playBounce(); }
  } else {
    // Inside the mouth the ball may travel into the net's depth.
    if (ball.x < PITCH.left - GOAL_DEPTH + BALL_RADIUS) { ball.x = PITCH.left - GOAL_DEPTH + BALL_RADIUS; ball.vx = Math.abs(ball.vx) * 0.3; }
    if (ball.x > PITCH.right + GOAL_DEPTH - BALL_RADIUS) { ball.x = PITCH.right + GOAL_DEPTH - BALL_RADIUS; ball.vx = -Math.abs(ball.vx) * 0.3; }
  }
  if (ball.y < PITCH.top + BALL_RADIUS) { ball.y = PITCH.top + BALL_RADIUS; ball.vy = Math.abs(ball.vy) * 0.72; playBounce(); }
  if (ball.y > PITCH.bottom - BALL_RADIUS) { ball.y = PITCH.bottom - BALL_RADIUS; ball.vy = -Math.abs(ball.vy) * 0.72; playBounce(); }
}

// Stick the ball to the carrier's boots, just ahead of where they face.
export function carryBall(ball, carrier) {
  ball.x = carrier.x + carrier.faceX * DRIBBLE_OFFSET;
  ball.y = carrier.y + carrier.faceY * DRIBBLE_OFFSET;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
}

export function passBall(ball, from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const d = Math.hypot(dx, dy) || 1;
  const lead = 0.35; // pass ahead of the receiver's run
  const tx = to.x + (to.vx || 0) * lead;
  const ty = to.y + (to.vy || 0) * lead;
  const tdx = tx - from.x;
  const tdy = ty - from.y;
  const td = Math.hypot(tdx, tdy) || 1;
  ball.owner = null;
  ball.vx = (tdx / td) * PASS_SPEED;
  ball.vy = (tdy / td) * PASS_SPEED;
  ball.x = from.x + (dx / d) * 24;
  ball.y = from.y + (dy / d) * 24;
  playPass();
}

export function shootBall(ball, from, targetX, targetY, power = 1) {
  const dx = targetX - from.x;
  const dy = targetY - from.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.vx = (dx / d) * SHOT_SPEED * power;
  ball.vy = (dy / d) * SHOT_SPEED * power;
  ball.z = 2;
  ball.vz = 210 * power; // the shot rises off the grass
  ball.x = from.x + (dx / d) * 24;
  ball.y = from.y + (dy / d) * 24;
  playKick(power);
}

// A loose ball close to a player's feet is theirs.
export function tryPickup(ball, players) {
  if (ball.owner) return;
  if (ball.z > 26) return; // too high to trap
  if (ballSpeed(ball) > 620) return; // too hot to control
  let best = null;
  let bestD = 30;
  for (const p of players) {
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (best) ball.owner = best;
}

// A defender glued to the carrier for a beat wins the ball back.
export function tryTackle(ball, players, now) {
  const carrier = ball.owner;
  if (!carrier) return;
  for (const p of players) {
    if (p.team === carrier.team) continue;
    if (p.tackleReadyAt && now < p.tackleReadyAt) continue;
    const d = Math.hypot(p.x - carrier.x, p.y - carrier.y);
    if (d < TACKLE_RANGE) {
      p.tackleReadyAt = now + TACKLE_COOLDOWN;
      ball.owner = p;
      playKick(0.5);
      return;
    }
  }
}
