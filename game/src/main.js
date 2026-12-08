// Kampung Kick — bootstrap and frame loop.
// One clear job: wire the canvas, the match and the HUD together, and
// stage the four screenshot scenes the entry hands in.

import { CANVAS_W, CANVAS_H, PITCH, CENTRE, MATCH_SECONDS } from './config.js';
import { createMatch, updateMatch, resetPositions, startMatch } from './game.js';
import { renderWorld } from './render.js';
import { drawScoreboard, drawHints, drawBanner, drawTitleScreen, drawFullTimeScreen, drawPaused } from './hud.js';
import { attachInput, mouse } from './input.js';
import { setCrowdExcitement } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;
attachInput(canvas);

const params = new URLSearchParams(window.location.search);
const state = createMatch(params.get('difficulty') || 'normal');
if (params.get('clockscale')) state.clockScale = Number(params.get('clockscale')) || 1;

const HOME = () => state.players.filter((p) => p.team === 'home');
const AWAY = () => state.players.filter((p) => p.team === 'away');
const byRole = (team, role) => state.players.find((p) => p.team === team && p.role === role);

// Stage a scene for a screenshot: each one is the real game with its
// state set to a moment worth showing, then left running.
function stageScene(scene) {
  if (scene === 'kickoff') {
    startMatch(state);
    state.clock = 167; // 2:47 on the clock, 13 seconds played
    state.ball.owner = byRole('home', 'MF');
    byRole('home', 'MF').x = CENTRE.x + 40;
    byRole('home', 'MF').y = CENTRE.y - 30;
    state.controlled = byRole('home', 'MF');
    // Spread the sides out so the cover reads at a glance: no pile-up
    // at the centre spot, and nobody stealing the ball mid-screenshot.
    byRole('away', 'MF').x = 830;
    byRole('away', 'MF').y = 320;
    byRole('away', 'FW').x = 880;
    byRole('away', 'FW').y = 560;
    byRole('home', 'FW').x = 700;
    byRole('home', 'FW').y = 500;
  } else if (scene === 'attack') {
    startMatch(state);
    state.clock = 72; // 1:12 left, second half, tense
    state.half = 2;
    state.score = [1, 0];
    // A shot in flight, bending just wide of the top corner: the striker
    // has just let fly, the keeper is beaten to the far side, and the ball
    // cannot be tackled mid-flight so the frame holds.
    const fw = byRole('home', 'FW');
    fw.x = 990;
    fw.y = CENTRE.y + 20;
    fw.faceX = 1;
    state.ball.owner = null;
    state.ball.x = 1060;
    state.ball.y = CENTRE.y + 8;
    state.ball.vx = 380;
    state.ball.vy = -220;
    state.ball.z = 18; // visibly lifted, frozen mid-flight
    state.ball.vz = 110;
    state.controlled = fw;
    const df = byRole('away', 'DF');
    df.x = 1150;
    df.y = CENTRE.y - 140;
    const df2 = AWAY().find((p) => p.role === 'MF');
    df2.x = 930;
    df2.y = CENTRE.y + 110;
    const gk = byRole('away', 'GK');
    gk.x = PITCH.right - 40;
    gk.y = CENTRE.y + 120; // beaten to the far side, off the shot's line
    // Keep the midfield pair apart so the shot reads cleanly.
    byRole('home', 'MF').x = 700;
    byRole('home', 'MF').y = CENTRE.y + 45;
  } else if (scene === 'goal') {
    startMatch(state);
    state.clock = 41;
    state.half = 2;
    state.score = [2, 1];
    state.ball.owner = null;
    state.ball.x = PITCH.right + 12;
    state.ball.y = CENTRE.y - 8;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.phase = 'goal';
    state.phaseTimer = 2.2;
    state.goalScorer = 'home';
    state.crowdExcite = 1;
    setCrowdExcitement(1);
    state.banner = { title: 'GOOOL!', sub: 'WARTEG UNITED score!' };
    state.bannerTimer = 2.2;
    // A goal-mouth scramble behind the banner: scorer, beaten keeper,
    // and defenders arriving too late.
    byRole('home', 'FW').x = 1010;
    byRole('home', 'FW').y = CENTRE.y - 20;
    byRole('home', 'MF').x = 900;
    byRole('home', 'MF').y = CENTRE.y - 110;
    byRole('away', 'DF').x = 1080;
    byRole('away', 'DF').y = CENTRE.y + 55;
    byRole('away', 'GK').x = PITCH.right - 12;
    byRole('away', 'GK').y = CENTRE.y + 45;
    byRole('away', 'MF').x = 950;
    byRole('away', 'MF').y = CENTRE.y + 90;
    for (let i = 0; i < 90; i++) {
      state.particles.push({
        x: PITCH.right - 60 + Math.random() * 120,
        y: CENTRE.y - 120 + Math.random() * 120,
        vx: (Math.random() - 0.5) * 300,
        vy: -Math.random() * 260,
        life: 1.6,
        maxLife: 1.6,
        color: ['#ffd23f', '#ff6b6b', '#4ecdc4', '#ffffff'][i % 4],
      });
    }
  } else if (scene === 'fulltime') {
    startMatch(state);
    state.clock = 0;
    state.score = [3, 2];
    state.shotsTaken = [9, 7];
    state.phase = 'fulltime';
  }
}

const scene = params.get('scene');
if (scene) stageScene(scene);
// Freeze the frame for a screenshot staging: the scene is rendered exactly
// as staged, with no simulation time passing before the capture.
const frozen = params.has('freeze');

let last = performance.now();
function frame(now) {
  const dt = (now - last) / 1000;
  last = now;
  if (!frozen) updateMatch(state, dt);
  renderWorld(ctx, state, state.time);
  if (state.phase !== 'title') {
    drawScoreboard(ctx, state);
    if (state.phase === 'play' || state.phase === 'goal' || state.phase === 'halftime') drawHints(ctx, state);
  }
  if (state.banner && state.phase !== 'fulltime') drawBanner(ctx, state.banner.title, state.banner.sub);
  if (state.phase === 'title') drawTitleScreen(ctx, state, state.time);
  if (state.phase === 'fulltime') drawFullTimeScreen(ctx, state);
  if (state.phase === 'paused') drawPaused(ctx);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test hook: the playtest drives the real game through this, never a stub.
window.__kampungKick = {
  state,
  startMatch: () => startMatch(state),
  mouse,
  version: 'kampung-kick-1.0.0',
};
