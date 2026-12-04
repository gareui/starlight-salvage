// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, how-to-play, play, paused and over.
//
// ?seed=N fixes the system. ?shot=start|play|scan|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, HARBOR, STEP } from './config.js';
import { createSeededRandom } from './random.js';
import { createWorld, EVENT_ARTIFACT, EVENT_DOCK, EVENT_HIT, EVENT_LOSE, EVENT_SCAN, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_DOCK, ACTION_HOWTO, ACTION_MUTE, ACTION_PAUSE, ACTION_SCAN, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_HOWTO, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createSeededRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best haul then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, audio.isMuted());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let howtoReturn = SCREEN_TITLE;
  let best = readBest();
  let regions = [];
  let accumulator = 0;
  let last = performance.now();
  let lastAlarm = 0;
  let wasScanning = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each discovery.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    lastAlarm = 0;
    wasScanning = false;
    screen = SCREEN_PLAY;
    announce('Playing. Chart six worlds, recover three artifacts, and come home before the clock runs out.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.credits > best) {
      best = world.state.credits;
      saveBest(best);
    }
    audio.setEngine(false);
    if (world.state.outcome === 'win') {
      audio.winFanfare();
      announce(`Contract complete. ${world.state.credits} credits banked.`);
    } else {
      audio.loseTone();
      announce(`Mission lost. ${world.state.credits} credits banked.`);
    }
  }

  function openHowto(from) {
    howtoReturn = from;
    screen = SCREEN_HOWTO;
    announce('How to play. Press H or click Back to return.');
  }

  function toggleMute() {
    audio.setMuted(!audio.isMuted());
    announce(audio.isMuted() ? 'Sound muted.' : 'Sound on.');
  }

  /** A click on a world (or the Harbor) marks it as the nav target; anywhere else clears it. */
  function pickTarget(logical) {
    const wx = logical.x + renderer.camera.x;
    const wy = logical.y + renderer.camera.y;
    let bestBody = null;
    let bestDist = Infinity;
    for (const body of [...world.state.worlds, HARBOR]) {
      const dist = Math.hypot(body.x - wx, body.y - wy);
      if (dist < Math.max(body.radius + 30, 70) && dist < bestDist) {
        bestBody = body;
        bestDist = dist;
      }
    }
    if (bestBody !== null) {
      world.state.navTarget = bestBody;
      audio.click();
      announce(`Target: ${bestBody.name}.`);
    } else {
      world.state.navTarget = null;
    }
  }

  function handleClicks() {
    for (const click of input.takeClicks()) {
      audio.unlock();
      const logical = renderer.toLogical(click.x, click.y);
      for (const region of regions) {
        if (logical.x >= region.x && logical.x <= region.x + region.w && logical.y >= region.y && logical.y <= region.y + region.h) {
          if (region.id === 'play' || region.id === 'again') startGame();
          else if (region.id === 'howto') openHowto(SCREEN_TITLE);
          else if (region.id === 'back') screen = howtoReturn;
          else if (region.id === 'mute') toggleMute();
          return;
        }
      }
      if (screen === SCREEN_PLAY) pickTarget(logical);
      else if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) toggleMute();
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) startGame();
      else if (actions & ACTION_HOWTO) openHowto(SCREEN_TITLE);
    } else if (screen === SCREEN_HOWTO) {
      if (actions & (ACTION_CONFIRM | ACTION_HOWTO)) screen = howtoReturn;
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        audio.setEngine(false);
        announce('Paused.');
      } else if (actions & ACTION_HOWTO) openHowto(SCREEN_PLAY);
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) startGame();
    }
    return actions;
  }

  function react(events) {
    if (events & EVENT_SCAN) {
      audio.scanDone();
      announce(world.state.log[world.state.log.length - 1]?.text ?? 'Scan complete.');
    }
    if (events & EVENT_DOCK) audio.dockChime();
    if (events & EVENT_ARTIFACT) audio.artifactFanfare();
    if (events & EVENT_HIT) {
      audio.hitThud();
      announce(`Asteroid strike. Hull ${Math.ceil(world.state.hull)}.`);
    }
    if (events & (EVENT_WIN | EVENT_LOSE)) endGame();
  }

  function step(actions, firstStep) {
    const control = {
      turn: input.turn(),
      thrust: input.thrusting(),
      brake: input.braking(),
      scan: firstStep && !!(actions & ACTION_SCAN),
      dock: firstStep && !!(actions & ACTION_DOCK),
    };
    if (screen === SCREEN_TITLE || screen === SCREEN_HOWTO) {
      world.step(STEP, { turn: 0, thrust: false, brake: false, scan: false, dock: false }, true);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const scanning = world.state.scan !== null;
    if (!scanning && wasScanning) {
      // A scan just finished or was lost; the sound already fired on its event.
    }
    if (!wasScanning && scanning) audio.scanPing();
    wasScanning = scanning;
    const events = world.step(STEP, control, false);
    react(events);
    audio.setEngine(world.state.ship.thrusting);
    if (world.state.fuel < 20 && world.state.fuel > 0 && world.state.elapsed - lastAlarm > 2) {
      lastAlarm = world.state.elapsed;
      audio.alarm();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    handleClicks();
    let firstStep = true;
    while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_HOWTO || screen === SCREEN_PLAY)) {
      step(actions, firstStep);
      firstStep = false;
      accumulator -= STEP;
    }
    if (screen === SCREEN_PAUSED || screen === SCREEN_OVER) accumulator = 0;
    regions = renderer.draw(world.state, screen, best, audio.isMuted());
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.setEngine(false);
      announce('Paused.');
    }
  });
  window.addEventListener('keydown', () => audio.unlock(), { once: true });
  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });

  announce('Starlight Salvage. Press Space or click Launch to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
