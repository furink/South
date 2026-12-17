#!/usr/bin/env node
/**
 * Gera os ativos oficiais da identidade visual do South (Conceito A) em build/:
 * - build/icon.svg (vetor mestre completo)
 * - build/icon-tray.svg (variante simplificada para 16px)
 * - build/icon.png (512x512) e build/icons/256x256.png (256x256)
 * - build/tray-icon.png (32x32) e build/tray-icon-16.png (16x16)
 * - build/icon.ico (multi-resolução: 16, 24, 32, 48, 64, 128, 256)
 * - build/icon.icns (macOS: ic07 128x128, ic08 256x256, ic09 512x512)
 */

import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const buildDir = path.join(rootDir, 'build');
const iconsSubDir = path.join(buildDir, 'icons');

fs.mkdirSync(iconsSubDir, { recursive: true });

const FULL_SVG = `<svg width="512" height="512" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="south-body" x1="16" y1="6" x2="48" y2="46" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#0047BB" />
      <stop offset="55%" stop-color="#2563EB" />
      <stop offset="100%" stop-color="#4D8EFF" />
    </linearGradient>
    <linearGradient id="south-left" x1="14" y1="36" x2="32" y2="60" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#38BDF8" />
      <stop offset="100%" stop-color="#7DF9FF" />
    </linearGradient>
    <linearGradient id="south-right" x1="32" y1="42" x2="50" y2="58" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#67E8F9" />
      <stop offset="100%" stop-color="#22D3EE" />
    </linearGradient>
    <clipPath id="south-diamond">
      <path d="M32 4C33.4 4 34.5 4.8 35.3 6.1L52.8 30.8C53.6 31.9 53.6 33.3 52.9 34.4L32 60L11.1 34.4C10.4 33.3 10.4 31.9 11.2 30.8L28.7 6.1C29.5 4.8 30.6 4 32 4Z" />
    </clipPath>
  </defs>
  <g clip-path="url(#south-diamond)">
    <path d="M10 4H54V46L32 49L10 46V4Z" fill="url(#south-body)" />
    <path d="M10 34L32 45.5V61L10 34Z" fill="url(#south-left)" />
    <path d="M54 34L32 45.5V61L54 34Z" fill="url(#south-right)" />
    <path d="M31.2 45.5L32 45.1L32.8 45.5L32 60L31.2 45.5Z" fill="#E0F7FF" opacity="0.85" />
    <path d="M10 24.5C17 29.8 24.2 32.3 32 32.3C39.8 32.3 47 29.8 54 24.5" stroke="#0B1220" stroke-width="2.8" stroke-linecap="round" />
    <path d="M10 23.1C17 28.4 24.2 30.9 32 30.9C39.8 30.9 47 28.4 54 23.1" stroke="#E2E8F0" stroke-opacity="0.65" stroke-width="0.9" stroke-linecap="round" />
    <path d="M10 31.2C17 36.5 24.2 39 32 39C39.8 39 47 36.5 54 31.2" stroke="#0B1220" stroke-width="2.8" stroke-linecap="round" />
    <path d="M10 29.8C17 35.1 24.2 37.6 32 37.6C39.8 37.6 47 35.1 54 29.8" stroke="#E2E8F0" stroke-opacity="0.65" stroke-width="0.9" stroke-linecap="round" />
    <path d="M13 17.5C19 22 25.3 24.1 32 24.1C38.7 24.1 45 22 51 17.5" stroke="#DBEAFE" stroke-opacity="0.55" stroke-width="1.1" stroke-linecap="round" />
  </g>
</svg>
`;

const TRAY_SVG = `<svg width="16" height="16" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="south-tray-body" x1="16" y1="6" x2="48" y2="46" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#0047BB" />
      <stop offset="100%" stop-color="#4D8EFF" />
    </linearGradient>
    <linearGradient id="south-tray-south" x1="20" y1="36" x2="44" y2="60" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#38BDF8" />
      <stop offset="100%" stop-color="#7DF9FF" />
    </linearGradient>
    <clipPath id="south-tray-diamond">
      <path d="M32 3L55 32L32 61L9 32L32 3Z" />
    </clipPath>
  </defs>
  <g clip-path="url(#south-tray-diamond)">
    <path d="M8 2H56V46L32 50L8 46V2Z" fill="url(#south-tray-body)" />
    <path d="M8 34L32 45.5L56 34L32 62L8 34Z" fill="url(#south-tray-south)" />
    <path d="M9 26C16.5 31.2 24 33.8 32 33.8C40 33.8 47.5 31.2 55 26" stroke="#0B1220" stroke-width="4.2" stroke-linecap="round" />
    <path d="M9 34.5C16.5 39.7 24 42.3 32 42.3C40 42.3 47.5 39.7 55 34.5" stroke="#0B1220" stroke-width="4.2" stroke-linecap="round" />
  </g>
</svg>
`;

function clampByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function mixColor(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

function insideDiamond(nx, ny, simplified) {
  // Coordenadas normalizadas em [-1, 1], losango alongado fiel ao Conceito A
  const rx = simplified ? 0.72 : 0.64;
  const topY = -0.88;
  const midY = 0.02;
  const botY = 0.90;

  if (ny < topY || ny > botY) return false;

  const ax = Math.abs(nx);
  if (ny <= midY) {
    const t = (ny - topY) / (midY - topY);
    return ax <= rx * t;
  }

  const t = (botY - ny) / (botY - midY);
  return ax <= rx * t;
}

function sampleIconPixel(nx, ny, simplified) {
  if (!insideDiamond(nx, ny, simplified)) {
    return [0, 0, 0, 0];
  }

  // Curvatura parabólica dos anéis de banco de dados (efeito 3D em perspectiva)
  const curveOffset = (1 - nx * nx) * 0.24;
  const curvedY = ny - curveOffset;

  // Divisão entre corpo azul royal (topo/anéis) e ponta Sul ciano
  const southThreshold = 0.17;
  if (curvedY > southThreshold) {
    const southT = (ny - 0.17) / 0.73;
    if (nx < 0) {
      const c = mixColor([56, 189, 248], [125, 249, 255], southT);
      return [c[0], c[1], c[2], 255];
    }
    const c = mixColor([103, 232, 249], [34, 211, 238], southT * 0.7);
    if (Math.abs(nx) < 0.025) {
      const ridge = mixColor(c, [224, 247, 255], 0.7);
      return [ridge[0], ridge[1], ridge[2], 255];
    }
    return [c[0], c[1], c[2], 255];
  }

  // Cortes escuros entre camadas de banco de dados
  const ringGap = simplified ? 0.052 : 0.04;
  const ring1Center = simplified ? -0.19 : -0.17;
  const ring2Center = simplified ? 0.01 : 0.0;

  const d1 = Math.abs(curvedY - ring1Center);
  const d2 = Math.abs(curvedY - ring2Center);

  if (d1 < ringGap || d2 < ringGap) {
    return [11, 18, 32, 240];
  }

  // Filete claro de brilho metálico nas bordas dos anéis (variante completa)
  if (!simplified) {
    const highlightDist1 = curvedY - (ring1Center - ringGap);
    const highlightDist2 = curvedY - (ring2Center - ringGap);
    if (
      (highlightDist1 < 0 && highlightDist1 > -0.022) ||
      (highlightDist2 < 0 && highlightDist2 > -0.022)
    ) {
      return [226, 238, 255, 255];
    }
  }

  // Gradiente azul royal do corpo principal
  const gradT = (ny + 0.88) / 1.15 + (nx + 0.64) * 0.15;
  const body = mixColor([0, 71, 187], [77, 142, 255], gradT * 0.85);
  return [body[0], body[1], body[2], 255];
}

function renderRgba(size, simplified) {
  const buffer = Buffer.alloc(size * size * 4);
  const samples = 4; // 4x4 supersampling para bordas suaves
  const invSamples = 1 / (samples * samples);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let rAcc = 0;
      let gAcc = 0;
      let bAcc = 0;
      let aAcc = 0;

      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const px = (x + (sx + 0.5) / samples) / size;
          const py = (y + (sy + 0.5) / samples) / size;
          const nx = px * 2 - 1;
          const ny = py * 2 - 1;
          const [r, g, b, a] = sampleIconPixel(nx, ny, simplified);
          const alphaNorm = a / 255;
          rAcc += r * alphaNorm;
          gAcc += g * alphaNorm;
          bAcc += b * alphaNorm;
          aAcc += alphaNorm;
        }
      }

      const avgAlpha = aAcc * invSamples;
      const idx = (y * size + x) * 4;
      if (avgAlpha > 0) {
        buffer[idx] = clampByte(rAcc / aAcc);
        buffer[idx + 1] = clampByte(gAcc / aAcc);
        buffer[idx + 2] = clampByte(bAcc / aAcc);
        buffer[idx + 3] = clampByte(avgAlpha * 255);
      } else {
        buffer[idx] = 0;
        buffer[idx + 1] = 0;
        buffer[idx + 2] = 0;
        buffer[idx + 3] = 0;
      }
    }
  }
  return buffer;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // Filter type 0 (None)
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function encodeIco(entries) {
  // Cada entrada usa PNG embutido (suportado nativamente desde Windows Vista e pelo electron-builder)
  const count = entries.length;
  const headerSize = 6;
  const dirEntrySize = 16;
  let offset = headerSize + count * dirEntrySize;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Type: 1 = ICO
  header.writeUInt16LE(count, 4);

  const dirBuffers = [];
  const dataBuffers = [];

  for (const { size, png } of entries) {
    const dir = Buffer.alloc(dirEntrySize);
    dir[0] = size >= 256 ? 0 : size;
    dir[1] = size >= 256 ? 0 : size;
    dir[2] = 0; // Palette
    dir[3] = 0; // Reserved
    dir.writeUInt16LE(1, 4); // Color planes
    dir.writeUInt16LE(32, 6); // Bits per pixel
    dir.writeUInt32LE(png.length, 8);
    dir.writeUInt32LE(offset, 12);

    dirBuffers.push(dir);
    dataBuffers.push(png);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirBuffers, ...dataBuffers]);
}

function encodeIcns(chunks) {
  const chunkBuffers = chunks.map(({ type, png }) => {
    const header = Buffer.alloc(8);
    header.write(type, 0, 4, 'ascii');
    header.writeUInt32BE(8 + png.length, 4);
    return Buffer.concat([header, png]);
  });

  const totalSize = 8 + chunkBuffers.reduce((acc, buf) => acc + buf.length, 0);
  const rootHeader = Buffer.alloc(8);
  rootHeader.write('icns', 0, 4, 'ascii');
  rootHeader.writeUInt32BE(totalSize, 4);

  return Buffer.concat([rootHeader, ...chunkBuffers]);
}

// 1. Vetores SVG
fs.writeFileSync(path.join(buildDir, 'icon.svg'), FULL_SVG, 'utf-8');
fs.writeFileSync(path.join(buildDir, 'icon-tray.svg'), TRAY_SVG, 'utf-8');

// 2. PNGs individuais
const png16Tray = encodePng(16, 16, renderRgba(16, true));
const png24 = encodePng(24, 24, renderRgba(24, false));
const png32Tray = encodePng(32, 32, renderRgba(32, true));
const png32 = encodePng(32, 32, renderRgba(32, false));
const png48 = encodePng(48, 48, renderRgba(48, false));
const png64 = encodePng(64, 64, renderRgba(64, false));
const png128 = encodePng(128, 128, renderRgba(128, false));
const png256 = encodePng(256, 256, renderRgba(256, false));
const png512 = encodePng(512, 512, renderRgba(512, false));

fs.writeFileSync(path.join(buildDir, 'icon.png'), png512);
fs.writeFileSync(path.join(iconsSubDir, '256x256.png'), png256);
fs.writeFileSync(path.join(buildDir, 'tray-icon.png'), png32Tray);
fs.writeFileSync(path.join(buildDir, 'tray-icon-16.png'), png16Tray);

// 3. Windows .ico multi-resolução (16..256)
const icoBuffer = encodeIco([
  { size: 16, png: png16Tray },
  { size: 24, png: png24 },
  { size: 32, png: png32 },
  { size: 48, png: png48 },
  { size: 64, png: png64 },
  { size: 128, png: png128 },
  { size: 256, png: png256 },
]);
fs.writeFileSync(path.join(buildDir, 'icon.ico'), icoBuffer);

// 4. macOS .icns (128, 256, 512 PNG-wrapped)
const icnsBuffer = encodeIcns([
  { type: 'ic07', png: png128 },
  { type: 'ic08', png: png256 },
  { type: 'ic09', png: png512 },
]);
fs.writeFileSync(path.join(buildDir, 'icon.icns'), icnsBuffer);

console.log('Ícones gerados com sucesso em build/: icon.svg, icon-tray.svg, icon.png, icons/256x256.png, tray-icon.png, tray-icon-16.png, icon.ico, icon.icns');
