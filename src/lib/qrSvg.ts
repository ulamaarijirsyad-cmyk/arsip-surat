/**
 * Generator QR Code ISO/IEC 18004 (Model 2, Byte Mode, ECC Level L, Versi 1–6)
 * murni TypeScript tanpa dependensi eksternal.
 * Mendukung URL hingga 134 byte (cukup untuk link langsung SI-ARSIP).
 */

interface VersionSpec {
  version: number;
  size: number;
  totalData: number;
  ecPerBlock: number;
  blocks: number[]; // jumlah data codeword per blok
  alignment: number[];
}

const VERSION_SPECS: VersionSpec[] = [
  { version: 1, size: 21, totalData: 19, ecPerBlock: 7, blocks: [19], alignment: [] },
  { version: 2, size: 25, totalData: 34, ecPerBlock: 10, blocks: [34], alignment: [6, 18] },
  { version: 3, size: 29, totalData: 55, ecPerBlock: 15, blocks: [55], alignment: [6, 22] },
  { version: 4, size: 33, totalData: 80, ecPerBlock: 20, blocks: [80], alignment: [6, 26] },
  { version: 5, size: 37, totalData: 108, ecPerBlock: 26, blocks: [108], alignment: [6, 30] },
  { version: 6, size: 41, totalData: 136, ecPerBlock: 18, blocks: [68, 68], alignment: [6, 34] },
];

// Tabel GF(256) dengan polinomial primitif 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function pickVersion(byteLen: number): VersionSpec {
  // Header byte mode (4 bit) + length (8 bit) = 12 bit -> 2 byte overhead (versi 1–9)
  for (const spec of VERSION_SPECS) {
    if (byteLen + 2 <= spec.totalData) return spec;
  }
  return VERSION_SPECS[VERSION_SPECS.length - 1];
}

function encodeDataBytes(text: string, spec: VersionSpec): Uint8Array {
  const raw = new TextEncoder().encode(text);
  const maxBytes = spec.totalData - 2;
  const payload = raw.length > maxBytes ? raw.slice(0, maxBytes) : raw;

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  // Mode indicator: Byte (0100)
  pushBits(0b0100, 4);
  // Character count (8 bit untuk versi 1–9)
  pushBits(payload.length, 8);
  // Payload bytes
  for (let i = 0; i < payload.length; i++) {
    pushBits(payload[i], 8);
  }
  // Terminator (maks 4 bit nol)
  const totalBits = spec.totalData * 8;
  const termLen = Math.min(4, totalBits - bits.length);
  pushBits(0, termLen);
  // Padding ke kelipatan 8 bit
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = new Uint8Array(spec.totalData);
  const usedBytes = bits.length / 8;
  for (let i = 0; i < usedBytes; i++) {
    let b = 0;
    for (let j = 0; j < 8; j++) {
      b = (b << 1) | bits[i * 8 + j];
    }
    codewords[i] = b;
  }
  // Pad bytes bergantian 0xEC dan 0x11
  const pads = [0xec, 0x11];
  for (let i = usedBytes; i < spec.totalData; i++) {
    codewords[i] = pads[(i - usedBytes) % 2];
  }

  return codewords;
}

function interleaveBlocks(dataCodewords: Uint8Array, spec: VersionSpec): Uint8Array {
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (const len of spec.blocks) {
    const block = dataCodewords.slice(offset, offset + len);
    dataBlocks.push(block);
    ecBlocks.push(rsComputeEcc(block, spec.ecPerBlock));
    offset += len;
  }

  const out: number[] = [];
  const maxDataLen = Math.max(...spec.blocks);
  for (let i = 0; i < maxDataLen; i++) {
    for (const block of dataBlocks) {
      if (i < block.length) out.push(block[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const ec of ecBlocks) {
      out.push(ec[i]);
    }
  }
  return new Uint8Array(out);
}

function computeFormatBits(ecLevelBits: number, maskId: number): number {
  const data = ((ecLevelBits & 0b11) << 3) | (maskId & 0b111);
  let rem = data << 10;
  const poly = 0b10100110111;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) {
      rem ^= poly << (i - 10);
    }
  }
  return (((data << 10) | rem) ^ 0b101010000010010) & 0x7fff;
}

function maskBit(maskId: number, r: number, c: number): boolean {
  switch (maskId) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function createBaseMatrix(spec: VersionSpec): { modules: boolean[][]; reserved: boolean[][] } {
  const n = spec.size;
  const modules = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  const reserved = Array.from({ length: n }, () => Array<boolean>(n).fill(false));

  const setModule = (r: number, c: number, val: boolean) => {
    if (r < 0 || r >= n || c < 0 || c >= n) return;
    modules[r][c] = val;
    reserved[r][c] = true;
  };

  // Finder patterns + separator
  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const isBorder = dr === -1 || dr === 7 || dc === -1 || dc === 7;
        const isOuter = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const isCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setModule(r, c, !isBorder && (isOuter || isCenter));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    setModule(6, i, i % 2 === 0);
    setModule(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const pos = spec.alignment;
  for (const ar of pos) {
    for (const ac of pos) {
      // Hindari tumpang tindih dengan finder pattern
      if ((ar <= 8 && ac <= 8) || (ar <= 8 && ac >= n - 9) || (ar >= n - 9 && ac <= 8)) {
        continue;
      }
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setModule(ar + dr, ac + dc, dist !== 1);
        }
      }
    }
  }

  // Dark module
  setModule(4 * spec.version + 9, 8, true);

  // Reserve format info area
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][n - 1 - i] = true;
    reserved[n - 1 - i][8] = true;
  }

  return { modules, reserved };
}

function drawFormatInfo(modules: boolean[][], n: number, formatBits: number) {
  const getBit = (idx: number) => ((formatBits >>> idx) & 1) === 1;

  // Top-left horizontal & vertical
  for (let i = 0; i <= 5; i++) modules[8][i] = getBit(14 - i);
  modules[8][7] = getBit(8);
  modules[8][8] = getBit(7);
  modules[7][8] = getBit(6);
  for (let i = 0; i <= 5; i++) modules[5 - i][8] = getBit(5 - i);

  // Bottom-left vertical & top-right horizontal
  for (let i = 0; i < 7; i++) modules[n - 1 - i][8] = getBit(14 - i);
  for (let i = 0; i < 8; i++) modules[8][n - 8 + i] = getBit(7 - i);
}

function penaltyScore(modules: boolean[][], n: number): number {
  let score = 0;
  // Rule 1: 5+ consecutive same color
  for (let r = 0; r < n; r++) {
    let run = 1;
    for (let c = 1; c < n; c++) {
      if (modules[r][c] === modules[r][c - 1]) {
        run++;
      } else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  for (let c = 0; c < n; c++) {
    let run = 1;
    for (let r = 1; r < n; r++) {
      if (modules[r][c] === modules[r - 1][c]) {
        run++;
      } else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  // Rule 2: 2x2 blocks
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = modules[r][c];
      if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
        score += 3;
      }
    }
  }
  // Rule 4: dark ratio
  let dark = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) if (modules[r][c]) dark++;
  }
  const pct = (dark * 100) / (n * n);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

export function generateQrMatrix(text: string): boolean[][] {
  const bytesLen = new TextEncoder().encode(text).length;
  const spec = pickVersion(bytesLen);
  const dataCodewords = encodeDataBytes(text, spec);
  const allCodewords = interleaveBlocks(dataCodewords, spec);
  const n = spec.size;

  const { modules: base, reserved } = createBaseMatrix(spec);

  // Place data bits in zigzag columns
  let bitIdx = 0;
  const totalBits = allCodewords.length * 8;
  let goingUp = true;

  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--; // lewati kolom timing pattern
    for (let step = 0; step < n; step++) {
      const r = goingUp ? n - 1 - step : step;
      for (const dc of [0, -1]) {
        const c = col + dc;
        if (reserved[r][c]) continue;
        let bit = false;
        if (bitIdx < totalBits) {
          bit = ((allCodewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx++;
        }
        base[r][c] = bit;
      }
    }
    goingUp = !goingUp;
  }

  // Evaluate all 8 masks (ECC Level L = 0b01)
  let bestMask = 0;
  let bestScore = Infinity;
  let bestMatrix: boolean[][] = base;

  for (let m = 0; m < 8; m++) {
    const candidate = base.map((row) => row.slice());
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!reserved[r][c] && maskBit(m, r, c)) {
          candidate[r][c] = !candidate[r][c];
        }
      }
    }
    drawFormatInfo(candidate, n, computeFormatBits(0b01, m));
    const s = penaltyScore(candidate, n);
    if (s < bestScore) {
      bestScore = s;
      bestMask = m;
      bestMatrix = candidate;
    }
  }
  void bestMask;

  return bestMatrix;
}

/**
 * Menghasilkan SVG QR Code asli yang siap di-scan kamera HP (dengan quiet zone 4 modul).
 */
export function generateQrSvg(text: string, sizePx = 88): string {
  const matrix = generateQrMatrix(text);
  const n = matrix.length;
  const quiet = 4;
  const full = n + quiet * 2;
  const paths: string[] = [];

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        paths.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${full} ${full}" shape-rendering="crispEdges"><rect width="${full}" height="${full}" fill="#ffffff"/><path d="${paths.join('')}" fill="#0f172a"/></svg>`;
}
