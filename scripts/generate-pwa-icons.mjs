import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// 零外部相依 PNG 編碼器：產出符合 iOS Safari 與 Android Chrome 規範的實體 PNG 圖示
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter none
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderBrandIcon(size, { maskable = false } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  // Maskable 圖示保留安全邊距（中央 76% 繪製主標誌，四周滿版深綠底色）
  const scale = maskable ? 0.76 : 0.96;
  const offset = (1 - scale) / 2;

  const bgR = 0x1f, bgG = 0x60, bgB = 0x4e;       // #1f604e 深玉綠
  const sunR = 0xe8, sunG = 0xa9, sunB = 0x64;    // #e8a964 晨曦暖金
  const pageR = 0xf8, pageG = 0xf8, pageB = 0xf3; // #f8f8f3 溫潤宣紙白

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const idx = (py * size + px) * 4;
      let r = bgR, g = bgG, b = bgB;

      // 轉換至歸一化座標 [0, 1]（含安全區縮放）
      const nx = (px / size - offset) / scale;
      const ny = (py / size - offset) / scale;

      // 1. 暖陽圓形（中上方）
      const dxSun = nx - 0.5;
      const dySun = ny - 0.33;
      if (dxSun * dxSun + dySun * dySun <= 0.125 * 0.125) {
        r = sunR; g = sunG; b = sunB;
      }

      // 2. 展開的聖經書頁（左右雙翼）
      if (ny >= 0.40 && ny <= 0.78) {
        // 左頁
        if (nx >= 0.18 && nx <= 0.475) {
          const t = (nx - 0.18) / (0.475 - 0.18);
          const topY = 0.41 + 0.10 * t * t;
          const botY = 0.67 + 0.09 * t;
          if (ny >= topY && ny <= botY) {
            r = pageR; g = pageG; b = pageB;
            // 書頁摺線
            const line1 = topY + (botY - topY) * 0.36;
            const line2 = topY + (botY - topY) * 0.66;
            if (
              nx >= 0.24 &&
              nx <= 0.43 &&
              (Math.abs(ny - line1) < 0.014 || Math.abs(ny - line2) < 0.012)
            ) {
              r = bgR; g = bgG; b = bgB;
            }
          }
        }
        // 右頁
        if (nx >= 0.525 && nx <= 0.82) {
          const t = (0.82 - nx) / (0.82 - 0.525);
          const topY = 0.41 + 0.10 * t * t;
          const botY = 0.67 + 0.09 * t;
          if (ny >= topY && ny <= botY) {
            r = pageR; g = pageG; b = pageB;
            const line1 = topY + (botY - topY) * 0.36;
            const line2 = topY + (botY - topY) * 0.66;
            if (
              nx >= 0.57 &&
              nx <= 0.76 &&
              (Math.abs(ny - line1) < 0.014 || Math.abs(ny - line2) < 0.012)
            ) {
              r = bgR; g = bgG; b = bgB;
            }
          }
        }
      }

      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = 255;
    }
  }
  return encodePng(size, size, rgba);
}

const outDir = path.join(process.cwd(), 'public');
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), renderBrandIcon(180));
fs.writeFileSync(path.join(outDir, 'pwa-192x192.png'), renderBrandIcon(192));
fs.writeFileSync(path.join(outDir, 'pwa-512x512.png'), renderBrandIcon(512));
fs.writeFileSync(
  path.join(outDir, 'pwa-maskable-512x512.png'),
  renderBrandIcon(512, { maskable: true })
);

console.log('✅ 已生成 PWA 實體 PNG 圖示：apple-touch-icon.png (180), pwa-192x192.png, pwa-512x512.png, pwa-maskable-512x512.png');
