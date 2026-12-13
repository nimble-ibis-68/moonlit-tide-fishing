// Species table and the procedural fish painter. Every fish is drawn from
// beziers at runtime, so the game ships with zero image assets.

export const RARITIES = [
  { name: 'Common', color: '#b8c7d9', stars: 1 },
  { name: 'Uncommon', color: '#7fe0a8', stars: 2 },
  { name: 'Rare', color: '#5fc4ff', stars: 3 },
  { name: 'Epic', color: '#c792ff', stars: 4 },
  { name: 'Legendary', color: '#ffd257', stars: 5 },
];

// weight: relative spawn weight before bait/day modifiers.
// depth: preferred band 0 (surface) .. 1 (deep). fight: 0..1 struggle strength.
export const SPECIES = [
  { id: 'sardine', name: 'Silver Sardine', rarity: 0, weight: 30, kg: [0.1, 0.5], value: 6, depth: 0.25, fight: 0.12, size: 0.62, body: '#aebfd2', belly: '#e8f1f8', fin: '#7e96ad', pattern: 'stripe' },
  { id: 'perch', name: 'Moon Perch', rarity: 0, weight: 24, kg: [0.4, 1.6], value: 12, depth: 0.4, fight: 0.22, size: 0.8, body: '#8fb8a8', belly: '#e6f2df', fin: '#5d8a76', pattern: 'bands' },
  { id: 'mackerel', name: 'Dusk Mackerel', rarity: 0, weight: 20, kg: [0.5, 2.2], value: 16, depth: 0.35, fight: 0.3, size: 0.92, body: '#5f87b8', belly: '#dbe9f5', fin: '#3e6391', pattern: 'waves' },
  { id: 'trout', name: 'Coral Trout', rarity: 1, weight: 15, kg: [0.8, 3.4], value: 30, depth: 0.55, fight: 0.38, size: 1.0, body: '#e08a6d', belly: '#fbe3cf', fin: '#b95f45', pattern: 'spots' },
  { id: 'koi', name: 'Lantern Koi', rarity: 1, weight: 12, kg: [0.9, 4.2], value: 42, depth: 0.45, fight: 0.34, size: 1.02, body: '#f2f0e6', belly: '#ffffff', fin: '#e2704e', pattern: 'patches' },
  { id: 'eel', name: 'Silver Eel', rarity: 1, weight: 10, kg: [1.2, 5.0], value: 48, depth: 0.8, fight: 0.5, size: 1.15, body: '#7d8fa8', belly: '#cfdce8', fin: '#55677f', pattern: 'eel' },
  { id: 'tuna', name: 'Sapphire Tuna', rarity: 2, weight: 8, kg: [4, 14], value: 95, depth: 0.6, fight: 0.62, size: 1.35, body: '#2e5fa3', belly: '#cfe2f2', fin: '#1d4070', pattern: 'stripe' },
  { id: 'ray', name: 'Twilight Ray', rarity: 2, weight: 6, kg: [3, 11], value: 110, depth: 0.85, fight: 0.58, size: 1.3, body: '#5b5f9e', belly: '#c9cbe8', fin: '#3f4276', pattern: 'ray' },
  { id: 'angler', name: 'Lantern Angler', rarity: 3, weight: 4, kg: [2, 8], value: 190, depth: 0.92, fight: 0.7, size: 1.12, body: '#3d4a6b', belly: '#8fa0bd', fin: '#28334d', pattern: 'angler' },
  { id: 'carp', name: 'Golden Carp', rarity: 3, weight: 3.2, kg: [2.5, 9], value: 240, depth: 0.5, fight: 0.55, size: 1.18, body: '#e8b23e', belly: '#ffe9a8', fin: '#c07f1d', pattern: 'scales' },
  { id: 'marlin', name: 'Starfall Marlin', rarity: 4, weight: 1.6, kg: [12, 38], value: 520, depth: 0.55, fight: 0.92, size: 1.7, body: '#4a3f8f', belly: '#d9d4ff', fin: '#ffd257', pattern: 'marlin' },
  { id: 'levi', name: 'Moon Leviathan', rarity: 4, weight: 0.7, kg: [20, 60], value: 900, depth: 0.75, fight: 1.0, size: 2.0, body: '#dfe9f5', belly: '#ffffff', fin: '#9fc6e8', pattern: 'levi' },
];

export const BAITS = [
  { id: 'worm', name: 'Earthworm', cost: 0, rareBoost: 0, biteSpeed: 1, desc: 'Trusty and free.' },
  { id: 'shrimp', name: 'Glow Shrimp', cost: 8, rareBoost: 0.9, biteSpeed: 1.35, desc: 'Rarer fish, faster bites.' },
  { id: 'lure', name: 'Golden Lure', cost: 22, rareBoost: 1.9, biteSpeed: 1.15, desc: 'Legends cannot resist.' },
];

export function pickSpecies(rng, bait, day, spotBias) {
  let total = 0;
  const weights = SPECIES.map((s) => {
    let w = s.weight;
    // Bait and later days tilt the table toward the shiny end.
    w *= 1 + bait.rareBoost * s.rarity * 0.55 + (day - 1) * 0.06 * s.rarity;
    if (spotBias && spotBias[s.id]) w *= spotBias[s.id];
    total += w;
    return w;
  });
  let roll = rng() * total;
  for (let i = 0; i < SPECIES.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return SPECIES[i];
  }
  return SPECIES[0];
}

export function rollWeight(rng, species) {
  const [lo, hi] = species.kg;
  // Skew toward small fish; the occasional monster feels earned.
  const t = Math.pow(rng(), 1.6);
  return lo + (hi - lo) * t;
}

export function valueOf(species, kg) {
  const mid = (species.kg[0] + species.kg[1]) / 2;
  return Math.max(2, Math.round(species.value * (0.55 + 0.65 * (kg / mid))));
}

// Draws one fish centered at (0,0), facing +x, `len` pixels long.
// `wag` is a phase in radians; `glow` 0..1 adds a rarity halo.
export function drawFish(ctx, species, len, wag, glow = 0) {
  const h = len * (species.pattern === 'ray' ? 0.2 : species.pattern === 'eel' ? 0.22 : 0.42);
  const sway = Math.sin(wag) * len * 0.06;
  ctx.save();

  if (glow > 0.02) {
    const g = ctx.createRadialGradient(0, 0, len * 0.1, 0, 0, len * 0.95);
    const c = RARITIES[species.rarity].color;
    g.addColorStop(0, c + '55');
    g.addColorStop(1, c + '00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, len * 0.95, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tail fin, wagging opposite the body sway.
  ctx.fillStyle = species.fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.38, 0);
  ctx.quadraticCurveTo(-len * 0.62, -h * 0.75 - sway, -len * 0.66, -h * 0.95 - sway * 1.4);
  ctx.quadraticCurveTo(-len * 0.52, -sway * 0.4, -len * 0.66, h * 0.95 - sway * 1.4);
  ctx.quadraticCurveTo(-len * 0.62, h * 0.75 - sway, -len * 0.38, 0);
  ctx.fill();

  // Body: a plump teardrop, nose at +x.
  const grad = ctx.createLinearGradient(0, -h, 0, h);
  grad.addColorStop(0, species.body);
  grad.addColorStop(0.55, species.body);
  grad.addColorStop(1, species.belly);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(len * 0.5, 0);
  ctx.bezierCurveTo(len * 0.28, -h, -len * 0.18, -h * 0.92, -len * 0.44, -h * 0.18 + sway * 0.5);
  ctx.bezierCurveTo(-len * 0.48, 0, -len * 0.48, 0, -len * 0.44, h * 0.18 + sway * 0.5);
  ctx.bezierCurveTo(-len * 0.18, h * 0.92, len * 0.28, h, len * 0.5, 0);
  ctx.fill();

  ctx.save();
  ctx.clip();
  drawPattern(ctx, species, len, h, wag);
  // Sheen along the back.
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.beginPath();
  ctx.ellipse(len * 0.05, -h * 0.55, len * 0.34, h * 0.3, -0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Pectoral fin.
  ctx.fillStyle = species.fin;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  const flap = Math.sin(wag * 1.7) * h * 0.22;
  ctx.moveTo(len * 0.12, h * 0.25);
  ctx.quadraticCurveTo(-len * 0.05, h * 0.75 + flap, -len * 0.16, h * 0.55 + flap);
  ctx.quadraticCurveTo(-len * 0.02, h * 0.18, len * 0.12, h * 0.25);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Dorsal fin (marlins get a sail, leviathans a crest of light).
  ctx.fillStyle = species.fin;
  ctx.beginPath();
  if (species.pattern === 'marlin') {
    ctx.moveTo(len * 0.18, -h * 0.7);
    ctx.quadraticCurveTo(-len * 0.1, -h * 2.0, -len * 0.34, -h * 0.55);
    ctx.quadraticCurveTo(-len * 0.05, -h * 0.75, len * 0.18, -h * 0.7);
  } else if (species.pattern !== 'ray' && species.pattern !== 'eel') {
    ctx.moveTo(len * 0.1, -h * 0.78);
    ctx.quadraticCurveTo(-len * 0.08, -h * 1.35, -len * 0.3, -h * 0.6);
    ctx.quadraticCurveTo(-len * 0.08, -h * 0.72, len * 0.1, -h * 0.78);
  }
  ctx.fill();

  if (species.pattern === 'marlin') {
    // The bill.
    ctx.strokeStyle = species.body;
    ctx.lineWidth = Math.max(2, len * 0.035);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(len * 0.48, -h * 0.05);
    ctx.lineTo(len * 0.86, -h * 0.22);
    ctx.stroke();
  }
  if (species.pattern === 'angler') {
    // Glowing lure on a stalk.
    ctx.strokeStyle = species.fin;
    ctx.lineWidth = Math.max(2, len * 0.03);
    ctx.beginPath();
    ctx.moveTo(len * 0.18, -h * 0.8);
    ctx.quadraticCurveTo(len * 0.42, -h * 1.7, len * 0.62, -h * 1.35);
    ctx.stroke();
    const pulse = 0.75 + 0.25 * Math.sin(wag * 2.2);
    const lg = ctx.createRadialGradient(len * 0.62, -h * 1.35, 0, len * 0.62, -h * 1.35, len * 0.22 * pulse);
    lg.addColorStop(0, 'rgba(255,240,180,0.95)');
    lg.addColorStop(0.35, 'rgba(255,205,90,0.55)');
    lg.addColorStop(1, 'rgba(255,205,90,0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(len * 0.62, -h * 1.35, len * 0.22 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gill curve, eye, mouth.
  ctx.strokeStyle = 'rgba(10,25,40,0.35)';
  ctx.lineWidth = Math.max(1.5, len * 0.02);
  ctx.beginPath();
  ctx.arc(len * 0.24, 0, h * 0.62, -1.1, 1.1);
  ctx.stroke();
  const eyeR = Math.max(2.2, len * 0.045);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(len * 0.34, -h * 0.28, eyeR * 1.35, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#10202f';
  ctx.beginPath(); ctx.arc(len * 0.355, -h * 0.28, eyeR, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(len * 0.37, -h * 0.36, eyeR * 0.38, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(10,25,40,0.5)';
  ctx.lineWidth = Math.max(1.5, len * 0.018);
  ctx.beginPath();
  ctx.arc(len * 0.44, h * 0.1, len * 0.07, 0.3, 1.7);
  ctx.stroke();

  ctx.restore();
}

function drawPattern(ctx, species, len, h, wag) {
  const dark = 'rgba(12,30,48,0.28)';
  switch (species.pattern) {
    case 'bands':
      ctx.fillStyle = dark;
      for (let i = 0; i < 4; i++) {
        const x = len * (0.22 - i * 0.17);
        ctx.beginPath();
        ctx.ellipse(x, 0, len * 0.045, h * 0.95, 0.18, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'stripe':
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(0, -h * 0.08, len * 0.46, h * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.ellipse(0, h * 0.22, len * 0.46, h * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'waves':
      ctx.strokeStyle = dark;
      ctx.lineWidth = Math.max(2, len * 0.03);
      for (let r = 0; r < 3; r++) {
        ctx.beginPath();
        for (let x = -len * 0.42; x <= len * 0.4; x += len * 0.05) {
          const y = -h * (0.55 - r * 0.3) + Math.sin(x / len * 14 + wag * 0.4) * h * 0.09;
          if (x === -len * 0.42) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      break;
    case 'spots':
    case 'ray':
      ctx.fillStyle = species.pattern === 'ray' ? 'rgba(200,210,255,0.5)' : 'rgba(255,246,230,0.65)';
      for (let i = 0; i < 14; i++) {
        const px = len * (0.36 - (i % 5) * 0.18) + Math.sin(i * 7.3) * len * 0.03;
        const py = Math.sin(i * 3.9) * h * 0.55;
        ctx.beginPath();
        ctx.arc(px, py, len * (0.02 + (i % 3) * 0.012), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'patches':
      ctx.fillStyle = '#e2704e';
      const blobs = [[0.24, -0.35, 0.16], [-0.02, 0.25, 0.2], [-0.3, -0.3, 0.14], [0.38, 0.3, 0.1]];
      for (const [bx, by, br] of blobs) {
        ctx.beginPath();
        ctx.ellipse(len * bx, h * by, len * br, h * br * 1.7, 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'scales':
    case 'levi':
      ctx.strokeStyle = species.pattern === 'levi' ? 'rgba(120,180,230,0.55)' : 'rgba(146,90,10,0.4)';
      ctx.lineWidth = Math.max(1.5, len * 0.016);
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 6; col++) {
          const x = len * (0.32 - col * 0.14) + (row % 2) * len * 0.07;
          const y = h * (-0.55 + row * 0.36);
          ctx.beginPath();
          ctx.arc(x, y, len * 0.075, 0.15 * Math.PI, 0.85 * Math.PI);
          ctx.stroke();
        }
      }
      break;
    case 'eel':
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.ellipse(0, -h * 0.35, len * 0.46, h * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'angler':
      ctx.fillStyle = 'rgba(140,220,255,0.5)';
      for (let i = 0; i < 9; i++) {
        ctx.beginPath();
        ctx.arc(len * (0.3 - i * 0.085), h * 0.35 + Math.sin(i * 2.1) * h * 0.1, len * 0.018, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'marlin':
      ctx.fillStyle = 'rgba(255,210,87,0.75)';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.ellipse(len * (0.24 - i * 0.15), 0, len * 0.028, h * 0.85, 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    default:
      break;
  }
}
