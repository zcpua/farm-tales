/** Original 16×16 pixel sprites. Not taken from any existing game. */

import { PAL, SPRITES } from '../../shared/art-data';

export { PAL, SPRITES };
export const SPRITE_IDS = Object.keys(SPRITES);

const cache = new Map<string, HTMLCanvasElement>();

export function spriteCanvas(name: string): HTMLCanvasElement {
  const hit = cache.get(name);
  if (hit) return hit;
  const rows = SPRITES[name];
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const pen = canvas.getContext('2d');
  if (!pen || !rows) return canvas;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const color = PAL[row[x] ?? ''];
      if (!color) continue;
      pen.fillStyle = color;
      pen.fillRect(x, y, 1, 1);
    }
  });
  cache.set(name, canvas);
  return canvas;
}

export function blit(ctx: CanvasRenderingContext2D, name: string | null, x: number, y: number, scale: number): void {
  if (!name) return;
  const canvas = spriteCanvas(name);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(canvas, Math.round(x), Math.round(y), 16 * scale, 16 * scale);
}
