"use strict";

const crypto = require("node:crypto");
const zlib = require("node:zlib");

// Precomputed SHA-256 and perceptual hashes (dHash 9x8, aHash 8x8) for all
// limited, event, arena, and milestone covers in covers/.
const PROTECTED_COVERS = [
  {
    file: "bua-tiec-ma-mi.webp",
    sha256: "6440ecd3afba1bab16559e97675d7fad6745e983bfdd580b2c28610f05b991da",
    dhash: "01038303070c1e9d",
    ahash: "02060e1e7c7f3d00",
  },
  {
    file: "chinh-phuc-bau-troi.webp",
    sha256: "f26701f625848be1b774ad86669eb4779f033221e23cf2049bbe8d2505d0404b",
    dhash: "7a9ac5d4c42a8a6a",
    ahash: "01010291fffffff7",
  },
  {
    file: "khu-rung-tri-thuc.webp",
    sha256: "792b67c480c8bd311097fa30f1a90573cea33190d7dee7bd2c2cb66c30c9d24b",
    dhash: "7a7bb7bf77673b3c",
    ahash: "c0f0fcfef8f8f460",
  },
  {
    file: "ky-nguyen-hoang-kim.webp",
    sha256: "7f8c7c96133e9b847a306a7598f521167dae9fefce22453fd3e7c171368e8288",
    dhash: "fd737afde7f57d3d",
    ahash: "e0e4f8e0c0f0f870",
  },
  {
    file: "mua-anh-dao-no.webp",
    sha256: "d8346aaa824d1b20c6d32cf0bb68f4fcbb8a4dc868c3ec49a0434b9ac62ee55e",
    dhash: "9cf3753ffb7e7c35",
    ahash: "a0f4f8f8e0f0f060",
  },
  {
    file: "pha-le-hoang-gia.webp",
    sha256: "84822eedb3682c30ee9783260b34271fa62330d28006a68df3fbed1b558b0a9b",
    dhash: "cce9e845c14c5c44",
    ahash: "80800b030f0bff5f",
  },
  {
    file: "phepmaumuadong.webp",
    sha256: "3794baced62712c565a027b782cdd1e7222703a03458faaae446d375c9d1cd5a",
    dhash: "59c86673c347b551",
    ahash: "00000deedefefa7f",
  },
  {
    file: "streak-faceted-obsidian.svg",
    sha256: "0b1394865e78f6215146e063181d6d1967de228394577040a937549cfb03b5a5",
    dhash: null,
    ahash: null,
  },
  {
    file: "streak-faceted-platinum.svg",
    sha256: "3987437d4b18a1f38209110cb698f25540a6a881e1686b8ca4f37522b58df344",
    dhash: null,
    ahash: null,
  },
  {
    file: "super-space-bg.webp",
    sha256: "b0d9e44b02cf72a7bd6b43ec273e5ba719256714257bc2186e7952d0d468e606",
    dhash: "d1e1e0e0e9723811",
    ahash: "02030181c2e1713f",
  },
  {
    file: "thao-nguyen-ky-bi.webp",
    sha256: "bec7ab107aa375e5c83b907f9c2bfea583645eb04369297c979e1358d7b30842",
    dhash: "7f27252d8f160e0c",
    ahash: "f07c7a22387c3c00",
  },
  {
    file: "thien-ha-huyen-ao.webp",
    sha256: "bfa5e35fca104a5c8b5edad090eaa6b72e1cd897b2ac341f303baea5495d0483",
    dhash: "b7b356e41d0d5a39",
    ahash: "000004d9fffe7732",
  },
  {
    file: "thung-lung-suong-thu.webp",
    sha256: "425525696af4c8b293599b3a58155498c644b27bd72d2f1953b43a2fddaa5f3c",
    dhash: "796e4f7fbd667579",
    ahash: "c0e0fefcf0c07040",
  },
  {
    file: "tinh-tu-sao-troi.webp",
    sha256: "19d6317fe817aa4c4c9d582b3a322de0e6dde8486e05ec10cbcee95becc12e81",
    dhash: "c2c5ed6df5fb7d1e",
    ahash: "000882f8f2f4f8fc",
  },
  {
    file: "ton-vinh-phai-dep.webp",
    sha256: "be4f09a686d897a85b6bc2eacb168e680196e140a12dc03e47333b98c1fb9a6b",
    dhash: "0d0b0f169e2e5e1e",
    ahash: "fffefefcf878f0f0",
  },
  {
    file: "vuong-quoc-mua-dong.webp",
    sha256: "1bd294ffa59f169837d38be5291e95ac3e2d524f094393f0b05a94e76ef08b58",
    dhash: "e6fbd76d7e3d1d37",
    ahash: "80c0f4c8f0fbff7e",
  },
  {
    file: "luu-thuy-lap-lanh.webp",
    sha256: "cb5076985b3fe94dd40fbd7c7e04a17fd4cc8f6d2523963e745e71638fa0ec64",
    dhash: "1b1eae7d593b6727",
    ahash: "ff7dfcfc7060cc4c",
  },
  {
    file: "studio_fern.webp",
    sha256: "4ed35a8122082b4e1f61e7950defc024da2eaa84683e7584f736f400427f16cc",
    dhash: "454585d543474eaf",
    ahash: "5f1f0f9fde1c7c00",
  },
  {
    file: "studio_latte.webp",
    sha256: "e92a1821904f6f170d2feae6bd3c4bb050a333a5af1a8bec9ac8e7cae217b5fb",
    dhash: "37373397a123c507",
    ahash: "7c7c7c3e020f9a08",
  },
  {
    file: "studio_moon.webp",
    sha256: "80791f5602934c48c48777b713677a7e43f4de004d639fae3d27aaf23276138b",
    dhash: "9838780b0e0a7878",
    ahash: "2161733f003f6301",
  },
];

const PROTECTED_SHA256_SET = new Set(PROTECTED_COVERS.map((c) => c.sha256));

function hammingHex64(a, b) {
  if (!a || !b || a.length !== 16 || b.length !== 16) return 64;
  let x = BigInt("0x" + a) ^ BigInt("0x" + b);
  let dist = 0;
  while (x > 0n) {
    dist += Number(x & 1n);
    x >>= 1n;
  }
  return dist;
}

function luma(r, g, b) {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function sampleBoxGray(gray, width, height, targetW, targetH) {
  const out = new Float64Array(targetW * targetH);
  for (let ty = 0; ty < targetH; ty++) {
    const y0 = (ty * height) / targetH;
    const y1 = ((ty + 1) * height) / targetH;
    const iy0 = Math.max(0, Math.floor(y0));
    const iy1 = Math.min(height - 1, Math.floor(y1 - 1e-6));
    for (let tx = 0; tx < targetW; tx++) {
      const x0 = (tx * width) / targetW;
      const x1 = ((tx + 1) * width) / targetW;
      const ix0 = Math.max(0, Math.floor(x0));
      const ix1 = Math.min(width - 1, Math.floor(x1 - 1e-6));
      let sum = 0;
      let count = 0;
      for (let y = iy0; y <= iy1; y++) {
        const row = y * width;
        for (let x = ix0; x <= ix1; x++) {
          sum += gray[row + x];
          count++;
        }
      }
      out[ty * targetW + tx] = count > 0 ? sum / count : 0;
    }
  }
  return out;
}

function computeHashesFromGray(gray, width, height) {
  if (!gray || width < 9 || height < 8) return null;
  const g9x8 = sampleBoxGray(gray, width, height, 9, 8);
  let dhash = 0n;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      dhash = (dhash << 1n) | (g9x8[y * 9 + x] > g9x8[y * 9 + x + 1] ? 1n : 0n);
    }
  }
  const g8x8 = sampleBoxGray(gray, width, height, 8, 8);
  let sum = 0;
  for (let i = 0; i < 64; i++) sum += g8x8[i];
  const mean = sum / 64;
  let ahash = 0n;
  for (let i = 0; i < 64; i++) {
    ahash = (ahash << 1n) | (g8x8[i] >= mean ? 1n : 0n);
  }
  return {
    dhash: dhash.toString(16).padStart(16, "0"),
    ahash: ahash.toString(16).padStart(16, "0"),
  };
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePngGrayscale(buf) {
  if (!buf || buf.length < 33) return null;
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < 8; i++) {
    if (buf[i] !== sig[i]) return null;
  }
  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let palette = null;
  const idatChunks = [];

  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString("ascii", pos + 4, pos + 8);
    const dataStart = pos + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > buf.length) break;
    if (type === "IHDR" && len >= 13) {
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8];
      colorType = buf[dataStart + 9];
      interlace = buf[dataStart + 12];
    } else if (type === "PLTE") {
      palette = buf.subarray(dataStart, dataEnd);
    } else if (type === "IDAT") {
      idatChunks.push(buf.subarray(dataStart, dataEnd));
    } else if (type === "IEND") {
      break;
    }
    pos = dataEnd + 4;
  }

  if (!width || !height || width > 8000 || height > 8000 || interlace !== 0) return null;
  if (bitDepth !== 8 && bitDepth !== 16) return null;

  const channelsMap = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const channels = channelsMap[colorType];
  if (!channels) return null;

  const bpp = (channels * bitDepth) / 8;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  if (raw.length < height * (stride + 1)) return null;

  const recon = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const rowIn = y * (stride + 1);
    const filter = raw[rowIn];
    const rowOut = y * stride;
    for (let i = 0; i < stride; i++) {
      const x = raw[rowIn + 1 + i];
      const a = i >= bpp ? recon[rowOut + i - bpp] : 0;
      const b = y > 0 ? recon[rowOut - stride + i] : 0;
      const c = y > 0 && i >= bpp ? recon[rowOut - stride + i - bpp] : 0;
      let val = x;
      if (filter === 1) val = (x + a) & 0xff;
      else if (filter === 2) val = (x + b) & 0xff;
      else if (filter === 3) val = (x + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) val = (x + paethPredictor(a, b, c)) & 0xff;
      recon[rowOut + i] = val;
    }
  }

  const gray = new Uint8Array(width * height);
  const step = bitDepth === 16 ? 2 : 1;
  for (let y = 0; y < height; y++) {
    const rowOut = y * stride;
    for (let x = 0; x < width; x++) {
      const p = rowOut + x * bpp;
      if (colorType === 0 || colorType === 4) {
        gray[y * width + x] = recon[p];
      } else if (colorType === 3) {
        const idx = recon[p] * 3;
        if (palette && idx + 2 < palette.length) {
          gray[y * width + x] = Math.round(luma(palette[idx], palette[idx + 1], palette[idx + 2]));
        } else {
          gray[y * width + x] = recon[p];
        }
      } else {
        const r = recon[p];
        const g = recon[p + step];
        const b = recon[p + step * 2];
        gray[y * width + x] = Math.round(luma(r, g, b));
      }
    }
  }
  return { width, height, gray };
}

// Baseline JPEG (SOF0) grayscale luminance decoder (Y channel only).
const ZIGZAG = [
  0, 1, 8, 16, 9, 2, 3, 10,
  17, 24, 32, 25, 18, 11, 4, 5,
  12, 19, 26, 33, 40, 48, 41, 34,
  27, 20, 13, 6, 7, 14, 21, 28,
  35, 42, 49, 56, 57, 50, 43, 36,
  29, 22, 15, 23, 30, 37, 44, 51,
  58, 59, 52, 45, 38, 31, 39, 46,
  53, 60, 61, 54, 47, 55, 62, 63,
];

function buildHuffmanTable(bits, vals) {
  const table = new Map();
  let code = 0;
  let k = 0;
  for (let len = 1; len <= 16; len++) {
    for (let i = 0; i < bits[len - 1]; i++) {
      table.set((len << 16) | code, vals[k++]);
      code++;
    }
    code <<= 1;
  }
  return table;
}

function idct8x8(block, out, outStride, outOffset) {
  const tmp = new Float64Array(64);
  const c1 = Math.cos(Math.PI / 16);
  const c2 = Math.cos((2 * Math.PI) / 16);
  const c3 = Math.cos((3 * Math.PI) / 16);
  const c5 = Math.cos((5 * Math.PI) / 16);
  const c6 = Math.cos((6 * Math.PI) / 16);
  const c7 = Math.cos((7 * Math.PI) / 16);
  const c4 = Math.SQRT1_2;

  for (let i = 0; i < 8; i++) {
    const s0 = block[i * 8 + 0] * c4;
    const s1 = block[i * 8 + 1];
    const s2 = block[i * 8 + 2];
    const s3 = block[i * 8 + 3];
    const s4 = block[i * 8 + 4] * c4;
    const s5 = block[i * 8 + 5];
    const s6 = block[i * 8 + 6];
    const s7 = block[i * 8 + 7];

    const a0 = s0 + s4;
    const a1 = s0 - s4;
    const a2 = s2 * c6 - s6 * c2;
    const a3 = s2 * c2 + s6 * c6;
    const b0 = a0 + a3;
    const b1 = a1 + a2;
    const b2 = a1 - a2;
    const b3 = a0 - a3;

    const o0 = s1 * c1 + s3 * c3 + s5 * c5 + s7 * c7;
    const o1 = s1 * c3 - s3 * c7 - s5 * c1 - s7 * c5;
    const o2 = s1 * c5 - s3 * c1 + s5 * c7 + s7 * c3;
    const o3 = s1 * c7 - s3 * c5 + s5 * c3 - s7 * c1;

    tmp[i * 8 + 0] = (b0 + o0) * 0.5;
    tmp[i * 8 + 7] = (b0 - o0) * 0.5;
    tmp[i * 8 + 1] = (b1 + o1) * 0.5;
    tmp[i * 8 + 6] = (b1 - o1) * 0.5;
    tmp[i * 8 + 2] = (b2 + o2) * 0.5;
    tmp[i * 8 + 5] = (b2 - o2) * 0.5;
    tmp[i * 8 + 3] = (b3 + o3) * 0.5;
    tmp[i * 8 + 4] = (b3 - o3) * 0.5;
  }

  for (let j = 0; j < 8; j++) {
    const s0 = tmp[0 * 8 + j] * c4;
    const s1 = tmp[1 * 8 + j];
    const s2 = tmp[2 * 8 + j];
    const s3 = tmp[3 * 8 + j];
    const s4 = tmp[4 * 8 + j] * c4;
    const s5 = tmp[5 * 8 + j];
    const s6 = tmp[6 * 8 + j];
    const s7 = tmp[7 * 8 + j];

    const a0 = s0 + s4;
    const a1 = s0 - s4;
    const a2 = s2 * c6 - s6 * c2;
    const a3 = s2 * c2 + s6 * c6;
    const b0 = a0 + a3;
    const b1 = a1 + a2;
    const b2 = a1 - a2;
    const b3 = a0 - a3;

    const o0 = s1 * c1 + s3 * c3 + s5 * c5 + s7 * c7;
    const o1 = s1 * c3 - s3 * c7 - s5 * c1 - s7 * c5;
    const o2 = s1 * c5 - s3 * c1 + s5 * c7 + s7 * c3;
    const o3 = s1 * c7 - s3 * c5 + s5 * c3 - s7 * c1;

    const clamp = (v) => {
      const n = Math.round(v * 0.5 + 128);
      return n < 0 ? 0 : n > 255 ? 255 : n;
    };
    out[outOffset + 0 * outStride + j] = clamp(b0 + o0);
    out[outOffset + 7 * outStride + j] = clamp(b0 - o0);
    out[outOffset + 1 * outStride + j] = clamp(b1 + o1);
    out[outOffset + 6 * outStride + j] = clamp(b1 - o1);
    out[outOffset + 2 * outStride + j] = clamp(b2 + o2);
    out[outOffset + 5 * outStride + j] = clamp(b2 - o2);
    out[outOffset + 3 * outStride + j] = clamp(b3 + o3);
    out[outOffset + 4 * outStride + j] = clamp(b3 - o3);
  }
}

function decodeJpegGrayscale(buf) {
  if (!buf || buf.length < 16 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let pos = 2;
  const quantTables = {};
  const huffTables = { 0: {}, 1: {} };
  let width = 0;
  let height = 0;
  let components = [];
  let maxH = 1;
  let maxV = 1;
  let restartInterval = 0;
  let scanData = null;
  let scanComps = [];

  while (pos < buf.length) {
    if (buf[pos] !== 0xff) {
      pos++;
      continue;
    }
    while (pos < buf.length && buf[pos] === 0xff) pos++;
    if (pos >= buf.length) break;
    const marker = buf[pos++];
    if (marker === 0xd9) break;
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (pos + 2 > buf.length) break;
    const segLen = buf.readUInt16BE(pos);
    const segStart = pos + 2;
    const segEnd = pos + segLen;
    if (segEnd > buf.length) break;

    if (marker === 0xdb) {
      let p = segStart;
      while (p < segEnd) {
        const pqTq = buf[p++];
        const prec = pqTq >> 4;
        const id = pqTq & 0x0f;
        const qt = new Int32Array(64);
        for (let i = 0; i < 64; i++) {
          qt[i] = prec ? buf.readUInt16BE(p + i * 2) : buf[p + i];
        }
        p += prec ? 128 : 64;
        quantTables[id] = qt;
      }
    } else if (marker === 0xc4) {
      let p = segStart;
      while (p < segEnd) {
        const tcTh = buf[p++];
        const tc = tcTh >> 4;
        const th = tcTh & 0x0f;
        const bits = buf.subarray(p, p + 16);
        p += 16;
        let total = 0;
        for (let i = 0; i < 16; i++) total += bits[i];
        const vals = buf.subarray(p, p + total);
        p += total;
        huffTables[tc][th] = buildHuffmanTable(bits, vals);
      }
    } else if (marker === 0xdd) {
      restartInterval = buf.readUInt16BE(segStart);
    } else if (marker === 0xc0) {
      height = buf.readUInt16BE(segStart + 1);
      width = buf.readUInt16BE(segStart + 3);
      const numComps = buf[segStart + 5];
      components = [];
      for (let i = 0; i < numComps; i++) {
        const id = buf[segStart + 6 + i * 3];
        const hv = buf[segStart + 7 + i * 3];
        const h = hv >> 4;
        const v = hv & 0x0f;
        const qtId = buf[segStart + 8 + i * 3];
        if (h > maxH) maxH = h;
        if (v > maxV) maxV = v;
        components.push({ id, h, v, qtId, dcPred: 0 });
      }
    } else if (marker === 0xc2) {
      // Progressive JPEG not decoded by baseline path
      return null;
    } else if (marker === 0xda) {
      const numScan = buf[segStart];
      scanComps = [];
      for (let i = 0; i < numScan; i++) {
        const cs = buf[segStart + 1 + i * 2];
        const tdTa = buf[segStart + 2 + i * 2];
        const comp = components.find((c) => c.id === cs);
        if (!comp) return null;
        scanComps.push({ comp, td: tdTa >> 4, ta: tdTa & 0x0f });
      }
      scanData = buf.subarray(segEnd);
      break;
    }
    pos = segEnd;
  }

  if (!width || !height || !scanData || !components.length) return null;
  if (width > 8000 || height > 8000) return null;

  let bytePos = 0;
  let bitBuf = 0;
  let bitCnt = 0;

  function readBit() {
    if (bitCnt === 0) {
      if (bytePos >= scanData.length) return 0;
      let b = scanData[bytePos++];
      if (b === 0xff) {
        while (bytePos < scanData.length && scanData[bytePos] === 0xff) bytePos++;
        const next = scanData[bytePos++];
        if (next !== 0x00) {
          b = 0;
        }
      }
      bitBuf = b;
      bitCnt = 8;
    }
    bitCnt--;
    return (bitBuf >> bitCnt) & 1;
  }

  function readBits(n) {
    let val = 0;
    for (let i = 0; i < n; i++) val = (val << 1) | readBit();
    return val;
  }

  function receiveExtend(len) {
    if (len === 0) return 0;
    const v = readBits(len);
    return v < (1 << (len - 1)) ? v - (1 << len) + 1 : v;
  }

  function decodeHuff(table) {
    let code = 0;
    for (let len = 1; len <= 16; len++) {
      code = (code << 1) | readBit();
      const val = table.get((len << 16) | code);
      if (val !== undefined) return val;
    }
    throw new Error("Invalid JPEG Huffman code");
  }

  function decodeBlock(comp, dcTable, acTable, qt, blockOut) {
    blockOut.fill(0);
    const s = decodeHuff(dcTable);
    const diff = receiveExtend(s);
    comp.dcPred += diff;
    blockOut[0] = comp.dcPred * qt[0];
    let k = 1;
    while (k < 64) {
      const rs = decodeHuff(acTable);
      if (rs === 0x00) break;
      const run = rs >> 4;
      const size = rs & 0x0f;
      if (rs === 0xf0) {
        k += 16;
        continue;
      }
      k += run;
      if (k >= 64) break;
      blockOut[ZIGZAG[k]] = receiveExtend(size) * qt[k];
      k++;
    }
  }

  const mcuW = maxH * 8;
  const mcuH = maxV * 8;
  const mcusX = Math.ceil(width / mcuW);
  const mcusY = Math.ceil(height / mcuH);
  const yComp = components[0];
  const yBufW = mcusX * yComp.h * 8;
  const yBufH = mcusY * yComp.v * 8;
  const yBuf = new Uint8Array(yBufW * yBufH);
  const block = new Float64Array(64);
  const dummyBlock = new Float64Array(64);

  let mcuCount = 0;
  try {
    for (let my = 0; my < mcusY; my++) {
      for (let mx = 0; mx < mcusX; mx++) {
        if (restartInterval > 0 && mcuCount > 0 && mcuCount % restartInterval === 0) {
          bitCnt = 0;
          for (const c of components) c.dcPred = 0;
          if (bytePos < scanData.length && scanData[bytePos] === 0xff) bytePos += 2;
        }
        for (let ci = 0; ci < scanComps.length; ci++) {
          const sc = scanComps[ci];
          const c = sc.comp;
          const dcTable = huffTables[0][sc.td];
          const acTable = huffTables[1][sc.ta];
          const qt = quantTables[c.qtId];
          if (!dcTable || !acTable || !qt) return null;
          for (let v = 0; v < c.v; v++) {
            for (let h = 0; h < c.h; h++) {
              if (ci === 0) {
                decodeBlock(c, dcTable, acTable, qt, block);
                const ox = (mx * c.h + h) * 8;
                const oy = (my * c.v + v) * 8;
                idct8x8(block, yBuf, yBufW, oy * yBufW + ox);
              } else {
                decodeBlock(c, dcTable, acTable, qt, dummyBlock);
              }
            }
          }
        }
        mcuCount++;
      }
    }
  } catch {
    return null;
  }

  const outW = Math.min(width, yBufW);
  const outH = Math.min(height, yBufH);
  const gray = new Uint8Array(outW * outH);
  if (yComp.h === maxH && yComp.v === maxV) {
    for (let y = 0; y < outH; y++) {
      gray.set(yBuf.subarray(y * yBufW, y * yBufW + outW), y * outW);
    }
  } else {
    const sy = yComp.v / maxV;
    const sx = yComp.h / maxH;
    for (let y = 0; y < outH; y++) {
      const py = Math.min(yBufH - 1, Math.floor(y * sy));
      for (let x = 0; x < outW; x++) {
        const px = Math.min(yBufW - 1, Math.floor(x * sx));
        gray[y * outW + x] = yBuf[py * yBufW + px];
      }
    }
  }
  return { width: outW, height: outH, gray };
}

function matchProtectedHashes(hashes) {
  if (!hashes) return null;
  for (const cov of PROTECTED_COVERS) {
    if (!cov.dhash || !cov.ahash) continue;
    const dDist = hammingHex64(hashes.dhash, cov.dhash);
    const aDist = hammingHex64(hashes.ahash, cov.ahash);
    if (dDist <= 8 || (dDist <= 12 && aDist <= 10)) {
      return { file: cov.file, dDist, aDist };
    }
  }
  return null;
}

function checkProtectedCoverBuffer(buf) {
  if (!buf || !buf.length) return { blocked: false };
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  if (PROTECTED_SHA256_SET.has(sha256)) {
    const matched = PROTECTED_COVERS.find((c) => c.sha256 === sha256);
    return { blocked: true, matchedFile: matched?.file || "unknown", reason: "sha256" };
  }

  let decoded = null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    decoded = decodePngGrayscale(buf);
  } else if (buf[0] === 0xff && buf[1] === 0xd8) {
    decoded = decodeJpegGrayscale(buf);
  }
  if (decoded) {
    const hashes = computeHashesFromGray(decoded.gray, decoded.width, decoded.height);
    const match = matchProtectedHashes(hashes);
    if (match) {
      return { blocked: true, matchedFile: match.file, reason: `phash(${match.dDist}/${match.aDist})` };
    }
  }
  return { blocked: false };
}

function checkProtectedCoverDataUrl(dataUrl) {
  if (typeof dataUrl !== "string") return { blocked: false };
  const m = dataUrl.match(/^data:image\/([a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i);
  if (!m) return { blocked: false };
  const buf = Buffer.from(m[2], "base64");
  return checkProtectedCoverBuffer(buf);
}

module.exports = {
  PROTECTED_COVERS,
  checkProtectedCoverBuffer,
  checkProtectedCoverDataUrl,
  computeHashesFromGray,
  decodePngGrayscale,
  decodeJpegGrayscale,
};
