/**
 * Builds every app icon from the Fieldwork mark (src/components/shared/logo.tsx): a route
 * between two stops, ink on a mint tile. Run after changing the mark:
 *
 *   node scripts/generate-icons.mjs
 *
 * Writes (Next file conventions pick these up; no metadata needed):
 *   src/app/icon.svg              browser tab, scalable
 *   src/app/favicon.ico           16/32/48 for older browsers and Vercel's project icon
 *   src/app/apple-icon.png        180, full-bleed square (iOS rounds it)
 *   public/icons/icon-192.png     PWA, rounded tile
 *   public/icons/icon-512.png     PWA, rounded tile
 *   public/icons/icon-maskable-512.png  PWA maskable: full bleed, mark inside the safe zone
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MINT = "#74e0bc"; // --primary
const INK = "#0b1a15"; // --primary-foreground

/** The mark on a tile. `radius` and `glyph` are fractions of the tile size (logo.tsx uses 0.28 and 0.56). */
function tile({ radius = 0.28, glyph = 0.56 } = {}) {
  const s = 512;
  const g = s * glyph;
  const o = (s - g) / 2;
  const k = g / 24;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" rx="${s * radius}" fill="${MINT}"/>
  <g transform="translate(${o} ${o}) scale(${k})" fill="none" stroke="${INK}" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="6" cy="19" r="2.5"/>
    <path d="M8.5 19h8a3.5 3.5 0 0 0 0-7h-9a3.5 3.5 0 0 1 0-7H16"/>
    <circle cx="18" cy="5" r="2.5"/>
  </g>
</svg>
`;
}

const png = (svg, size) => sharp(Buffer.from(svg), { density: 384 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

/** ICO container holding PNG images (supported by every browser since IE Vista era). */
function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    header.writeUInt8(size >= 256 ? 0 : size, e);
    header.writeUInt8(size >= 256 ? 0 : size, e + 1);
    header.writeUInt8(0, e + 2);
    header.writeUInt8(0, e + 3);
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(data.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((i) => i.data)]);
}

const rounded = tile();
const square = tile({ radius: 0 });
// Maskable: launchers crop to a circle of 80% diameter, so keep the mark well inside it.
const maskable = tile({ radius: 0, glyph: 0.44 });

await mkdir(path.join(root, "public/icons"), { recursive: true });
const out = (p, data) => writeFile(path.join(root, p), data).then(() => console.log("wrote", p));

await out("src/app/icon.svg", rounded);
await out("src/app/favicon.ico", ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(rounded, size) })))));
await out("src/app/apple-icon.png", await png(square, 180));
await out("public/icons/icon-192.png", await png(rounded, 192));
await out("public/icons/icon-512.png", await png(rounded, 512));
await out("public/icons/icon-maskable-512.png", await png(maskable, 512));
