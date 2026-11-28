import * as THREE from 'three';

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

export function createTrackBedTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Gravel ballast base
  ctx.fillStyle = '#3a3f4b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle ballast aggregate speckles
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 6500; i++) {
    const x = rand() * canvas.width;
    const y = rand() * canvas.height;
    const r = 1 + rand() * 3;
    const shade = Math.floor(42 + rand() * 46);
    ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 10})`;
    ctx.fillRect(x, y, r, r);
  }

  // 3 lanes: centers at x = 210, 512, 814 (matching -3.2, 0, +3.2 across 11m bed)
  const laneCenters = [212, 512, 812];
  const sleeperWidth = 195;

  // Wooden railway ties/sleepers
  for (let row = 0; row < 8; row++) {
    const y = row * 64 + 14;
    for (const cx of laneCenters) {
      ctx.fillStyle = '#4e3727';
      ctx.fillRect(cx - sleeperWidth / 2, y, sleeperWidth, 22);
      ctx.fillStyle = '#3b281c';
      ctx.fillRect(cx - sleeperWidth / 2, y + 17, sleeperWidth, 5);
      // Rail plates
      ctx.fillStyle = '#64748b';
      ctx.fillRect(cx - 58, y + 3, 18, 16);
      ctx.fillRect(cx + 40, y + 3, 18, 16);
    }
  }

  // Subtle dark track shadow under rails
  for (const cx of laneCenters) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fillRect(cx - 56, 0, 14, canvas.height);
    ctx.fillRect(cx + 42, 0, 14, canvas.height);
  }

  return finalizeColorTexture(canvas, anisotropy, 1, 3);
}

export function createPlatformTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, 0, 512, 512);

  // Concrete paver joints
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.35)';
  ctx.lineWidth = 3;
  for (let y = 0; y <= 512; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  for (let x = 0; x <= 512; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  // Yellow tactile safety line along inner edge
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 44, 512);
  ctx.fillStyle = '#eab308';
  for (let y = 8; y < 512; y += 24) {
    ctx.fillRect(8, y, 10, 10);
    ctx.fillRect(24, y, 10, 10);
  }

  return finalizeColorTexture(canvas, anisotropy, 1, 2);
}

export function createGraffitiWallTexture(anisotropy: number, variant: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const baseColors = ['#334155', '#3f3f46', '#2c3e50'];
  ctx.fillStyle = baseColors[variant % baseColors.length];
  ctx.fillRect(0, 0, 1024, 512);

  // Brick/concrete block grid
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 3;
  for (let y = 0; y < 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
    const offset = (y / 64) % 2 === 0 ? 0 : 64;
    for (let x = offset; x < 1024; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 64);
      ctx.stroke();
    }
  }

  // Stylized urban street-art murals (geometric waves, arrows, stars)
  const palettes = [
    ['#ff595e', '#ffca3a', '#8ac926', '#1982c4'],
    ['#f97316', '#06b6d4', '#facc15', '#ec4899'],
    ['#22d3ee', '#a3e635', '#fb7185', '#f59e0b'],
  ];
  const pal = palettes[variant % palettes.length];

  // Bold splash polygons
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = pal[i % pal.length];
    ctx.globalAlpha = 0.85;
    const x = 90 + i * 165;
    const y = 170 + ((i * 53) % 130);
    ctx.beginPath();
    ctx.arc(x, y, 52 + (i % 3) * 18, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dynamic diagonal arrows & spray bands
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = pal[1];
  ctx.beginPath();
  ctx.moveTo(60, 380);
  ctx.lineTo(360, 140);
  ctx.lineTo(410, 195);
  ctx.lineTo(110, 435);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 92px Outfit, sans-serif';
  ctx.fillText(variant === 0 ? 'METRO' : variant === 1 ? 'DASH!' : 'RUSH', 470, 290);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 8;
  ctx.strokeText(variant === 0 ? 'METRO' : variant === 1 ? 'DASH!' : 'RUSH', 470, 290);

  ctx.globalAlpha = 1;
  return finalizeColorTexture(canvas, anisotropy, 1, 1);
}

export function createTrainSideTexture(
  anisotropy: number,
  primaryHex: string,
  stripeHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Brushed silver/colored metro body
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 1024, 256);

  // Lower corrugated skirt
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 206, 1024, 50);

  // Racing livery stripe
  ctx.fillStyle = stripeHex;
  ctx.fillRect(0, 148, 1024, 34);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 142, 1024, 6);

  // Doors & Passenger windows
  for (let i = 0; i < 6; i++) {
    const x = 44 + i * 162;
    if (i === 1 || i === 4) {
      // Double sliding door
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(x, 34, 118, 170);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.strokeRect(x, 34, 118, 170);
      ctx.beginPath();
      ctx.moveTo(x + 59, 34);
      ctx.lineTo(x + 59, 204);
      ctx.stroke();
      // Door windows
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x + 12, 50, 38, 68);
      ctx.fillRect(x + 68, 50, 38, 68);
    } else {
      // Wide passenger window
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x, 42, 124, 78);
      ctx.fillStyle = '#38bdf8';
      ctx.globalAlpha = 0.35;
      ctx.fillRect(x + 8, 50, 108, 62);
      ctx.globalAlpha = 1;
      // Reflection slash
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.moveTo(x + 16, 112);
      ctx.lineTo(x + 42, 50);
      ctx.lineTo(x + 58, 50);
      ctx.lineTo(x + 32, 112);
      ctx.closePath();
      ctx.fill();
    }
  }

  return finalizeColorTexture(canvas, anisotropy, 1, 1);
}

export function createTrainFrontTexture(
  anisotropy: number,
  primaryHex: string,
  stripeHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 512, 512);

  // Cab windshield
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(56, 95, 400, 175);
  ctx.fillStyle = '#38bdf8';
  ctx.globalAlpha = 0.28;
  ctx.fillRect(72, 110, 368, 145);
  ctx.globalAlpha = 1;

  // LED destination header
  ctx.fillStyle = '#020617';
  ctx.fillRect(106, 36, 300, 42);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('METRO EXPRESS', 256, 66);

  // Stripe band
  ctx.fillStyle = stripeHex;
  ctx.fillRect(0, 310, 512, 62);

  // Lower hazard chevrons
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 410, 512, 102);
  ctx.fillStyle = '#facc15';
  for (let x = -40; x < 560; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 512);
    ctx.lineTo(x + 32, 425);
    ctx.lineTo(x + 58, 425);
    ctx.lineTo(x + 26, 512);
    ctx.closePath();
    ctx.fill();
  }

  return finalizeColorTexture(canvas, anisotropy, 1, 1);
}

export function createHazardStripeTexture(
  anisotropy: number,
  colorA = '#facc15',
  colorB = '#111827',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, 256, 128);

  ctx.fillStyle = colorB;
  for (let x = -128; x < 384; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 128);
    ctx.lineTo(x + 32, 128);
    ctx.lineTo(x + 96, 0);
    ctx.lineTo(x + 64, 0);
    ctx.closePath();
    ctx.fill();
  }

  return finalizeColorTexture(canvas, anisotropy, 2, 1);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.62)');
  grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.26)');
  grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
