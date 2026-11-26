/**
 * generate-icons.js
 * Pure Node.js (zero dependencies) PNG icon generator for Gaming Studio Manager.
 * Run: node generate-icons.js
 */
const fs   = require('fs');
const path = require('path');
const zlib = require('zlib');

const sizes = [72, 96, 128, 144, 152, 192, 384, 512];
const dir   = path.join(__dirname, 'icons');
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

// Precompute CRC32 table
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(tag, data) {
  const tagBuf = Buffer.from(tag, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([tagBuf, data])), 0);
  return Buffer.concat([lenBuf, tagBuf, data, crcBuf]);
}

function encodePNG(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA

  const stride = size * 4;
  const raw = Buffer.alloc(size * (stride + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = cx;
  const rx = size * 0.22;
  const boxHalf = size / 2 - rx;
  const rOuter = size * 0.30;
  const rInner = size * 0.09;
  const halfSw = size * 0.0225;
  const p1 = size * 0.19, p2 = size * 0.40, p3 = size * 0.60, p4 = size * 0.81;

  for (let y = 0; y < size; y++) {
    const ty = y / Math.max(1, size - 1);
    for (let x = 0; x < size; x++) {
      const t = (x / Math.max(1, size - 1) + ty) * 0.5;
      const dx = Math.max(Math.abs(x - cx) - boxHalf, 0);
      const dy = Math.max(Math.abs(y - cy) - boxHalf, 0);
      const alpha = Math.max(0, Math.min(1, 0.5 - (Math.hypot(dx, dy) - rx)));
      if (alpha <= 0) continue;

      const dCenter = Math.hypot(x - cx, y - cy);
      let cov = Math.max(
        Math.max(0, Math.min(1, 0.5 - (Math.abs(dCenter - rOuter) - halfSw))),
        Math.max(0, Math.min(1, 0.5 - (dCenter - rInner)))
      );
      if (x >= p1 - halfSw && x <= p2 + halfSw) cov = Math.max(cov, Math.max(0, Math.min(1, 0.5 - Math.max(Math.abs(y - cy) - halfSw, p1 - x, x - p2))));
      if (x >= p3 - halfSw && x <= p4 + halfSw) cov = Math.max(cov, Math.max(0, Math.min(1, 0.5 - Math.max(Math.abs(y - cy) - halfSw, p3 - x, x - p4))));
      if (y >= p1 - halfSw && y <= p2 + halfSw) cov = Math.max(cov, Math.max(0, Math.min(1, 0.5 - Math.max(Math.abs(x - cx) - halfSw, p1 - y, y - p2))));
      if (y >= p3 - halfSw && y <= p4 + halfSw) cov = Math.max(cov, Math.max(0, Math.min(1, 0.5 - Math.max(Math.abs(x - cx) - halfSw, p3 - y, y - p4))));

      const bgR = 108 + (224 - 108) * t;
      const bgG = 99  + (64  - 99)  * t;
      const bgB = 255 + (251 - 255) * t;
      const idx = (y * size + x) * 4;
      buf[idx]     = Math.round(bgR * (1 - cov) + 255 * cov);
      buf[idx + 1] = Math.round(bgG * (1 - cov) + 255 * cov);
      buf[idx + 2] = Math.round(bgB * (1 - cov) + 255 * cov);
      buf[idx + 3] = Math.round(alpha * 255);
    }
  }
  return encodePNG(size, buf);
}

sizes.forEach(size => {
  const out = path.join(dir, `icon-${size}.png`);
  fs.writeFileSync(out, renderIcon(size));
  console.log(`Generated ${out}`);
});
