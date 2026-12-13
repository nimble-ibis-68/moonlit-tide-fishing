// Moonlit Tide Fishing — a complete little fishing game on one canvas.
// Cast with timing, read the nibbles, hook on the bite, then reel against a
// fish that surges: hold to gain line, ease off or the line snaps. Meet each
// day's coin quota across three moonlit spots, spend earnings on bait and
// gear, and fill the collection log — up to the Moon Leviathan itself.
import { SPECIES, RARITIES, BAITS, pickSpecies, rollWeight, valueOf, drawFish } from './fish.js';
import { Sound } from './audio.js';

const W = 1280;
const H = 720;
const WATER_Y = 322;
const PIER_X = 292;          // end of the pier
const DECK_Y = 336;
const ANGLER = { x: 196, y: DECK_Y };

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const sound = new Sound();

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

// Seeded RNG so screenshot scenes are deterministic; live play reseeds.
let seed = SHOT ? 20261213 : (Date.now() % 2147483647);
function rng() {
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rand = (a, b) => a + rng() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

const SPOTS = [
  {
    name: 'Moonlit Pier', sub: 'Calm water, friendly fish',
    sky: ['#1b2a52', '#3a4a7d', '#c97b5a'], water: ['#1d4e6e', '#0d2c47', '#071a2c'],
    moon: '#f7ead0', bias: { perch: 1.5, koi: 1.4, sardine: 1.3 },
  },
  {
    name: 'Coral Cove', sub: 'Warm shallows, bold biters',
    sky: ['#241d4e', '#5b3a72', '#e08a63'], water: ['#17607a', '#0c3a57', '#062236'],
    moon: '#ffe9c4', bias: { trout: 2.0, ray: 1.7, tuna: 1.4 },
  },
  {
    name: 'Starfall Deep', sub: 'Dark water, legendary shadows',
    sky: ['#0a1230', '#1d2a5c', '#4a4a86'], water: ['#123a63', '#081f3a', '#040f20'],
    moon: '#eef3ff', bias: { angler: 2.2, marlin: 2.0, levi: 2.4, carp: 1.6 },
  },
];

const UPGRADES = [
  { id: 'line', name: 'Braided Line', cost: 90, desc: 'Tension builds 30% slower. Fewer snaps.' },
  { id: 'reel', name: 'Swift Reel', cost: 120, desc: 'Reel in 35% faster.' },
  { id: 'charm', name: 'Lucky Charm', cost: 150, desc: 'Every catch is worth +25% coins.' },
];

const G = {
  state: 'title',        // title aim charge cast wait bite reel catch shop over
  paused: false,
  showLog: false,
  t: 0,
  day: 1,
  spot: 0,
  timeLeft: 90,
  dayLength: 90,
  quota: 160,
  dayCoins: 0,
  coins: 40,
  totalEarned: 0,
  caughtToday: 0,
  totalCaught: 0,
  bestKg: 0,
  baitIndex: 0,
  upgrades: { line: false, reel: false, charm: false },
  log: {},               // species id -> {count, best}
  angle: -0.72,          // cast aim, radians
  power: 0,
  powerDir: 1,
  bobber: null,          // {x,y,vx,vy,landed}
  hooked: null,          // the fish on the line / approaching
  waitTimer: 0,
  nibbleAt: 0,
  biteWindow: 0,
  tension: 0,
  reelDist: 0,
  surge: 0,              // 0 calm .. 1 full surge
  surgeTimer: 0,
  slackTimer: 0,
  message: '',
  messageT: 0,
  lastCatch: null,
  catchT: 0,
  shake: 0,
  fish: [],
  particles: [],
  ripples: [],
  bubbles: [],
  stars: [],
  clouds: [],
  holding: false,
  holdSource: null,
  buttons: [],
  reelClickT: 0,
  strainT: 0,
  dayResult: null,
};

for (let i = 0; i < 150; i++) G.stars.push({ x: rng() * W, y: rng() * 250, r: rand(0.6, 2.1), tw: rand(0, 6.28) });
for (let i = 0; i < 6; i++) G.clouds.push({ x: rng() * W, y: rand(28, 150), s: rand(0.7, 1.6), v: rand(2, 6) });
for (let i = 0; i < 46; i++) G.bubbles.push({ x: rand(330, 1260), y: rand(WATER_Y + 30, 680), r: rand(1, 3.4), v: rand(8, 26) });

function spawnAmbientFish(n) {
  G.fish = [];
  for (let i = 0; i < n; i++) {
    const sp = pickSpecies(rng, BAITS[G.baitIndex], G.day, SPOTS[G.spot].bias);
    const dir = rng() < 0.5 ? 1 : -1;
    G.fish.push({
      species: sp,
      x: rand(380, 1220),
      y: WATER_Y + 46 + sp.depth * 270 + rand(-26, 26),
      dir,
      speed: rand(14, 34) * (1.25 - sp.size * 0.22),
      wag: rand(0, 6.28),
      len: 52 * sp.size * rand(0.8, 1.15),
      bobPhase: rand(0, 6.28),
      interested: false,
    });
  }
}
spawnAmbientFish(13);

function say(msg, dur = 2.6) { G.message = msg; G.messageT = dur; }

function startDay() {
  G.spot = (G.day - 1) % SPOTS.length;
  G.timeLeft = G.dayLength;
  G.quota = 140 + (G.day - 1) * 130;
  G.dayCoins = 0;
  G.caughtToday = 0;
  G.state = 'aim';
  G.bobber = null;
  G.hooked = null;
  G.tension = 0;
  spawnAmbientFish(13);
  say(`Day ${G.day} — ${SPOTS[G.spot].name}. Earn ${G.quota} coins before the moon sets!`, 3.6);
}

function newGame() {
  G.day = 1;
  G.coins = 40;
  G.totalEarned = 0;
  G.totalCaught = 0;
  G.bestKg = 0;
  G.baitIndex = 0;
  G.upgrades = { line: false, reel: false, charm: false };
  G.log = {};
  startDay();
}

function rodTip() {
  const bend = G.state === 'reel' ? G.tension * 0.5 : G.state === 'charge' ? G.power * 0.0022 : 0.06;
  const baseAngle = G.state === 'aim' || G.state === 'charge' ? G.angle : -0.62;
  const len = 168;
  const hand = { x: ANGLER.x + 26, y: ANGLER.y - 74 };
  return {
    hand,
    tip: { x: hand.x + Math.cos(baseAngle) * len, y: hand.y + Math.sin(baseAngle) * len + bend * 46 },
    bend,
    angle: baseAngle,
  };
}

function beginCharge() {
  if (G.state !== 'aim') return;
  G.state = 'charge';
  G.power = 0;
  G.powerDir = 1;
}

function releaseCast() {
  if (G.state !== 'charge') return;
  const bait = BAITS[G.baitIndex];
  if (bait.cost > 0) {
    if (G.coins < bait.cost) {
      say(`Not enough coins for ${bait.name} — switched to Earthworm.`);
      G.baitIndex = 0;
      sound.deny();
    } else {
      G.coins -= bait.cost;
    }
  }
  const { tip } = rodTip();
  const speed = 340 + G.power * 6.4;
  G.bobber = {
    x: tip.x, y: tip.y,
    vx: Math.cos(G.angle) * speed,
    vy: Math.sin(G.angle) * speed,
    landed: false,
    dip: 0,
  };
  G.state = 'cast';
  sound.cast();
}

function landBobber() {
  const b = G.bobber;
  b.landed = true;
  b.y = WATER_Y + 4;
  splash(b.x, WATER_Y, 16, '#cfe9ff');
  ripple(b.x, 1);
  sound.splash(false);
  // The farther the cast, the deeper and rarer the visitor.
  const reach = clamp((b.x - 380) / 780, 0, 1);
  const bait = BAITS[G.baitIndex];
  const species = pickSpecies(rng, { ...bait, rareBoost: bait.rareBoost + reach * 0.8 }, G.day, SPOTS[G.spot].bias);
  const kg = rollWeight(rng, species);
  G.hooked = {
    species, kg,
    x: clamp(b.x + rand(-260, 260), 420, 1230),
    y: WATER_Y + 60 + species.depth * 250,
    dir: 1, wag: rand(0, 6.28),
    len: (46 + kg * 2.6) * species.size,
    approach: 0,
    nibbles: 0,
  };
  G.hooked.len = clamp(G.hooked.len, 44, 190);
  G.state = 'wait';
  G.waitTimer = 0;
  G.nibbleAt = rand(1.6, 3.4) / bait.biteSpeed;
  say('The bobber settles… watch for nibbles.');
}

function startBite() {
  G.state = 'bite';
  G.biteWindow = 0.85;
  if (G.bobber) G.bobber.dip = 1;
  splash(G.bobber.x, WATER_Y, 12, '#ffffff');
  ripple(G.bobber.x, 1.6);
  sound.bite();
}

function hookFish() {
  G.state = 'reel';
  G.tension = 0.22;
  G.reelDist = Math.max(120, G.bobber.x - PIER_X);
  G.surge = 0;
  G.surgeTimer = rand(1.1, 2.0);
  G.slackTimer = 0;
  sound.hook();
  say(`Hooked a ${G.hooked.species.name}! Hold to reel — ease off when it surges!`, 3);
}

function loseFish(reason) {
  if (reason === 'snap') { sound.snap(); say('SNAP! The line broke — too much tension.'); }
  else if (reason === 'escape') { sound.escape(); say('It slipped away… keep some tension on the line.'); }
  else { sound.escape(); say('Too slow — it stole the bait and vanished.'); }
  if (G.bobber) { splash(G.bobber.x, WATER_Y, 14, '#cfe9ff'); ripple(G.bobber.x, 1.3); }
  G.hooked = null;
  G.bobber = null;
  G.tension = 0;
  G.state = 'aim';
}

function landCatch() {
  const h = G.hooked;
  const value = Math.round(valueOf(h.species, h.kg) * (G.upgrades.charm ? 1.25 : 1));
  G.lastCatch = { species: h.species, kg: h.kg, value };
  G.coins += value;
  G.dayCoins += value;
  G.totalEarned += value;
  G.caughtToday += 1;
  G.totalCaught += 1;
  G.bestKg = Math.max(G.bestKg, h.kg);
  const entry = G.log[h.species.id] || { count: 0, best: 0 };
  entry.count += 1;
  entry.best = Math.max(entry.best, h.kg);
  G.log[h.species.id] = entry;
  G.state = 'catch';
  G.catchT = 0;
  G.bobber = null;
  G.tension = 0;
  splash(PIER_X + 30, WATER_Y, 34, '#ffe9a8');
  confetti(ANGLER.x + 90, ANGLER.y - 150, h.species.rarity);
  sound.splash(true);
  sound.fanfare(h.species.rarity);
  sound.coin();
}

function endDay() {
  const met = G.dayCoins >= G.quota;
  G.dayResult = { met, coins: G.dayCoins, quota: G.quota, caught: G.caughtToday };
  G.hooked = null;
  G.bobber = null;
  sound.dayEnd(met);
  if (met) {
    G.state = 'shop';
  } else {
    G.state = 'over';
  }
}

// ------------------------------------------------------------- particles
function splash(x, y, n, color) {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      x, y, vx: rand(-90, 90), vy: rand(-230, -40),
      life: rand(0.35, 0.8), max: 0.8, r: rand(1.5, 4), color, grav: 620, kind: 'drop',
    });
  }
}
function confetti(x, y, rarity) {
  const colors = ['#ffd257', '#7fe0a8', '#5fc4ff', '#ff9ecb', '#c792ff'];
  const n = 26 + rarity * 16;
  for (let i = 0; i < n; i++) {
    G.particles.push({
      x: x + rand(-40, 40), y: y + rand(-20, 20),
      vx: rand(-170, 170), vy: rand(-260, -40),
      life: rand(0.8, 1.7), max: 1.7, r: rand(2.5, 5),
      color: colors[Math.floor(rng() * colors.length)], grav: 300, kind: 'confetti',
      rot: rand(0, 6.28), vr: rand(-8, 8),
    });
  }
}
function sparkle(x, y, n, color) {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      x: x + rand(-30, 30), y: y + rand(-16, 16),
      vx: rand(-24, 24), vy: rand(-46, -8),
      life: rand(0.5, 1.2), max: 1.2, r: rand(1.5, 3.4), color, grav: -30, kind: 'spark',
    });
  }
}
function ripple(x, scale) { G.ripples.push({ x, r: 6, a: 0.75, scale }); }

// ----------------------------------------------------------------- input
function press() {
  sound.ensure();
  if (G.paused || G.showLog) return;
  if (G.state === 'aim') beginCharge();
  else if (G.state === 'bite') hookFish();
  else if (G.state === 'wait') {
    // Striking at a nibble scares the fish off — patience is the mechanic.
    if (G.hooked && G.hooked.nibbles > 0) loseFish('early');
  }
}
function release() {
  if (G.state === 'charge') releaseCast();
}

function pointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) / rect.width * W,
    y: (e.clientY - rect.top) / rect.height * H,
  };
}

canvas.addEventListener('pointerdown', (e) => {
  sound.ensure();
  const p = pointerPos(e);
  for (const b of G.buttons) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      b.action();
      return;
    }
  }
  G.holding = true;
  G.holdSource = 'pointer';
  press();
});
window.addEventListener('pointerup', () => {
  if (G.holdSource === 'pointer') { G.holding = false; G.holdSource = null; release(); }
});
canvas.addEventListener('pointermove', (e) => {
  if (G.state !== 'aim' && G.state !== 'charge') return;
  const p = pointerPos(e);
  const { hand } = rodTip();
  const a = Math.atan2(p.y - hand.y, Math.max(60, p.x - hand.x));
  G.angle = clamp(a, -1.25, -0.18);
});

const keys = {};
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys[e.code] = true;
  sound.ensure();
  if (e.code === 'KeyM') { say(sound.toggleMute() ? 'Sound off (M)' : 'Sound on (M)'); return; }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (G.showLog) G.showLog = false;
    else if (['aim', 'charge', 'cast', 'wait', 'bite', 'reel'].includes(G.state)) G.paused = !G.paused;
    return;
  }
  if (e.code === 'KeyL') { G.showLog = !G.showLog; sound.ui(); return; }
  if (G.paused || G.showLog) return;
  if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
    if (G.state === 'aim') {
      G.baitIndex = Number(e.code.slice(-1)) - 1;
      say(`Bait: ${BAITS[G.baitIndex].name}${BAITS[G.baitIndex].cost ? ` (${BAITS[G.baitIndex].cost} coins per cast)` : ' (free)'}`);
      sound.ui();
    }
    return;
  }
  if (e.code === 'Space' || e.code === 'Enter') {
    e.preventDefault();
    if (G.state === 'title') { newGame(); return; }
    if (G.state === 'over') { G.state = 'title'; return; }
    if (G.state === 'shop') { nextDay(); return; }
    if (G.state === 'catch') { dismissCatch(); return; }
    G.holding = true;
    G.holdSource = 'key';
    press();
  }
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
  if (e.code === 'Space' || e.code === 'Enter') {
    if (G.holdSource === 'key') { G.holding = false; G.holdSource = null; release(); }
  }
});

function dismissCatch() {
  G.hooked = null;
  G.lastCatch = null;
  G.state = G.timeLeft <= 0 ? G.state : 'aim';
  if (G.timeLeft <= 0) endDay();
}
function nextDay() {
  G.day += 1;
  startDay();
}
function buyUpgrade(u) {
  sound.ensure();
  if (G.upgrades[u.id]) { say('Already owned.'); return; }
  if (G.coins < u.cost) { say(`Need ${u.cost} coins for ${u.name}.`); sound.deny(); return; }
  G.coins -= u.cost;
  G.upgrades[u.id] = true;
  say(`${u.name} equipped!`);
  sound.buy();
}

// ---------------------------------------------------------------- update
function update(dt) {
  G.t += dt;
  if (G.messageT > 0) G.messageT -= dt;
  G.shake = Math.max(0, G.shake - dt * 26);

  for (const c of G.clouds) { c.x += c.v * dt; if (c.x > W + 220) c.x = -220; }
  for (const b of G.bubbles) {
    b.y -= b.v * dt;
    b.x += Math.sin(G.t * 2 + b.y * 0.05) * 6 * dt;
    if (b.y < WATER_Y + 16) { b.y = rand(600, 690); b.x = rand(340, 1250); }
  }
  for (const f of G.fish) {
    f.wag += dt * (4 + f.speed * 0.09);
    f.x += f.dir * f.speed * dt;
    f.y += Math.sin(G.t * 1.4 + f.bobPhase) * 7 * dt;
    if (f.x > 1300) { f.x = 1300; f.dir = -1; }
    if (f.x < 330) { f.x = 330; f.dir = 1; }
  }
  G.particles = G.particles.filter((p) => {
    p.life -= dt;
    p.vy += p.grav * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.rot !== undefined) p.rot += p.vr * dt;
    return p.life > 0;
  });
  G.ripples = G.ripples.filter((r) => {
    r.r += 46 * r.scale * dt;
    r.a -= dt * 0.55;
    return r.a > 0;
  });

  if (G.paused || G.showLog) return;

  const inPlay = ['aim', 'charge', 'cast', 'wait', 'bite', 'reel'].includes(G.state);
  if (inPlay) {
    G.timeLeft -= dt;
    if (G.timeLeft <= 0) {
      G.timeLeft = 0;
      if (G.state !== 'reel') { endDay(); return; }
      // A fish on the line at moonset gets one last chance.
      if (G.reelDist > 240) { endDay(); return; }
    }
  }

  if ((keys.ArrowUp || keys.KeyW) && (G.state === 'aim' || G.state === 'charge')) G.angle = clamp(G.angle - dt * 0.9, -1.25, -0.18);
  if ((keys.ArrowDown || keys.KeyS) && (G.state === 'aim' || G.state === 'charge')) G.angle = clamp(G.angle + dt * 0.9, -1.25, -0.18);

  switch (G.state) {
    case 'charge': {
      G.power += G.powerDir * dt * 95;
      if (G.power >= 100) { G.power = 100; G.powerDir = -1; }
      if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
      break;
    }
    case 'cast': {
      const b = G.bobber;
      b.vy += 760 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x > 1246) { b.x = 1246; b.vx *= -0.3; }
      if (b.y >= WATER_Y + 4 && b.vy > 0) {
        if (b.x < PIER_X + 46) {
          say('Too short — that landed by the pier. Charge longer!');
          splash(b.x, WATER_Y, 10, '#cfe9ff');
          sound.splash(false);
          G.bobber = null;
          G.state = 'aim';
        } else {
          landBobber();
        }
      }
      break;
    }
    case 'wait': {
      const h = G.hooked;
      const b = G.bobber;
      G.waitTimer += dt;
      // The visitor circles in, noses the bait, then commits.
      const tx = b.x + Math.sin(G.t * 0.9) * 46;
      const ty = WATER_Y + 42 + h.species.depth * 90;
      h.x = lerp(h.x, tx, dt * 0.85);
      h.y = lerp(h.y, ty, dt * 0.85);
      h.dir = tx >= h.x ? 1 : -1;
      h.wag += dt * 6;
      if (rng() < dt * 0.5) ripple(b.x + rand(-14, 14), 0.55);
      if (G.waitTimer >= G.nibbleAt) {
        h.nibbles += 1;
        b.dip = 0.55;
        ripple(b.x, 0.8);
        sound.nibble();
        if (h.nibbles >= 3 || (h.nibbles >= 2 && rng() < 0.55)) {
          startBite();
        } else {
          G.nibbleAt = G.waitTimer + rand(0.9, 1.9) / BAITS[G.baitIndex].biteSpeed;
          say('Nibble… wait for the big dip!');
        }
      }
      break;
    }
    case 'bite': {
      G.biteWindow -= dt;
      if (G.hooked) G.hooked.wag += dt * 11;
      if (G.biteWindow <= 0) loseFish('late');
      break;
    }
    case 'reel': {
      const h = G.hooked;
      h.wag += dt * (7 + G.surge * 9);
      G.surgeTimer -= dt;
      if (G.surgeTimer <= 0) {
        const fighting = G.surge < 0.5;
        G.surgeTimer = fighting ? rand(0.8, 1.5) : rand(1.2, 2.3) - h.species.fight * 0.5;
        G.surgeTarget = fighting ? 0.55 + h.species.fight * 0.45 : 0.08;
        if (fighting) say('It surges — ease off!', 1.1);
      }
      G.surge = lerp(G.surge, G.surgeTarget ?? 0.1, dt * 3.2);

      const lineFactor = G.upgrades.line ? 0.7 : 1;
      if (G.holding) {
        G.tension += dt * (0.34 + G.surge * 0.85) * (0.55 + h.species.fight) * lineFactor;
        const gain = (118 + (G.upgrades.reel ? 42 : 0)) * (1 - G.surge * 0.55);
        G.reelDist -= gain * dt;
        G.reelClickT -= dt;
        if (G.reelClickT <= 0) { sound.reelClick(); G.reelClickT = 0.09; }
        G.slackTimer = 0;
      } else {
        G.tension -= dt * 0.85;
        G.reelDist += dt * (16 + G.surge * 66 * h.species.fight);
        if (G.tension < 0.08) {
          G.slackTimer += dt;
          if (G.slackTimer > 2.4) { loseFish('escape'); break; }
        } else G.slackTimer = 0;
      }
      G.tension = clamp(G.tension, 0, 1.12);
      if (G.tension > 0.78) {
        G.shake = (G.tension - 0.78) * 14;
        G.strainT -= dt;
        if (G.strainT <= 0) { sound.strain(G.tension); G.strainT = 0.16; }
      }
      if (G.tension >= 1) { G.shake = 7; loseFish('snap'); break; }

      // Fish position follows the remaining line, thrashing near the surface.
      const fx = PIER_X + 40 + G.reelDist;
      h.x = lerp(h.x, fx, dt * 5);
      h.y = lerp(h.y, WATER_Y + 44 + Math.sin(G.t * 7) * 13, dt * 4);
      h.dir = -1;
      if (G.bobber) { G.bobber.x = h.x - 30; G.bobber.y = WATER_Y + 4; }
      if (rng() < dt * (2 + G.surge * 7)) splash(h.x, WATER_Y, 3, '#eaf6ff');
      if (G.reelDist <= 26) landCatch();
      break;
    }
    case 'catch': {
      G.catchT += dt;
      if (G.catchT > 0.4 && rng() < dt * 3) {
        sparkle(ANGLER.x + 120, ANGLER.y - 170, 3, RARITIES[G.lastCatch.species.rarity].color);
      }
      break;
    }
    default:
      break;
  }

  if (G.bobber && G.bobber.landed) {
    G.bobber.dip = Math.max(0, G.bobber.dip - dt * 2.4);
  }
}

// ---------------------------------------------------------------- drawing
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(x, y, w, h, alpha = 0.82) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 6;
  rr(x, y, w, h, 18);
  ctx.fillStyle = `rgba(9,22,42,${alpha})`;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(160,205,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}
function text(str, x, y, size, color = '#eef5ff', align = 'left', weight = 700) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, -apple-system, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function shadowText(str, x, y, size, color, align = 'center') {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  text(str, x, y, size, color, align, 800);
  ctx.restore();
}

function drawScene() {
  const spot = SPOTS[G.spot];
  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  sky.addColorStop(0, spot.sky[0]);
  sky.addColorStop(0.62, spot.sky[1]);
  sky.addColorStop(1, spot.sky[2]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, WATER_Y + 2);

  for (const s of G.stars) {
    const a = 0.35 + 0.65 * Math.abs(Math.sin(G.t * 0.9 + s.tw));
    ctx.fillStyle = `rgba(255,255,255,${(a * 0.85).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
  }

  // Moon with halo and craters
  const mx = 1058, my = 104;
  const halo = ctx.createRadialGradient(mx, my, 30, mx, my, 190);
  halo.addColorStop(0, 'rgba(255,244,214,0.5)');
  halo.addColorStop(1, 'rgba(255,244,214,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(mx, my, 190, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = spot.moon;
  ctx.beginPath(); ctx.arc(mx, my, 52, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(190,175,140,0.35)';
  for (const [cx, cy, cr] of [[-16, -10, 10], [14, 12, 8], [22, -20, 6], [-24, 18, 6]]) {
    ctx.beginPath(); ctx.arc(mx + cx, my + cy, cr, 0, Math.PI * 2); ctx.fill();
  }

  // Clouds drifting across the moonlight
  ctx.fillStyle = 'rgba(24,34,66,0.55)';
  for (const c of G.clouds) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 92 * c.s, 17 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x + 52 * c.s, c.y + 6 * c.s, 64 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x - 58 * c.s, c.y + 7 * c.s, 56 * c.s, 12 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Far islands, two parallax ridges
  ridge(296, 'rgba(38,52,92,0.75)', 0.9, 40);
  ridge(314, 'rgba(24,38,70,0.92)', 1.7, 26);
  // Lighthouse on the right headland
  drawLighthouse(1216, 250);

  // Water body
  const water = ctx.createLinearGradient(0, WATER_Y, 0, H);
  water.addColorStop(0, spot.water[0]);
  water.addColorStop(0.45, spot.water[1]);
  water.addColorStop(1, spot.water[2]);
  ctx.fillStyle = water;
  ctx.fillRect(0, WATER_Y, W, H - WATER_Y);

  // Moon glitter path
  for (let i = 0; i < 44; i++) {
    const yy = WATER_Y + 8 + i * 8.4;
    const spread = 26 + i * 3.4;
    const xx = mx + Math.sin(i * 12.9898) * spread + Math.sin(G.t * 1.7 + i * 1.3) * 7;
    const len = 16 + (i % 5) * 9;
    ctx.fillStyle = `rgba(255,238,196,${Math.max(0.03, 0.34 - i * 0.007)})`;
    rr(xx - len / 2, yy, len, 3, 1.5);
    ctx.fill();
  }
  // God-ray shafts under the surface
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = '#bfe4ff';
  for (let i = 0; i < 5; i++) {
    const x0 = 480 + i * 165 + Math.sin(G.t * 0.24 + i) * 16;
    ctx.beginPath();
    ctx.moveTo(x0, WATER_Y);
    ctx.lineTo(x0 + 52, WATER_Y);
    ctx.lineTo(x0 + 150, 680);
    ctx.lineTo(x0 + 30, 680);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  drawSeabed();
  drawBubbles();

  // Ambient fish, dimmer with depth
  for (const f of G.fish) {
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(f.dir, 1);
    ctx.globalAlpha = 0.92;
    drawFish(ctx, f.species, f.len, f.wag, f.species.rarity >= 3 ? 0.5 : 0);
    ctx.restore();
  }

  // The visitor / hooked fish, full brightness
  if (G.hooked && ['wait', 'bite', 'reel'].includes(G.state)) {
    const h = G.hooked;
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.scale(h.dir, 1);
    if (G.state === 'reel') ctx.rotate(Math.sin(G.t * 9) * 0.13 * (0.4 + G.surge));
    drawFish(ctx, h.species, h.len, h.wag, h.species.rarity >= 2 ? 0.85 : 0.25);
    ctx.restore();
  }

  // Surface waves
  ctx.strokeStyle = 'rgba(205,235,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 14) {
    const y = WATER_Y + Math.sin(x * 0.021 + G.t * 2.1) * 2.6 + Math.sin(x * 0.007 - G.t * 1.2) * 2;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(160,210,250,0.22)';
  for (let row = 0; row < 3; row++) {
    ctx.beginPath();
    for (let x = 300; x <= W; x += 26) {
      const y = WATER_Y + 22 + row * 30 + Math.sin(x * 0.016 + G.t * 1.5 + row * 2) * 3;
      if (x === 300) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  for (const r of G.ripples) {
    ctx.strokeStyle = `rgba(220,242,255,${Math.max(0, r.a).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(r.x, WATER_Y + 5, r.r, r.r * 0.24, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawPier();
  drawAnglerAndRod();
  drawLineAndBobber();
  drawParticles();
}

function ridge(baseY, color, freq, amp) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, WATER_Y + 2);
  for (let x = 0; x <= W; x += 24) {
    const y = baseY - Math.abs(Math.sin(x * 0.004 * freq + freq * 3)) * amp - Math.sin(x * 0.011 * freq) * 8;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, WATER_Y + 2);
  ctx.closePath();
  ctx.fill();
}

function drawLighthouse(x, y) {
  ctx.save();
  // Rotating beam
  const beamA = Math.sin(G.t * 0.35) * 0.5 - 0.12;
  const grad = ctx.createLinearGradient(x, y, x - 340, y + Math.tan(beamA) * -340);
  grad.addColorStop(0, 'rgba(255,240,190,0.34)');
  grad.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - 350, y - 60 + Math.sin(G.t * 0.35) * 66);
  ctx.lineTo(x - 350, y + 34 + Math.sin(G.t * 0.35) * 66);
  ctx.closePath();
  ctx.fill();
  // Tower
  ctx.fillStyle = '#e8e2d4';
  ctx.beginPath();
  ctx.moveTo(x - 13, y + 74); ctx.lineTo(x - 9, y); ctx.lineTo(x + 9, y); ctx.lineTo(x + 13, y + 74);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c6534a';
  ctx.fillRect(x - 11.4, y + 18, 22.8, 13);
  ctx.fillRect(x - 12.6, y + 46, 25.2, 13);
  ctx.fillStyle = '#2c3550';
  ctx.fillRect(x - 11, y - 14, 22, 15);
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(x, y - 6, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2c3550';
  ctx.beginPath();
  ctx.moveTo(x - 14, y - 14); ctx.lineTo(x, y - 30); ctx.lineTo(x + 14, y - 14);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawSeabed() {
  // Sand floor
  const sand = ctx.createLinearGradient(0, 648, 0, H);
  sand.addColorStop(0, 'rgba(96,110,120,0.55)');
  sand.addColorStop(1, 'rgba(52,64,78,0.9)');
  ctx.fillStyle = sand;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 32) {
    ctx.lineTo(x, 664 + Math.sin(x * 0.012) * 9 + Math.sin(x * 0.004 + 2) * 7);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();

  // Seaweed swaying
  for (let i = 0; i < 16; i++) {
    const x = 356 + i * 58 + Math.sin(i * 7.7) * 18;
    const hgt = 56 + (i % 5) * 17;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(64,160,120,0.75)' : 'rgba(42,122,102,0.8)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, 688);
    ctx.quadraticCurveTo(x + Math.sin(G.t * 1.1 + i) * 13, 688 - hgt * 0.55, x + Math.sin(G.t * 1.1 + i + 0.8) * 20, 688 - hgt);
    ctx.stroke();
  }
  // Coral fans and rocks
  const corals = [[430, '#e2708a'], [690, '#f2996b'], [940, '#c792ff'], [1150, '#e2708a'], [560, '#f2c14e']];
  for (const [x, color] of corals) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (let b = -2; b <= 2; b++) {
      ctx.beginPath();
      ctx.moveTo(x, 694);
      ctx.quadraticCurveTo(x + b * 13, 664, x + b * 20 + Math.sin(G.t + b) * 2, 640 + Math.abs(b) * 9);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x + b * 20, 640 + Math.abs(b) * 9, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = 'rgba(70,84,102,0.9)';
  for (const [x, w, h] of [[380, 74, 26], [790, 96, 32], [1075, 66, 22]]) {
    ctx.beginPath();
    ctx.ellipse(x, 700, w / 2, h / 2, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }
  // Starfish
  for (const [x, y, c] of [[505, 690, '#f2a65a'], [1010, 696, '#e2708a']]) {
    ctx.fillStyle = c;
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? 13 : 5.5;
      const px = Math.cos(a) * r, py = Math.sin(a) * r * 0.72;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawBubbles() {
  ctx.strokeStyle = 'rgba(200,235,255,0.5)';
  ctx.lineWidth = 1.2;
  for (const b of G.bubbles) {
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.3, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPier() {
  // Posts
  ctx.fillStyle = '#4a3423';
  for (const x of [26, 118, 208, 272]) {
    ctx.fillRect(x, DECK_Y, 15, 250);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x, DECK_Y, 4, 250);
    ctx.fillStyle = '#4a3423';
  }
  // Cross braces under water
  ctx.strokeStyle = 'rgba(58,40,26,0.85)';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(34, 430); ctx.lineTo(200, 540);
  ctx.moveTo(200, 430); ctx.lineTo(34, 540);
  ctx.moveTo(216, 430); ctx.lineTo(280, 520);
  ctx.stroke();
  // Deck planks
  for (let i = 0; i < 9; i++) {
    const x = i * 35;
    ctx.fillStyle = i % 2 ? '#7a5636' : '#86603c';
    rr(x + 1, DECK_Y - 13, 33, 15, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,225,180,0.16)';
    ctx.fillRect(x + 3, DECK_Y - 13, 29, 3);
  }
  ctx.fillStyle = '#5d4028';
  ctx.fillRect(0, DECK_Y + 2, PIER_X + 8, 9);
  // Rope rail with lanterns
  ctx.strokeStyle = 'rgba(216,190,150,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(6, DECK_Y - 66);
  ctx.quadraticCurveTo(80, DECK_Y - 44, 152, DECK_Y - 66);
  ctx.quadraticCurveTo(224, DECK_Y - 44, 296, DECK_Y - 66);
  ctx.stroke();
  for (const x of [6, 152, 296]) {
    ctx.fillStyle = '#5d4028';
    ctx.fillRect(x - 4, DECK_Y - 78, 8, 66);
  }
  lantern(79, DECK_Y - 40);
  lantern(224, DECK_Y - 40);
  // Bucket and crate props
  ctx.fillStyle = '#3f6d8e';
  ctx.beginPath();
  ctx.moveTo(96, DECK_Y - 13); ctx.lineTo(102, DECK_Y - 42); ctx.lineTo(132, DECK_Y - 42); ctx.lineTo(138, DECK_Y - 13);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#69a7c9';
  ctx.fillRect(100, DECK_Y - 46, 34, 6);
  ctx.fillStyle = '#8a6a42';
  rr(238, DECK_Y - 48, 40, 36, 3); ctx.fill();
  ctx.strokeStyle = '#65492a';
  ctx.lineWidth = 3;
  ctx.strokeRect(242, DECK_Y - 44, 32, 28);
  ctx.beginPath();
  ctx.moveTo(242, DECK_Y - 44); ctx.lineTo(274, DECK_Y - 16);
  ctx.moveTo(274, DECK_Y - 44); ctx.lineTo(242, DECK_Y - 16);
  ctx.stroke();
}

function lantern(x, y) {
  const flicker = 0.85 + Math.sin(G.t * 9 + x) * 0.1 + Math.sin(G.t * 23 + x * 2) * 0.05;
  const g = ctx.createRadialGradient(x, y, 2, x, y, 56 * flicker);
  g.addColorStop(0, 'rgba(255,196,96,0.55)');
  g.addColorStop(1, 'rgba(255,196,96,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, 56 * flicker, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#33415c';
  rr(x - 9, y - 15, 18, 26, 4); ctx.fill();
  ctx.fillStyle = '#ffd98a';
  rr(x - 6, y - 11, 12, 18, 3); ctx.fill();
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath(); ctx.ellipse(x, y - 1, 3.4, 6, 0, 0, Math.PI * 2); ctx.fill();
}

function drawAnglerAndRod() {
  const { hand, tip, bend, angle } = rodTip();
  const x = ANGLER.x, y = ANGLER.y;
  const lean = G.state === 'reel' ? -G.tension * 7 : G.state === 'charge' ? G.power * 0.05 : Math.sin(G.t * 1.3) * 1.6;
  ctx.save();
  ctx.translate(lean * 0.4, 0);
  // Legs and boots
  ctx.strokeStyle = '#2e3d5c';
  ctx.lineWidth = 13;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 2, y - 52); ctx.lineTo(x - 13, y - 14);
  ctx.moveTo(x + 6, y - 52); ctx.lineTo(x + 17, y - 14);
  ctx.stroke();
  ctx.fillStyle = '#22304a';
  rr(x - 24, y - 16, 24, 9, 4); ctx.fill();
  rr(x + 8, y - 16, 24, 9, 4); ctx.fill();
  // Coat
  const coat = ctx.createLinearGradient(x, y - 112, x, y - 40);
  coat.addColorStop(0, '#e8a13c');
  coat.addColorStop(1, '#c97a26');
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(x - 21, y - 44);
  ctx.quadraticCurveTo(x - 25, y - 96, x - 9, y - 110);
  ctx.lineTo(x + 15, y - 110);
  ctx.quadraticCurveTo(x + 27, y - 92, x + 23, y - 44);
  ctx.quadraticCurveTo(x, y - 36, x - 21, y - 44);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(x - 3, y - 108, 5, 62);
  // Scarf fluttering in the sea breeze
  ctx.strokeStyle = '#d6536b';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(x - 4, y - 104);
  ctx.quadraticCurveTo(x - 30, y - 98 + Math.sin(G.t * 3.2) * 4, x - 46, y - 84 + Math.sin(G.t * 3.2 + 1) * 6);
  ctx.stroke();
  // Head, beanie, smile
  ctx.fillStyle = '#f2c39b';
  ctx.beginPath(); ctx.arc(x + 3, y - 126, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#37507a';
  ctx.beginPath(); ctx.arc(x + 3, y - 131, 17.5, Math.PI * 1.02, Math.PI * 2.02); ctx.fill();
  ctx.fillRect(x - 15, y - 136, 36, 8);
  ctx.fillStyle = '#ffd257';
  ctx.beginPath(); ctx.arc(x + 3, y - 150, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#26313f';
  ctx.beginPath(); ctx.arc(x + 11, y - 125, 2.3, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#26313f';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x + 10, y - 118, 5, 0.15, 1.5); ctx.stroke();
  ctx.fillStyle = 'rgba(240,140,130,0.55)';
  ctx.beginPath(); ctx.arc(x + 15, y - 119, 4, 0, Math.PI * 2); ctx.fill();
  // Arms to the rod grip
  ctx.strokeStyle = '#d98e30';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(x + 14, y - 98);
  ctx.quadraticCurveTo(x + 30, y - 88, hand.x, hand.y);
  ctx.stroke();
  ctx.strokeStyle = '#c97a26';
  ctx.beginPath();
  ctx.moveTo(x + 10, y - 92);
  ctx.quadraticCurveTo(x + 22, y - 76, hand.x - 12, hand.y + 9);
  ctx.stroke();
  ctx.fillStyle = '#f2c39b';
  ctx.beginPath(); ctx.arc(hand.x, hand.y, 6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Rod: a tapered curve from grip to tip, bending under load.
  const midX = (hand.x + tip.x) / 2 + Math.cos(angle + Math.PI / 2) * bend * 30;
  const midY = (hand.y + tip.y) / 2 + Math.sin(angle + Math.PI / 2) * bend * 30 - 6;
  ctx.strokeStyle = '#6b4a2f';
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const t0 = i / 5, t1 = (i + 1) / 5;
    const p0 = quadPoint(hand, { x: midX, y: midY }, tip, t0);
    const p1 = quadPoint(hand, { x: midX, y: midY }, tip, t1);
    ctx.lineWidth = 5.5 - i * 0.9;
    ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
  }
  // Reel spool
  ctx.fillStyle = '#8fa8bd';
  ctx.beginPath(); ctx.arc(hand.x - 4, hand.y + 12, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4d6379';
  ctx.beginPath(); ctx.arc(hand.x - 4, hand.y + 12, 3.4, 0, Math.PI * 2); ctx.fill();
  if (G.state === 'reel' && G.holding) {
    const a = G.t * 14;
    ctx.strokeStyle = '#d7e5f0';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(hand.x - 4, hand.y + 12);
    ctx.lineTo(hand.x - 4 + Math.cos(a) * 11, hand.y + 12 + Math.sin(a) * 11);
    ctx.stroke();
  }
}

function quadPoint(a, c, b, t) {
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
  };
}

function drawLineAndBobber() {
  const { tip } = rodTip();
  const b = G.bobber;
  if (G.state === 'title') {
    drawBobber(tip.x + Math.sin(G.t * 2) * 3, tip.y + 24);
    ctx.strokeStyle = 'rgba(240,248,255,0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(tip.x + Math.sin(G.t * 2) * 3, tip.y + 18);
    ctx.stroke();
    return;
  }
  if (G.state === 'aim' || G.state === 'charge') {
    // Trajectory preview dots
    const power = G.state === 'charge' ? G.power : 52;
    const speed = 340 + power * 6.4;
    let px = tip.x, py = tip.y;
    let vx = Math.cos(G.angle) * speed, vy = Math.sin(G.angle) * speed;
    for (let i = 0; i < 26; i++) {
      const dt = 0.055;
      vy += 760 * dt;
      px += vx * dt;
      py += vy * dt;
      if (py > WATER_Y) break;
      if (i % 2 === 0) {
        ctx.globalAlpha = 0.95 - i * 0.028;
        ctx.fillStyle = '#ffd98a';
        ctx.strokeStyle = 'rgba(90,55,5,0.8)';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(px, py, 4.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    // Dangling bobber at the tip
    drawBobber(tip.x + Math.sin(G.t * 2) * 3, tip.y + 22);
    ctx.strokeStyle = 'rgba(240,248,255,0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(tip.x + Math.sin(G.t * 2) * 3, tip.y + 16);
    ctx.stroke();
    return;
  }
  if (!b) return;
  const by = b.landed ? WATER_Y + 3 + Math.sin(G.t * 2.4) * 2 + b.dip * 13 : b.y;
  // Line with a gentle sag, taut when reeling
  const sag = G.state === 'reel' ? 4 + (1 - G.tension) * 26 : 34;
  ctx.strokeStyle = G.state === 'reel' && G.tension > 0.78 ? 'rgba(255,120,110,0.95)' : 'rgba(240,248,255,0.85)';
  ctx.lineWidth = G.state === 'reel' ? 1.8 : 1.4;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo((tip.x + b.x) / 2, Math.max(tip.y, by) + sag, b.x, by - 6);
  ctx.stroke();
  if (b.landed) {
    // Leader down to the bait, and the bait itself
    const baitY = WATER_Y + 40 + Math.sin(G.t * 2) * 3;
    ctx.strokeStyle = 'rgba(220,240,255,0.4)';
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(b.x, by + 4); ctx.lineTo(b.x + Math.sin(G.t * 1.6) * 5, baitY); ctx.stroke();
    ctx.fillStyle = BAITS[G.baitIndex].id === 'lure' ? '#ffd257' : BAITS[G.baitIndex].id === 'shrimp' ? '#8ff5e2' : '#c98a6b';
    ctx.beginPath();
    ctx.ellipse(b.x + Math.sin(G.t * 1.6) * 5, baitY + 4, 5, 8, 0.4, 0, Math.PI * 2);
    ctx.fill();
    if (BAITS[G.baitIndex].id !== 'worm') {
      const gg = ctx.createRadialGradient(b.x, baitY + 4, 0, b.x, baitY + 4, 26);
      gg.addColorStop(0, BAITS[G.baitIndex].id === 'lure' ? 'rgba(255,210,87,0.5)' : 'rgba(110,245,220,0.45)');
      gg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(b.x, baitY + 4, 26, 0, Math.PI * 2); ctx.fill();
    }
  }
  drawBobber(b.x, by);
  if (G.state === 'bite') {
    // The unmissable "!"
    const pop = 1 + Math.sin(G.t * 18) * 0.14;
    ctx.save();
    ctx.translate(b.x, WATER_Y - 52);
    ctx.scale(pop, pop);
    ctx.fillStyle = '#ffd257';
    ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#a86e12';
    ctx.lineWidth = 3;
    ctx.stroke();
    text('!', 0, 1, 30, '#5c3d05', 'center', 900);
    ctx.restore();
  }
}

function drawBobber(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(G.t * 2.4) * 0.16);
  ctx.fillStyle = '#e8f1f8';
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e0483e';
  ctx.beginPath(); ctx.arc(0, 0, 9, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd257';
  ctx.fillRect(-1.6, -17, 3.2, 9);
  ctx.beginPath(); ctx.arc(0, -18, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawParticles() {
  for (const p of G.particles) {
    const a = clamp(p.life / p.max, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    if (p.kind === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot || 0);
      ctx.fillRect(-p.r, -p.r * 0.45, p.r * 2, p.r * 0.9);
      ctx.restore();
    } else if (p.kind === 'spark') {
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - p.r * 2);
      ctx.lineTo(p.x + p.r * 0.7, p.y);
      ctx.lineTo(p.x, p.y + p.r * 2);
      ctx.lineTo(p.x - p.r * 0.7, p.y);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// -------------------------------------------------------------------- HUD
function coinIcon(x, y, r = 10) {
  ctx.fillStyle = '#ffd257';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c78f16';
  ctx.lineWidth = 2;
  ctx.stroke();
  text('¢', x, y + 0.5, r * 1.25, '#8a5f08', 'center', 900);
}

function drawHUD() {
  if (G.state === 'title') return;
  panel(16, 14, 1248, 58, 0.66);
  text(`DAY ${G.day}`, 38, 43, 24, '#ffd98a', 'left', 900);
  text(SPOTS[G.spot].name, 128, 43, 19, '#cfe4ff', 'left', 700);

  // Moon timer
  const frac = clamp(G.timeLeft / G.dayLength, 0, 1);
  text('Moonset', 330, 32, 13, '#9db8d8', 'left', 700);
  rr(330, 44, 210, 12, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill();
  const tg = ctx.createLinearGradient(330, 0, 540, 0);
  tg.addColorStop(0, '#ffd98a');
  tg.addColorStop(1, '#ff9e6b');
  rr(330, 44, Math.max(12, 210 * frac), 12, 6);
  ctx.fillStyle = frac < 0.18 ? '#ff7a6b' : tg;
  ctx.fill();
  text(`${Math.ceil(G.timeLeft)}s`, 552, 43, 18, frac < 0.18 ? '#ffb0a5' : '#eef5ff', 'left', 800);

  // Quota progress
  text('Quota', 628, 32, 13, '#9db8d8', 'left', 700);
  rr(628, 44, 190, 12, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill();
  const qf = clamp(G.dayCoins / G.quota, 0, 1);
  rr(628, 44, Math.max(qf > 0 ? 12 : 0, 190 * qf), 12, 6);
  ctx.fillStyle = qf >= 1 ? '#7fe0a8' : '#5fc4ff';
  ctx.fill();
  text(`${G.dayCoins} / ${G.quota}`, 830, 43, 18, qf >= 1 ? '#a9f2c4' : '#eef5ff', 'left', 800);

  coinIcon(986, 43, 11);
  text(`${G.coins}`, 1006, 43, 21, '#ffe9a8', 'left', 900);
  text(`Caught ${G.caughtToday}`, 1086, 43, 17, '#cfe4ff', 'left', 700);

  // Bait selector chips
  if (G.state === 'aim' || G.state === 'charge') {
    BAITS.forEach((bait, i) => {
      const x = 880 + i * 128, y = 84;
      const active = i === G.baitIndex;
      rr(x, y, 120, 40, 12);
      ctx.fillStyle = active ? 'rgba(255,210,87,0.92)' : 'rgba(9,22,42,0.66)';
      ctx.fill();
      ctx.strokeStyle = active ? '#fff0bc' : 'rgba(160,205,255,0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      text(`${i + 1}  ${bait.name}`, x + 60, y + 14, 14.5, active ? '#4a3205' : '#e8f2ff', 'center', 800);
      text(bait.cost ? `${bait.cost} coins / cast` : 'free', x + 60, y + 30, 12, active ? '#7a5510' : '#9db8d8', 'center', 700);
      G.buttons.push({ x, y, w: 120, h: 40, action: () => { G.baitIndex = i; sound.ui(); } });
    });
  }

  // Context prompt, bottom center
  const prompts = {
    aim: 'Move mouse / ↑↓ to aim — HOLD Space or press to charge your cast',
    charge: 'Release to cast! Farther casts find rarer fish',
    cast: '…',
    wait: 'Wait for the bobber to plunge — striking at nibbles scares fish',
    bite: 'NOW! Press Space / tap to hook it!',
    reel: G.surge > 0.55 ? 'It is surging — RELEASE to save the line!' : 'HOLD to reel it in',
    catch: 'Press Space to keep fishing',
  };
  if (prompts[G.state]) {
    const label = prompts[G.state];
    ctx.font = '700 19px "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(label).width + 44;
    panel((W - w) / 2, 664, w, 42, 0.72);
    text(label, W / 2, 685, 19, G.state === 'bite' ? '#ffd257' : '#eef5ff', 'center', 700);
  }
  if (G.messageT > 0 && G.message) {
    ctx.globalAlpha = clamp(G.messageT, 0, 1);
    shadowText(G.message, W / 2, 148, 22, '#fff3cf');
    ctx.globalAlpha = 1;
  }

  if (G.state === 'charge') drawPowerMeter();
  if (G.state === 'reel') drawTensionMeter();
}

function drawPowerMeter() {
  const x = 1086, y = 196, w = 34, h = 330;
  panel(x - 16, y - 44, w + 32, h + 76, 0.72);
  text('POWER', x + w / 2, y - 24, 14, '#ffd98a', 'center', 900);
  rr(x, y, w, h, 10);
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.fill();
  const fillH = h * (G.power / 100);
  const g = ctx.createLinearGradient(0, y + h, 0, y);
  g.addColorStop(0, '#7fe0a8');
  g.addColorStop(0.55, '#ffd257');
  g.addColorStop(1, '#ff7a6b');
  rr(x, y + h - fillH, w, Math.max(10, fillH), 10);
  ctx.fillStyle = g;
  ctx.fill();
  // Sweet-spot band
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.strokeRect(x - 4, y + h * 0.16, w + 8, h * 0.2);
  ctx.setLineDash([]);
  text(`${Math.round(G.power)}%`, x + w / 2, y + h + 18, 16, '#eef5ff', 'center', 800);
}

function drawTensionMeter() {
  const x = 356, y = 584, w = 568, h = 26;
  panel(x - 18, y - 46, w + 36, 104, 0.74);
  text('LINE TENSION', x, y - 24, 14, '#ffd98a', 'left', 900);
  const hName = G.hooked ? `${G.hooked.species.name} · ${G.hooked.kg.toFixed(1)} kg` : '';
  text(hName, x + w, y - 24, 15, RARITIES[G.hooked.species.rarity].color, 'right', 800);
  rr(x, y, w, h, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.fill();
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, '#7fe0a8');
  g.addColorStop(0.55, '#ffd257');
  g.addColorStop(0.8, '#ff9e5e');
  g.addColorStop(1, '#ff5147');
  rr(x, y, Math.max(14, w * clamp(G.tension, 0, 1)), h, 12);
  ctx.fillStyle = g;
  ctx.fill();
  // Danger zone hatch
  ctx.save();
  rr(x + w * 0.8, y, w * 0.2, h, 12);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.8 + i * 16 - 10, y + h + 4);
    ctx.lineTo(x + w * 0.8 + i * 16 + 6, y - 4);
    ctx.stroke();
  }
  ctx.restore();
  if (G.surge > 0.55) text('SURGE!', x + w / 2, y + h / 2, 17, '#ffffff', 'center', 900);
  // Distance readout
  const metres = Math.max(0, G.reelDist / 34).toFixed(1);
  text(`Distance to pier: ${metres} m`, x + w / 2, y + h + 19, 15, '#cfe4ff', 'center', 700);
  if (G.slackTimer > 0.5) text('Too slack — it is slipping away!', x + w / 2, y - 24, 15, '#ffb0a5', 'center', 800);
}

// ---------------------------------------------------------------- screens
function bigButton(x, y, w, h, label, action, primary = true) {
  rr(x, y, w, h, 16);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  if (primary) { g.addColorStop(0, '#ffd98a'); g.addColorStop(1, '#f0a83e'); }
  else { g.addColorStop(0, 'rgba(70,105,150,0.95)'); g.addColorStop(1, 'rgba(44,72,110,0.95)'); }
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = primary ? '#fff0bc' : 'rgba(180,215,255,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, 23, primary ? '#4a3205' : '#eef5ff', 'center', 900);
  G.buttons.push({ x, y, w, h, action });
}

function drawTitle(cover = false) {
  // A hero fish leaping through the moonlight for the cover shot.
  const leap = cover ? 0.52 : (Math.sin(G.t * 0.55) * 0.5 + 0.5);
  const fx = lerp(560, 980, leap);
  const fy = WATER_Y - Math.sin(leap * Math.PI) * 168;
  ctx.save();
  ctx.translate(fx, fy);
  ctx.rotate(lerp(-0.62, 0.72, leap));
  drawFish(ctx, SPECIES[9], 210, G.t * 9, 0.9);
  ctx.restore();
  splashRing(560, leap < 0.1 ? 1 : 0.35);
  splashRing(980, leap > 0.9 ? 1 : 0.35);

  shadowText('MOONLIT TIDE', W / 2, 128, 84, '#fff6dd');
  shadowText('F I S H I N G', W / 2, 196, 46, '#ffd98a');
  shadowText('Cast far. Read the nibbles. Land the legend before moonset.', W / 2, 244, 21, '#dcecfb');

  if (!cover) {
    panel(390, 446, 500, 196, 0.78);
    const lines = [
      ['Aim', 'Mouse or ↑ / ↓'],
      ['Cast', 'Hold Space / press, release to throw'],
      ['Hook', 'Press the instant the bobber plunges'],
      ['Reel', 'Hold to reel — release during surges'],
      ['Bait', 'Keys 1–3 · Log L · Pause P · Mute M'],
    ];
    lines.forEach(([k, v], i) => {
      text(k, 436, 482 + i * 32, 18, '#ffd98a', 'left', 900);
      text(v, 512, 482 + i * 32, 17.5, '#e8f2ff', 'left', 600);
    });
    bigButton(490, 368, 300, 60, '▶  START FISHING', () => { sound.ensure(); sound.ui(); newGame(); });
    shadowText('Meet each day’s coin quota across three moonlit spots.', W / 2, 676, 17, '#dcecfb');
  } else {
    bigButton(490, 560, 300, 60, '▶  START FISHING', () => { sound.ensure(); newGame(); });
    const rarest = ['Lantern Koi', 'Sapphire Tuna', 'Golden Carp', 'Moon Leviathan'];
    rarest.forEach((name, i) => {
      const x = 286 + i * 182;
      panel(x, 636, 168, 54, 0.7);
      text('★'.repeat(i + 2), x + 84, 652, 14, RARITIES[i + 1].color, 'center', 800);
      text(name, x + 84, 674, 15.5, '#eef5ff', 'center', 700);
    });
  }
}

function splashRing(x, strength) {
  ctx.strokeStyle = `rgba(220,242,255,${0.5 * strength})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(x, WATER_Y + 5, 44 * strength + 10, 10 * strength + 3, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawCatchCard() {
  const c = G.lastCatch;
  if (!c) return;
  const rarity = RARITIES[c.species.rarity];
  const pop = clamp(G.catchT * 3.2, 0, 1);
  const ease = 1 - Math.pow(1 - pop, 3);
  ctx.save();
  ctx.translate(W / 2, 356);
  ctx.scale(0.82 + ease * 0.18, 0.82 + ease * 0.18);
  ctx.globalAlpha = ease;
  panel(-300, -196, 600, 392, 0.9);
  // Rarity ribbon
  rr(-300, -196, 600, 54, 18);
  ctx.fillStyle = rarity.color;
  ctx.fill();
  ctx.fillRect(-300, -168, 600, 26);
  text(`${rarity.name.toUpperCase()} CATCH!`, 0, -169, 27, '#16233a', 'center', 900);
  // Fish portrait over a moon disc
  const mg = ctx.createRadialGradient(0, -34, 8, 0, -34, 118);
  mg.addColorStop(0, 'rgba(255,244,214,0.9)');
  mg.addColorStop(0.72, 'rgba(255,226,160,0.35)');
  mg.addColorStop(1, 'rgba(255,226,160,0)');
  ctx.fillStyle = mg;
  ctx.beginPath(); ctx.arc(0, -34, 118, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(0, -34 + Math.sin(G.t * 2.2) * 5);
  ctx.rotate(Math.sin(G.t * 2.2) * 0.05);
  drawFish(ctx, c.species, 258, G.t * 7, 0.9);
  ctx.restore();
  text(c.species.name, 0, 82, 38, '#ffffff', 'center', 900);
  text('★'.repeat(rarity.stars) + '☆'.repeat(5 - rarity.stars), 0, 116, 24, rarity.color, 'center', 800);
  text(`${c.kg.toFixed(2)} kg`, -150, 156, 24, '#cfe4ff', 'center', 800);
  coinIcon(96, 156, 13);
  text(`+${c.value} coins`, 118, 156, 24, '#ffe9a8', 'left', 900);
  const entry = G.log[c.species.id];
  if (entry && entry.count === 1) text('New species for your log!', 0, 184 - 6, 16, '#7fe0a8', 'center', 800);
  ctx.restore();
}

function drawShop() {
  ctx.fillStyle = 'rgba(4,12,26,0.45)';
  ctx.fillRect(0, 0, W, H);
  panel(240, 92, 800, 520, 0.92);
  shadowText(`Day ${G.day} complete — quota met!`, W / 2, 140, 36, '#a9f2c4');
  text(`You earned ${G.dayResult.coins} coins and caught ${G.dayResult.caught} fish.`, W / 2, 180, 20, '#dcecfb', 'center', 600);
  coinIcon(560, 216, 12);
  text(`Wallet: ${G.coins} coins`, 582, 216, 21, '#ffe9a8', 'left', 900);
  text('Spend on gear before the next moonrise:', W / 2, 252, 17, '#9db8d8', 'center', 600);

  UPGRADES.forEach((u, i) => {
    const x = 286 + i * 252, y = 282, w = 236, h = 196;
    const owned = G.upgrades[u.id];
    rr(x, y, w, h, 16);
    ctx.fillStyle = owned ? 'rgba(46,96,72,0.85)' : 'rgba(24,48,80,0.9)';
    ctx.fill();
    ctx.strokeStyle = owned ? '#7fe0a8' : 'rgba(160,205,255,0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(['🧵', '🎣', '🍀'][i], x + w / 2, y + 40, 36, '#ffffff', 'center', 700);
    text(u.name, x + w / 2, y + 82, 21, '#ffffff', 'center', 900);
    wrapText(u.desc, x + w / 2, y + 112, w - 30, 16, '#cfe4ff');
    if (owned) {
      text('✓ EQUIPPED', x + w / 2, y + h - 28, 18, '#7fe0a8', 'center', 900);
    } else {
      bigButton(x + 38, y + h - 56, w - 76, 42, `Buy · ${u.cost}`, () => buyUpgrade(u), G.coins >= u.cost);
    }
  });

  const nextSpot = SPOTS[G.day % SPOTS.length];
  bigButton(465, 514, 350, 62, `Sail to ${nextSpot.name} →`, () => { sound.ui(); nextDay(); });
  text(`Day ${G.day + 1} quota: ${140 + G.day * 130} coins · ${nextSpot.sub}`, W / 2, 596, 16, '#9db8d8', 'center', 600);
}

function wrapText(str, x, y, maxW, size, color) {
  ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
  const words = str.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxW && line) {
      text(line, x, yy, size, color, 'center', 600);
      line = word;
      yy += size + 6;
    } else line = trial;
  }
  if (line) text(line, x, yy, size, color, 'center', 600);
}

function drawOver() {
  ctx.fillStyle = 'rgba(4,12,26,0.5)';
  ctx.fillRect(0, 0, W, H);
  panel(340, 150, 600, 420, 0.92);
  shadowText('The moon has set…', W / 2, 208, 40, '#ffd98a');
  text(`Day ${G.day} quota missed: ${G.dayResult.coins} of ${G.dayResult.quota} coins.`, W / 2, 254, 20, '#dcecfb', 'center', 600);
  const stats = [
    ['Days fished', `${G.day}`],
    ['Total fish caught', `${G.totalCaught}`],
    ['Species discovered', `${Object.keys(G.log).length} / ${SPECIES.length}`],
    ['Heaviest catch', G.bestKg ? `${G.bestKg.toFixed(2)} kg` : '—'],
    ['Lifetime earnings', `${G.totalEarned} coins`],
  ];
  stats.forEach(([k, v], i) => {
    text(k, 470, 306 + i * 38, 19, '#9db8d8', 'left', 600);
    text(v, 810, 306 + i * 38, 19, '#ffffff', 'right', 900);
  });
  bigButton(490, 502, 300, 56, '↺  FISH AGAIN', () => { sound.ui(); newGame(); });
}

function drawLog() {
  ctx.fillStyle = 'rgba(4,12,26,0.55)';
  ctx.fillRect(0, 0, W, H);
  panel(150, 70, 980, 580, 0.94);
  shadowText('Collection Log', W / 2, 112, 34, '#fff6dd');
  text(`${Object.keys(G.log).length} of ${SPECIES.length} species discovered — press L or Esc to close`, W / 2, 146, 16, '#9db8d8', 'center', 600);
  SPECIES.forEach((sp, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 190 + col * 316, y = 172 + row * 116;
    const entry = G.log[sp.id];
    rr(x, y, 296, 100, 14);
    ctx.fillStyle = entry ? 'rgba(24,48,80,0.9)' : 'rgba(16,30,54,0.75)';
    ctx.fill();
    ctx.strokeStyle = entry ? RARITIES[sp.rarity].color : 'rgba(140,170,205,0.25)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.save();
    ctx.translate(x + 74, y + 50);
    if (!entry) ctx.globalAlpha = 0.28;
    drawFish(ctx, entry ? sp : { ...sp, body: '#5a6c82', belly: '#7c8ea3', fin: '#44566c' }, 112, G.t * 5 + i, entry && sp.rarity >= 3 ? 0.6 : 0);
    ctx.restore();
    text(entry ? sp.name : '???', x + 146, y + 30, 17.5, entry ? '#ffffff' : '#8fa8c4', 'left', 900);
    text(RARITIES[sp.rarity].name, x + 146, y + 54, 14, RARITIES[sp.rarity].color, 'left', 800);
    text(entry ? `×${entry.count} · best ${entry.best.toFixed(2)} kg` : 'Not caught yet', x + 146, y + 78, 14.5, '#b9d2ee', 'left', 600);
  });
}

function drawPaused() {
  ctx.fillStyle = 'rgba(4,12,26,0.5)';
  ctx.fillRect(0, 0, W, H);
  panel(440, 240, 400, 240, 0.94);
  shadowText('Paused', W / 2, 300, 40, '#fff6dd');
  text('The tide waits for no one… well, just this once.', W / 2, 342, 16, '#b9d2ee', 'center', 600);
  bigButton(510, 376, 260, 54, '▶  RESUME', () => { G.paused = false; sound.ui(); });
}

// --------------------------------------------------------- screenshot rig
function setupShot(name) {
  G.t = 4.2;
  if (name === 'cover' || name === 'title') {
    G.state = 'title';
    G.spot = 0;
    return;
  }
  // A believable mid-game wallet and log for play/catch shots.
  G.day = 2;
  G.spot = 1;
  G.coins = 214;
  G.dayCoins = 168;
  G.quota = 270;
  G.timeLeft = 54;
  G.caughtToday = 5;
  G.totalCaught = 11;
  G.baitIndex = 1;
  G.log = {
    sardine: { count: 4, best: 0.42 }, perch: { count: 3, best: 1.3 },
    trout: { count: 2, best: 2.6 }, koi: { count: 1, best: 3.1 },
    tuna: { count: 1, best: 9.4 },
  };
  if (name === 'play') {
    G.state = 'reel';
    const species = SPECIES[6]; // Sapphire Tuna
    G.hooked = { species, kg: 9.4, x: 792, y: WATER_Y + 52, dir: -1, wag: 2.2, len: 148, nibbles: 3 };
    G.bobber = { x: 762, y: WATER_Y + 4, landed: true, dip: 0.4 };
    G.reelDist = 460;
    G.tension = 0.63;
    G.surge = 0.82;
    G.surgeTarget = 0.82;
    G.holding = false;
    say('It surges — ease off!', 99);
    splash(792, WATER_Y, 18, '#eaf6ff');
    ripple(762, 1.4);
  } else if (name === 'catch') {
    G.state = 'catch';
    G.catchT = 0.9;
    const species = SPECIES[9]; // Golden Carp
    G.lastCatch = { species, kg: 6.84, value: 318 };
    G.hooked = { species, kg: 6.84, x: 340, y: 300, dir: 1, wag: 1, len: 120, nibbles: 3 };
    G.log.carp = { count: 1, best: 6.84 };
    confetti(640, 210, 3);
    splash(322, WATER_Y, 22, '#ffe9a8');
  }
}
if (SHOT) setupShot(SHOT);

// ------------------------------------------------------------------- loop
function frame() {
  G.buttons = [];
  ctx.save();
  if (G.shake > 0.1) {
    ctx.translate(rand(-G.shake, G.shake) * 0.5, rand(-G.shake, G.shake) * 0.5);
  }
  drawScene();
  ctx.restore();

  if (G.state === 'title') drawTitle(SHOT === 'cover');
  else {
    drawHUD();
    if (G.state === 'catch') drawCatchCard();
    if (G.state === 'shop') drawShop();
    if (G.state === 'over') drawOver();
  }
  if (G.showLog) drawLog();
  if (G.paused) drawPaused();
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!SHOT) update(dt);
  frame();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
