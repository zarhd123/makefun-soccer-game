// Kampung Kick — the match itself: state machine, kickoff, goals,
// halftime, full time, and who the human controls right now.
// One clear job: own the match state and advance it every frame.

import {
  PITCH, CENTRE, MATCH_SECONDS, HALF_SECONDS, GOAL_CELEBRATION_SECONDS,
  HALFTIME_SECONDS, PLAYER_RADIUS, WALK_SPEED, SPRINT_SPEED,
  STAMINA_MAX, STAMINA_DRAIN_PER_SECOND, STAMINA_REGEN_PER_SECOND,
  HOME_TEAM, AWAY_TEAM, FORMATION, DIFFICULTY,
} from './config.js';
import { createBall, carryBall, passBall, shootBall, updateBall, tryPickup, tryTackle, goalScoredBy } from './physics.js';
import { updateAI, formationSpot, carrierDecision } from './ai.js';
import { moveVector, sprintHeld, pressed, mouse, consumeClick, insideButton } from './input.js';
import { playWhistle, playGoalCheer, playKick, playSave, setCrowdExcitement, toggleMute, isMuted, unlockAudio } from './audio.js';

let playerId = 0;

function makePlayer(team, slot, teamDef) {
  const anchor = FORMATION[slot];
  const x = team === 'home'
    ? PITCH.left + anchor.x * (PITCH.right - PITCH.left)
    : PITCH.right - anchor.x * (PITCH.right - PITCH.left);
  const y = PITCH.top + anchor.y * (PITCH.bottom - PITCH.top);
  return {
    id: ++playerId,
    team,
    slot,
    role: anchor.role,
    number: team === 'home' ? slot + 1 : slot + 11,
    x, y, vx: 0, vy: 0,
    faceX: team === 'home' ? 1 : -1,
    faceY: 0,
    stamina: STAMINA_MAX,
    shirt: teamDef.shirt,
    shorts: teamDef.shorts,
    trim: teamDef.trim,
    tackleReadyAt: 0,
    reactAt: 0,
  };
}

export function createMatch(difficultyKey = 'normal') {
  const players = [];
  for (let s = 0; s < FORMATION.length; s++) players.push(makePlayer('home', s, HOME_TEAM));
  for (let s = 0; s < FORMATION.length; s++) players.push(makePlayer('away', s, AWAY_TEAM));
  return {
    phase: 'title', // title | play | goal | halftime | fulltime | paused
    phaseBeforePause: null,
    clock: MATCH_SECONDS,
    clockScale: 1,
    half: 1,
    score: [0, 0],
    shotsTaken: [0, 0],
    players,
    ball: createBall(),
    controlled: null,
    difficulty: difficultyKey,
    diff: DIFFICULTY[difficultyKey],
    difficultyButtons: {},
    startButton: { x: 490, y: 470, w: 300, h: 64 },
    againButton: { x: 490, y: 420, w: 300, h: 64 },
    banner: null,
    bannerTimer: 0,
    phaseTimer: 0,
    crowdExcite: 0,
    particles: [],
    muted: false,
    now: 0,
    time: 0,
    goalScorer: null,
    aiAction: {},
    lastHalf: 1,
  };
}

export function resetPositions(state, kickoffTeam) {
  for (const p of state.players) {
    const spot = formationSpot(p, { x: CENTRE.x, y: CENTRE.y });
    p.x = spot.x;
    p.y = spot.y;
    p.vx = 0;
    p.vy = 0;
    p.faceX = p.team === 'home' ? 1 : -1;
    p.faceY = 0;
    p.stamina = STAMINA_MAX;
  }
  // The kickoff side's forward takes the ball at the centre spot.
  const fw = state.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  fw.x = CENTRE.x - (kickoffTeam === 'home' ? 14 : -14);
  fw.y = CENTRE.y;
  state.ball = createBall();
  state.ball.x = CENTRE.x;
  state.ball.y = CENTRE.y;
  state.ball.owner = fw;
  pickControlled(state);
}

export function startMatch(state) {
  resetPositions(state, 'home');
  state.phase = 'play';
  state.clock = MATCH_SECONDS;
  state.half = 1;
  state.lastHalf = 1;
  state.score = [0, 0];
  state.shotsTaken = [0, 0];
  state.banner = null;
  state.crowdExcite = 0;
  state.particles = [];
  unlockAudio();
  playWhistle(1);
}

function pickControlled(state) {
  // The human plays the home outfielder nearest the ball; the carrier
  // when the home side has it, the nearest chaser when it does not.
  const outfield = state.players.filter((p) => p.team === 'home' && p.role !== 'GK');
  if (state.ball.owner && state.ball.owner.team === 'home') {
    state.controlled = state.ball.owner;
    return;
  }
  let best = null;
  let bestD = Infinity;
  for (const p of outfield) {
    const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  state.controlled = best;
}

function burstConfetti(state, x, y) {
  const colors = ['#ffd23f', '#ff6b6b', '#4ecdc4', '#ffffff', '#ff9f43'];
  for (let i = 0; i < 120; i++) {
    state.particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 420,
      vy: -Math.random() * 320 - 40,
      life: 1.4 + Math.random() * 0.8,
      maxLife: 2.2,
      color: colors[i % colors.length],
    });
  }
}

function updateParticles(state, dt) {
  for (const pt of state.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 520 * dt;
    pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
}

function onGoal(state, team) {
  state.score[team === 'home' ? 0 : 1] += 1;
  state.goalScorer = team;
  state.phase = 'goal';
  state.phaseTimer = GOAL_CELEBRATION_SECONDS;
  state.crowdExcite = 1;
  setCrowdExcitement(1);
  playGoalCheer();
  playWhistle(1);
  const gx = team === 'home' ? PITCH.right : PITCH.left;
  burstConfetti(state, gx, CENTRE.y);
  state.banner = {
    title: 'GOOOL!',
    sub: team === 'home' ? 'WARTEG UNITED score!' : 'ANGKRINGAN FC score!',
  };
  state.bannerTimer = GOAL_CELEBRATION_SECONDS;
}

function updateControlled(state, dt) {
  const p = state.controlled;
  if (!p) return;
  const mv = moveVector();
  const wantSprint = sprintHeld() && p.stamina > 5 && (mv.x !== 0 || mv.y !== 0);
  const speed = wantSprint ? SPRINT_SPEED : WALK_SPEED;
  if (wantSprint) p.stamina = Math.max(0, p.stamina - STAMINA_DRAIN_PER_SECOND * dt);
  else p.stamina = Math.min(STAMINA_MAX, p.stamina + STAMINA_REGEN_PER_SECOND * dt);
  p.x += mv.x * speed * dt;
  p.y += mv.y * speed * dt;
  p.x = Math.max(PITCH.left + PLAYER_RADIUS, Math.min(PITCH.right - PLAYER_RADIUS, p.x));
  p.y = Math.max(PITCH.top + PLAYER_RADIUS, Math.min(PITCH.bottom - PLAYER_RADIUS, p.y));
  if (mv.x !== 0 || mv.y !== 0) {
    p.faceX = mv.x;
    p.faceY = mv.y;
    p.vx = mv.x * speed;
    p.vy = mv.y * speed;
  } else {
    p.vx = 0;
    p.vy = 0;
  }
  if (state.ball.owner === p) {
    if (pressed('KeyX')) {
      const mates = state.players.filter((q) => q.team === 'home' && q !== p && q.role !== 'GK');
      let best = null;
      let bestScore = -Infinity;
      for (const m of mates) {
        const forward = m.x - p.x; // home attacks right
        const d = Math.hypot(m.x - p.x, m.y - p.y) || 1;
        const score = forward * 1.5 - d * 0.4;
        if (score > bestScore) {
          bestScore = score;
          best = m;
        }
      }
      if (best) passBall(state.ball, p, best);
    }
    if (pressed('Space') || pressed('KeyZ')) {
      const gx = PITCH.right;
      const gy = CENTRE.y + (Math.random() * 80 - 40);
      shootBall(state.ball, p, gx, gy, 1);
      state.shotsTaken[0] += 1;
    }
  }
}

function runAIActions(state) {
  for (const [id, action] of Object.entries(state.aiAction)) {
    const p = state.players.find((q) => q.id === Number(id));
    if (!p || state.ball.owner !== p) continue;
    if (action.action === 'shoot') {
      const gx = p.team === 'home' ? PITCH.right : PITCH.left;
      shootBall(state.ball, p, gx, action.ty, 0.95);
      state.shotsTaken[p.team === 'home' ? 0 : 1] += 1;
    } else if (action.action === 'pass') {
      passBall(state.ball, p, action.to);
    }
  }
  state.aiAction = {};
}

function switchControlIfNeeded(state) {
  const prev = state.controlled;
  pickControlled(state);
  return state.controlled !== prev;
}

export function updateMatch(state, rawDt) {
  const dt = Math.min(rawDt, 0.05);
  state.now += dt;
  state.time += dt;
  state.crowdExcite = Math.max(0, state.crowdExcite - dt * 0.25);
  updateParticles(state, dt);
  if (state.bannerTimer > 0) {
    state.bannerTimer -= dt;
    if (state.bannerTimer <= 0) state.banner = null;
  }

  if (state.phase === 'title') {
    if (consumeClick()) {
      unlockAudio();
      for (const [k, b] of Object.entries(state.difficultyButtons)) {
        if (insideButton(b)) {
          state.difficulty = k;
          state.diff = DIFFICULTY[k];
          return;
        }
      }
      if (insideButton(state.startButton)) startMatch(state);
    }
    return;
  }
  if (state.phase === 'fulltime') {
    if (consumeClick() && insideButton(state.againButton)) startMatch(state);
    return;
  }
  if (state.phase === 'paused') {
    if (pressed('KeyP') || pressed('Escape')) state.phase = state.phaseBeforePause || 'play';
    return;
  }
  if (pressed('KeyP') || pressed('Escape')) {
    state.phaseBeforePause = state.phase;
    state.phase = 'paused';
    return;
  }
  if (pressed('KeyM')) {
    state.muted = toggleMute();
    return;
  }

  if (state.phase === 'goal') {
    state.phaseTimer -= dt;
    updateBall(state.ball, dt);
    if (state.phaseTimer <= 0) {
      const conceding = state.goalScorer === 'home' ? 'away' : 'home';
      resetPositions(state, conceding);
      state.phase = 'play';
    }
    return;
  }
  if (state.phase === 'halftime') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      state.half = 2;
      resetPositions(state, 'away');
      state.phase = 'play';
      playWhistle(1);
    }
    return;
  }

  // phase === 'play'
  state.clock -= dt * state.clockScale;
  if (state.clock <= HALF_SECONDS && state.half === 1) {
    state.half = 2;
    state.lastHalf = 2;
    state.phase = 'halftime';
    state.phaseTimer = HALFTIME_SECONDS;
    state.banner = { title: 'HALF TIME', sub: `${HOME_TEAM.name} ${state.score[0]} — ${state.score[1]} ${AWAY_TEAM.name}` };
    state.bannerTimer = HALFTIME_SECONDS;
    playWhistle(2);
    return;
  }
  if (state.clock <= 0) {
    state.clock = 0;
    state.phase = 'fulltime';
    state.banner = null;
    setCrowdExcitement(0.4);
    playWhistle(3);
    return;
  }

  // Players.
  const ctx = { players: state.players, ball: state.ball, diff: state.diff, controlled: state.controlled, now: state.now, aiAction: state.aiAction };
  for (const p of state.players) updateAI(p, ctx, dt);
  state.aiAction = ctx.aiAction;
  updateControlled(state, dt);
  runAIActions(state);

  // Ball.
  if (state.ball.owner) carryBall(state.ball, state.ball.owner);
  else updateBall(state.ball, dt);
  tryPickup(state.ball, state.players);
  tryTackle(state.ball, state.players, state.now);
  switchControlIfNeeded(state);

  // A shot saved by the keeper's body: slow the ball, play the save sound.
  if (!state.ball.owner) {
    for (const p of state.players) {
      if (p.role !== 'GK') continue;
      const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
      if (d < PLAYER_RADIUS + 10 && Math.hypot(state.ball.vx, state.ball.vy) > 380) {
        state.ball.vx *= -0.25;
        state.ball.vy *= 0.4;
        state.ball.vz = 40;
        playSave();
      }
    }
  }

  const scorer = goalScoredBy(state.ball);
  if (scorer) onGoal(state, scorer);
}
