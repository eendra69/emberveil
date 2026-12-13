/**
 * Procedural vector icons drawn on canvas (used on board space medallions, tokens and UI).
 * All icons are drawn in a 100x100 box centred on (50,50).
 */
export type IconId =
  | 'scroll' | 'book' | 'healSmall' | 'healLarge' | 'discovery' | 'flight' | 'market' | 'quest'
  | 'coin' | 'rune' | 'eye' | 'boots' | 'pack' | 'dagger' | 'map' | 'leech' | 'skull' | 'bomb'
  | 'castle' | 'sword' | 'shield' | 'bag' | 'star' | 'heart' | 'energy' | 'boot' | 'bow' | 'flame' | 'crown';

type Ctx = CanvasRenderingContext2D;

function star(c: Ctx, cx: number, cy: number, r1: number, r2: number, n = 5) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1;
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
    c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  c.closePath();
}

export function drawIcon(c: Ctx, id: IconId, color = '#f3e2b0', accent = '#c0392b') {
  c.save();
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.fillStyle = color;
  c.strokeStyle = color;
  c.lineWidth = 6;
  switch (id) {
    case 'scroll':
      c.beginPath();
      c.roundRect(28, 22, 44, 56, 6);
      c.stroke();
      c.beginPath();
      c.ellipse(28, 28, 8, 8, 0, 0, Math.PI * 2);
      c.ellipse(72, 72, 8, 8, 0, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 4;
      for (const y of [38, 48, 58]) {
        c.beginPath();
        c.moveTo(38, y);
        c.lineTo(62, y);
        c.stroke();
      }
      break;
    case 'book':
      c.beginPath();
      c.moveTo(50, 30);
      c.quadraticCurveTo(34, 22, 18, 28);
      c.lineTo(18, 74);
      c.quadraticCurveTo(34, 68, 50, 76);
      c.quadraticCurveTo(66, 68, 82, 74);
      c.lineTo(82, 28);
      c.quadraticCurveTo(66, 22, 50, 30);
      c.closePath();
      c.stroke();
      c.beginPath();
      c.moveTo(50, 30);
      c.lineTo(50, 76);
      c.stroke();
      break;
    case 'healSmall':
    case 'healLarge': {
      const big = id === 'healLarge';
      c.fillStyle = accent;
      c.beginPath();
      c.arc(50, 60, big ? 24 : 19, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = color;
      c.fillRect(big ? 42 : 44, big ? 18 : 24, big ? 16 : 12, 20);
      c.fillRect(big ? 38 : 40, big ? 14 : 20, big ? 24 : 20, 6);
      c.fillStyle = '#fff6';
      c.beginPath();
      c.arc(42, 54, 6, 0, Math.PI * 2);
      c.fill();
      break;
    }
    case 'discovery':
      c.beginPath();
      c.moveTo(50, 82);
      c.lineTo(26, 50);
      c.lineTo(40, 50);
      c.lineTo(40, 20);
      c.lineTo(60, 20);
      c.lineTo(60, 50);
      c.lineTo(74, 50);
      c.closePath();
      c.fillStyle = accent;
      c.fill();
      c.stroke();
      break;
    case 'flight':
      c.beginPath();
      c.moveTo(50, 40);
      c.bezierCurveTo(36, 20, 16, 22, 10, 34);
      c.bezierCurveTo(24, 34, 30, 44, 38, 52);
      c.lineTo(50, 74);
      c.lineTo(62, 52);
      c.bezierCurveTo(70, 44, 76, 34, 90, 34);
      c.bezierCurveTo(84, 22, 64, 20, 50, 40);
      c.closePath();
      c.fill();
      break;
    case 'market':
      c.beginPath();
      c.roundRect(22, 42, 56, 36, 4);
      c.fill();
      c.beginPath();
      c.moveTo(18, 44);
      c.quadraticCurveTo(50, 14, 82, 44);
      c.closePath();
      c.fill();
      c.fillStyle = accent;
      c.fillRect(46, 50, 8, 14);
      break;
    case 'quest':
      c.fillStyle = '#ffd34d';
      c.beginPath();
      c.moveTo(42, 16);
      c.lineTo(58, 16);
      c.lineTo(55, 62);
      c.lineTo(45, 62);
      c.closePath();
      c.fill();
      c.beginPath();
      c.arc(50, 76, 8, 0, Math.PI * 2);
      c.fill();
      break;
    case 'coin':
      c.fillStyle = '#e8b93c';
      for (const [x, y] of [[38, 62], [62, 62], [50, 42]]) {
        c.beginPath();
        c.ellipse(x, y, 16, 16, 0, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#8a5d12';
        c.lineWidth = 3;
        c.stroke();
      }
      break;
    case 'rune':
      c.beginPath();
      c.ellipse(50, 52, 30, 26, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#4fb6ff';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(50, 34);
      c.lineTo(50, 70);
      c.moveTo(38, 44);
      c.lineTo(50, 54);
      c.lineTo(62, 44);
      c.stroke();
      break;
    case 'eye':
      c.beginPath();
      c.moveTo(14, 50);
      c.quadraticCurveTo(50, 14, 86, 50);
      c.quadraticCurveTo(50, 86, 14, 50);
      c.closePath();
      c.stroke();
      c.fillStyle = accent;
      c.beginPath();
      c.arc(50, 50, 13, 0, Math.PI * 2);
      c.fill();
      break;
    case 'boots':
    case 'boot':
      c.beginPath();
      c.moveTo(34, 18);
      c.lineTo(56, 18);
      c.lineTo(56, 56);
      c.lineTo(82, 66);
      c.lineTo(82, 80);
      c.lineTo(30, 80);
      c.closePath();
      c.fill();
      if (id === 'boots') {
        c.fillStyle = accent;
        c.beginPath();
        c.moveTo(56, 30);
        c.lineTo(80, 22);
        c.lineTo(72, 40);
        c.closePath();
        c.fill();
      }
      break;
    case 'pack':
    case 'bag':
      c.beginPath();
      c.roundRect(24, 34, 52, 46, 10);
      c.fill();
      c.beginPath();
      c.arc(50, 34, 13, Math.PI, 0);
      c.stroke();
      c.fillStyle = '#0006';
      c.fillRect(30, 46, 40, 6);
      break;
    case 'dagger':
    case 'sword':
      c.beginPath();
      c.moveTo(50, 12);
      c.lineTo(58, 62);
      c.lineTo(42, 62);
      c.closePath();
      c.fill();
      c.fillRect(32, 62, 36, 6);
      c.fillRect(46, 68, 8, 16);
      break;
    case 'map':
      c.beginPath();
      c.moveTo(16, 26);
      c.lineTo(38, 18);
      c.lineTo(62, 26);
      c.lineTo(84, 18);
      c.lineTo(84, 74);
      c.lineTo(62, 82);
      c.lineTo(38, 74);
      c.lineTo(16, 82);
      c.closePath();
      c.stroke();
      c.strokeStyle = accent;
      c.beginPath();
      c.moveTo(52, 44);
      c.lineTo(64, 56);
      c.moveTo(64, 44);
      c.lineTo(52, 56);
      c.stroke();
      break;
    case 'leech':
      c.fillStyle = '#9b59d6';
      c.beginPath();
      c.ellipse(50, 54, 30, 18, -0.4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = color;
      c.beginPath();
      c.arc(30, 46, 6, 0, Math.PI * 2);
      c.fill();
      break;
    case 'skull':
      c.beginPath();
      c.arc(50, 44, 24, 0, Math.PI * 2);
      c.fill();
      c.fillRect(38, 58, 24, 18);
      c.fillStyle = '#1a1410';
      c.beginPath();
      c.arc(41, 44, 7, 0, Math.PI * 2);
      c.arc(59, 44, 7, 0, Math.PI * 2);
      c.fill();
      break;
    case 'bomb':
      c.fillStyle = '#26211c';
      c.beginPath();
      c.arc(46, 58, 24, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = color;
      c.lineWidth = 3;
      c.stroke();
      c.strokeStyle = '#d9a24a';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(60, 38);
      c.quadraticCurveTo(70, 22, 80, 24);
      c.stroke();
      c.fillStyle = '#ff7a1a';
      star(c, 82, 22, 9, 4, 6);
      c.fill();
      break;
    case 'castle':
      c.beginPath();
      c.moveTo(18, 82);
      c.lineTo(18, 36);
      c.lineTo(26, 36);
      c.lineTo(26, 44);
      c.lineTo(34, 44);
      c.lineTo(34, 36);
      c.lineTo(42, 36);
      c.lineTo(42, 22);
      c.lineTo(50, 14);
      c.lineTo(58, 22);
      c.lineTo(58, 36);
      c.lineTo(66, 36);
      c.lineTo(66, 44);
      c.lineTo(74, 44);
      c.lineTo(74, 36);
      c.lineTo(82, 36);
      c.lineTo(82, 82);
      c.closePath();
      c.fill();
      c.fillStyle = '#0007';
      c.beginPath();
      c.moveTo(42, 82);
      c.lineTo(42, 64);
      c.arc(50, 64, 8, Math.PI, 0);
      c.lineTo(58, 82);
      c.fill();
      break;
    case 'shield':
      c.beginPath();
      c.moveTo(50, 14);
      c.lineTo(82, 24);
      c.quadraticCurveTo(80, 66, 50, 86);
      c.quadraticCurveTo(20, 66, 18, 24);
      c.closePath();
      c.fill();
      break;
    case 'star':
      star(c, 50, 52, 38, 16);
      c.fill();
      break;
    case 'heart':
      c.beginPath();
      c.moveTo(50, 82);
      c.bezierCurveTo(10, 56, 16, 18, 50, 34);
      c.bezierCurveTo(84, 18, 90, 56, 50, 82);
      c.fill();
      break;
    case 'energy':
      c.beginPath();
      c.moveTo(56, 10);
      c.lineTo(26, 56);
      c.lineTo(48, 56);
      c.lineTo(42, 90);
      c.lineTo(74, 42);
      c.lineTo(52, 42);
      c.closePath();
      c.fill();
      break;
    case 'bow':
      c.beginPath();
      c.arc(34, 50, 34, -1.1, 1.1);
      c.stroke();
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(49, 20);
      c.lineTo(49, 80);
      c.stroke();
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(30, 50);
      c.lineTo(86, 50);
      c.stroke();
      break;
    case 'flame':
      c.fillStyle = '#ff8a2a';
      c.beginPath();
      c.moveTo(50, 12);
      c.bezierCurveTo(80, 40, 78, 86, 50, 86);
      c.bezierCurveTo(22, 86, 22, 50, 38, 34);
      c.bezierCurveTo(40, 50, 50, 50, 50, 12);
      c.fill();
      break;
    case 'crown':
      c.beginPath();
      c.moveTo(16, 74);
      c.lineTo(20, 32);
      c.lineTo(36, 50);
      c.lineTo(50, 24);
      c.lineTo(64, 50);
      c.lineTo(80, 32);
      c.lineTo(84, 74);
      c.closePath();
      c.fill();
      break;
  }
  c.restore();
}

/** Returns a data URL for a standalone icon (used by the DOM UI). */
const cache = new Map<string, string>();
export function iconUrl(id: IconId, color = '#f3e2b0', accent = '#c0392b', size = 96): string {
  const key = `${id}|${color}|${accent}|${size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const c = cv.getContext('2d')!;
  c.scale(size / 100, size / 100);
  drawIcon(c, id, color, accent);
  const url = cv.toDataURL();
  cache.set(key, url);
  return url;
}
