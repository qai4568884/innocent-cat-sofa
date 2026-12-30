// Innocent Cat Sofa — draws one 1024x1024 PNG with no dependencies.
// A very innocent cat sits beside a sofa that tells a different story.

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;
const pixels = new Uint8Array(W * H * 3);

type Color = [number, number, number];

const C = {
  wall: [247, 232, 201] as Color,
  wallShade: [238, 216, 178] as Color,
  floor: [176, 122, 74] as Color,
  floorDark: [150, 100, 58] as Color,
  skirting: [255, 250, 238] as Color,
  rug: [178, 84, 72] as Color,
  rugRing: [222, 160, 110] as Color,
  sofa: [38, 105, 116] as Color,
  sofaDark: [27, 78, 88] as Color,
  sofaLight: [58, 132, 142] as Color,
  cushion: [48, 120, 130] as Color,
  dent: [24, 66, 76] as Color,
  scratch: [245, 238, 205] as Color,
  stuffing: [255, 252, 240] as Color,
  cat: [240, 145, 52] as Color,
  catDark: [205, 105, 32] as Color,
  catCream: [255, 236, 205] as Color,
  pink: [244, 150, 155] as Color,
  black: [35, 28, 25] as Color,
  white: [255, 255, 255] as Color,
  gold: [250, 195, 60] as Color,
  wood: [120, 76, 44] as Color,
  sky: [170, 216, 235] as Color,
  leaf: [92, 150, 92] as Color,
};

function setPixel(x: number, y: number, color: Color, alpha = 1): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= W || iy < 0 || iy >= H) return;
  const i = (iy * W + ix) * 3;
  if (alpha >= 1) {
    pixels[i] = color[0];
    pixels[i + 1] = color[1];
    pixels[i + 2] = color[2];
  } else {
    pixels[i] = Math.round(pixels[i] * (1 - alpha) + color[0] * alpha);
    pixels[i + 1] = Math.round(pixels[i + 1] * (1 - alpha) + color[1] * alpha);
    pixels[i + 2] = Math.round(pixels[i + 2] * (1 - alpha) + color[2] * alpha);
  }
}

function fillRect(x: number, y: number, w: number, h: number, color: Color, alpha = 1): void {
  for (let yy = Math.floor(y); yy < y + h; yy++) {
    for (let xx = Math.floor(x); xx < x + w; xx++) setPixel(xx, yy, color, alpha);
  }
}

function fillEllipse(cx: number, cy: number, rx: number, ry: number, color: Color, alpha = 1): void {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) setPixel(x, y, color, alpha);
    }
  }
}

function fillCircle(cx: number, cy: number, r: number, color: Color, alpha = 1): void {
  fillEllipse(cx, cy, r, r, color, alpha);
}

// Rounded rectangle: central rect plus corner circles and side rects.
function fillRoundRect(x: number, y: number, w: number, h: number, r: number, color: Color): void {
  fillRect(x + r, y, w - 2 * r, h, color);
  fillRect(x, y + r, w, h - 2 * r, color);
  fillCircle(x + r, y + r, r, color);
  fillCircle(x + w - r, y + r, r, color);
  fillCircle(x + r, y + h - r, r, color);
  fillCircle(x + w - r, y + h - r, r, color);
}

function fillPolygon(points: [number, number][], color: Color, alpha = 1): void {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const minX = Math.floor(Math.min(...xs));
  const maxX = Math.ceil(Math.max(...xs));
  const minY = Math.floor(Math.min(...ys));
  const maxY = Math.ceil(Math.max(...ys));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i];
        const [xj, yj] = points[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
          inside = !inside;
        }
      }
      if (inside) setPixel(x, y, color, alpha);
    }
  }
}

function thickLine(
  x1: number, y1: number, x2: number, y2: number,
  width: number, color: Color, alpha = 1,
): void {
  const r = width / 2;
  const minX = Math.floor(Math.min(x1, x2) - r);
  const maxX = Math.ceil(Math.max(x1, x2) + r);
  const minY = Math.floor(Math.min(y1, y2) - r);
  const maxY = Math.ceil(Math.max(y1, y2) + r);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy || 1;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / lenSq));
      const px = x1 + t * dx;
      const py = y1 + t * dy;
      if ((x - px) ** 2 + (y - py) ** 2 <= r * r) setPixel(x, y, color, alpha);
    }
  }
}

// A thick arc, drawn as a chain of small circles along the curve.
function thickArc(
  cx: number, cy: number, rx: number, ry: number,
  startDeg: number, endDeg: number, width: number, color: Color, alpha = 1,
): void {
  const steps = 90;
  for (let i = 0; i <= steps; i++) {
    const a = ((startDeg + ((endDeg - startDeg) * i) / steps) * Math.PI) / 180;
    fillCircle(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, width / 2, color, alpha);
  }
}

// Outline of an ellipse (used for the halo).
function ellipseRing(cx: number, cy: number, rx: number, ry: number, width: number, color: Color): void {
  for (let y = Math.floor(cy - ry - width); y <= cy + ry + width; y++) {
    for (let x = Math.floor(cx - rx - width); x <= cx + rx + width; x++) {
      const d = Math.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2);
      if (Math.abs(d - 1) * Math.min(rx, ry) <= width / 2) setPixel(x, y, color);
    }
  }
}

// A little four-point sparkle.
function sparkle(cx: number, cy: number, size: number, color: Color): void {
  fillPolygon(
    [[cx, cy - size], [cx + size * 0.28, cy - size * 0.28], [cx + size, cy],
     [cx + size * 0.28, cy + size * 0.28], [cx, cy + size],
     [cx - size * 0.28, cy + size * 0.28], [cx - size, cy],
     [cx - size * 0.28, cy - size * 0.28]],
    color,
  );
}

// A tuft of shed fur: a few short slanted strokes in a loose clump.
function furTuft(x: number, y: number, color: Color): void {
  thickLine(x - 18, y + 8, x - 6, y - 12, 6, color, 0.9);
  thickLine(x - 6, y + 10, x + 4, y - 14, 6, color, 0.9);
  thickLine(x + 6, y + 9, x + 16, y - 10, 6, color, 0.9);
  thickLine(x - 12, y + 14, x + 12, y + 12, 5, color, 0.7);
}

// A group of parallel claw slashes.
function clawSlashes(x: number, y: number, count: number, length: number, lean: number): void {
  for (let i = 0; i < count; i++) {
    thickLine(x + i * 26, y, x + i * 26 + lean, y + length, 9, C.scratch);
  }
}

// ---------------------------------------------------------------- room
fillRect(0, 0, W, 706, C.wall);
fillRect(0, 706, W, H - 706, C.floor);
// floorboards
for (let x = -80; x < W; x += 150) thickLine(x, 706, x - 60, H, 5, C.floorDark, 0.7);
thickLine(0, 800, W, 800, 4, C.floorDark, 0.45);
thickLine(0, 920, W, 920, 4, C.floorDark, 0.45);
// skirting board
fillRect(0, 672, W, 36, C.skirting);
fillRect(0, 672, W, 6, C.wallShade);

// window on the left wall
fillRoundRect(38, 56, 230, 280, 10, C.wood);
fillRect(58, 76, 190, 240, C.sky);
fillCircle(110, 140, 34, C.gold);
fillEllipse(180, 130, 52, 24, C.white);
fillEllipse(215, 145, 40, 20, C.white);
fillPolygon([[58, 316], [140, 240], [205, 316]], C.leaf);
fillPolygon([[150, 316], [215, 255], [248, 316]], [74, 128, 78]);
fillRect(146, 76, 12, 240, C.wood);
fillRect(58, 188, 190, 12, C.wood);

// a picture frame above the sofa, hanging crooked — something bumped it
fillPolygon([[560, 84], [830, 118], [812, 268], [542, 234]], C.wood);
fillPolygon([[584, 106], [806, 136], [792, 244], [568, 214]], [252, 240, 214]);
fillCircle(660, 160, 30, C.gold);
fillPolygon([[572, 212], [660, 150], [740, 220]], C.leaf);
fillPolygon([[680, 222], [750, 168], [790, 228]], [74, 128, 78]);

// rug
fillEllipse(545, 905, 475, 112, C.rug);
fillEllipse(545, 905, 420, 92, C.rugRing);
fillEllipse(545, 905, 368, 74, C.rug);

// soft shadows
fillEllipse(665, 852, 360, 42, C.black, 0.18);
fillEllipse(185, 918, 150, 30, C.black, 0.2);

// ---------------------------------------------------------------- sofa
// backrest
fillRoundRect(348, 322, 642, 300, 46, C.sofaDark);
// back cushions
fillRoundRect(452, 352, 208, 238, 34, C.cushion);
fillRoundRect(682, 352, 208, 238, 34, C.cushion);
fillRoundRect(452, 352, 208, 60, 30, C.sofaLight);
fillRoundRect(682, 352, 208, 60, 30, C.sofaLight);
// base
fillRoundRect(348, 600, 642, 232, 30, C.sofa);
// seat cushions
fillRoundRect(448, 578, 214, 128, 26, C.sofaLight);
fillRoundRect(680, 578, 214, 128, 26, C.sofaLight);
// arms
fillRoundRect(322, 440, 128, 392, 44, C.sofa);
fillRoundRect(884, 440, 128, 392, 44, C.sofa);
fillEllipse(386, 462, 58, 34, C.sofaLight);
fillEllipse(948, 462, 58, 34, C.sofaLight);
// little wooden feet
fillRect(372, 828, 34, 34, C.wood);
fillRect(928, 828, 34, 34, C.wood);

// the evidence -----------------------------------------------------------
// a clear cat-shaped dent pressed into the right seat cushion
fillEllipse(788, 648, 88, 42, C.dent, 0.85); // curled body
fillCircle(716, 626, 34, C.dent, 0.85); // head
fillPolygon([[694, 606], [700, 582], [716, 600]], C.dent); // ear
fillPolygon([[722, 600], [740, 584], [742, 610]], C.dent); // ear
thickArc(800, 648, 96, 46, -30, 150, 16, C.dent, 0.7); // tail curve
fillEllipse(788, 640, 60, 26, C.sofaDark, 0.8);

// claw scratches on the left arm, the right arm and a seat cushion
clawSlashes(348, 540, 4, 130, -34);
clawSlashes(916, 560, 3, 110, 30);
clawSlashes(492, 606, 4, 74, -26);
clawSlashes(716, 388, 3, 84, 24);

// a toppled cushion on the floor in front of the sofa
fillPolygon([[612, 826], [852, 790], [892, 918], [650, 962]], C.cushion);
fillPolygon([[636, 840], [836, 808], [866, 904], [668, 940]], C.sofaLight);
clawSlashes(690, 846, 4, 66, 30);

// stuffing escaping from a torn seam on the left arm
fillCircle(338, 716, 26, C.stuffing);
fillCircle(366, 736, 30, C.stuffing);
fillCircle(330, 752, 22, C.stuffing);
thickLine(360, 730, 318, 790, 5, C.stuffing);
thickLine(372, 744, 350, 806, 5, C.stuffing);
// and from the toppled cushion
fillCircle(872, 902, 24, C.stuffing);
fillCircle(896, 926, 18, C.stuffing);
thickLine(866, 910, 838, 958, 5, C.stuffing);

// shed fur everywhere it should not be
furTuft(540, 640, C.catCream);
furTuft(820, 600, C.cat);
furTuft(500, 430, C.cat);
furTuft(770, 470, C.catCream);
furTuft(410, 880, C.cat);
furTuft(960, 860, C.catCream);
furTuft(600, 790, C.cat);
furTuft(110, 962, C.catCream);

// a torn seam slit under the stuffing on the left arm, threads dangling
thickLine(326, 700, 382, 764, 10, C.dent);
thickLine(356, 756, 340, 792, 5, C.scratch);
thickLine(340, 792, 362, 812, 5, C.scratch);
thickLine(378, 772, 372, 806, 5, C.scratch);
thickLine(372, 806, 392, 820, 5, C.scratch);

// dusty paw prints trailing from the sofa straight to the cat's feet
function pawPrint(x: number, y: number, angle: number): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const place = (dx: number, dy: number, r: number) =>
    fillCircle(x + dx * cos - dy * sin, y + dx * sin + dy * cos, r, C.scratch, 0.75);
  place(0, 8, 13); // pad
  place(-17, -8, 7);
  place(-6, -15, 7);
  place(6, -15, 7);
  place(17, -8, 7);
}
pawPrint(470, 896, -0.5);
pawPrint(402, 930, -0.35);
pawPrint(336, 902, -0.55);
pawPrint(560, 852, -0.45);
// one last tuft of orange fur still stuck to the armrest
furTuft(398, 452, C.cat);
furTuft(936, 448, C.catCream);

// ---------------------------------------------------------------- the cat
// tail curled neatly around the front — very well behaved
thickArc(185, 828, 148, 78, 8, 168, 44, C.cat);
thickArc(185, 828, 148, 78, 30, 62, 46, C.catDark);
thickArc(185, 828, 148, 78, 96, 124, 46, C.catDark);
fillEllipse(322, 868, 34, 26, C.catCream);

// haunches and body, sitting upright
fillEllipse(92, 812, 62, 96, C.cat);
fillEllipse(278, 812, 62, 96, C.cat);
fillEllipse(185, 716, 128, 190, C.cat);
fillEllipse(185, 752, 78, 128, C.catCream);
// tabby stripes on the body sides
thickLine(78, 660, 116, 676, 13, C.catDark);
thickLine(74, 716, 112, 728, 13, C.catDark);
thickLine(292, 660, 254, 676, 13, C.catDark);
thickLine(296, 716, 258, 728, 13, C.catDark);

// front legs straight down, paws together like a statue of virtue
fillRoundRect(138, 742, 42, 150, 20, C.cat);
fillRoundRect(190, 742, 42, 150, 20, C.cat);
fillEllipse(159, 900, 34, 24, C.catCream);
fillEllipse(211, 900, 34, 24, C.catCream);
thickLine(150, 888, 150, 908, 5, C.catDark);
thickLine(202, 888, 202, 908, 5, C.catDark);
thickLine(185, 760, 185, 884, 6, C.catDark, 0.6);

// tail brought round the side and curled neatly in front, tip by the paws
thickLine(296, 752, 340, 816, 42, C.cat);
thickLine(340, 816, 328, 884, 42, C.cat);
thickLine(328, 884, 262, 916, 42, C.cat);
thickLine(303, 794, 333, 774, 13, C.catDark);
thickLine(316, 846, 352, 854, 13, C.catDark);
thickLine(277, 888, 293, 922, 12, C.catDark);

// ears up, alert and blameless
fillPolygon([[92, 420], [104, 292], [176, 372]], C.cat);
fillPolygon([[278, 420], [266, 292], [194, 372]], C.cat);
fillPolygon([[112, 398], [120, 326], [158, 374]], C.pink);
fillPolygon([[258, 398], [250, 326], [212, 374]], C.pink);

// head
fillCircle(185, 472, 118, C.cat);
fillEllipse(185, 522, 72, 54, C.catCream);
// forehead stripes
thickLine(150, 368, 156, 404, 11, C.catDark);
thickLine(185, 360, 185, 398, 11, C.catDark);
thickLine(220, 368, 214, 404, 11, C.catDark);
// cheek stripes
thickLine(76, 492, 112, 500, 10, C.catDark);
thickLine(294, 492, 258, 500, 10, C.catDark);

// big round innocent eyes, looking up and away from the sofa (which is
// on the right, so the gaze drifts firmly to the upper left)
fillEllipse(138, 464, 34, 40, C.white);
fillEllipse(232, 464, 34, 40, C.white);
fillCircle(126, 446, 19, C.black);
fillCircle(220, 446, 19, C.black);
fillCircle(133, 438, 7, C.white);
fillCircle(227, 438, 7, C.white);
fillCircle(119, 454, 4, C.white);
fillCircle(213, 454, 4, C.white);
// raised innocent brows
thickArc(138, 430, 38, 30, 205, 335, 8, C.catDark);
thickArc(232, 430, 38, 30, 205, 335, 8, C.catDark);

// tiny nose and a small round "who, me?" mouth
fillPolygon([[172, 512], [198, 512], [185, 528]], C.pink);
fillEllipse(185, 548, 13, 16, C.black);
fillEllipse(185, 548, 8, 11, [120, 60, 60]);
// blush
fillEllipse(104, 524, 24, 14, C.pink, 0.55);
fillEllipse(266, 524, 24, 14, C.pink, 0.55);
// whiskers
thickLine(96, 512, 26, 492, 6, C.white);
thickLine(96, 532, 24, 534, 6, C.white);
thickLine(100, 550, 40, 576, 6, C.white);
thickLine(274, 512, 344, 492, 6, C.white);
thickLine(274, 532, 346, 534, 6, C.white);
thickLine(270, 550, 330, 576, 6, C.white);

// a halo, because of course
ellipseRing(185, 268, 78, 24, 13, C.gold);
sparkle(66, 300, 22, C.gold);
sparkle(312, 322, 18, C.gold);
sparkle(292, 228, 14, C.gold);

// ---------------------------------------------------------------- PNG out
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // color type: RGB
ihdr[10] = 0; // compression
ihdr[11] = 0; // filter
ihdr[12] = 0; // interlace

const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 3)] = 0; // filter byte: none
  Buffer.from(pixels.buffer, y * W * 3, W * 3).copy(raw, y * (1 + W * 3) + 1);
}

const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
