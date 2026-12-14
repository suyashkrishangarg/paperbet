const encoder = new TextEncoder();

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const H_INIT = new Uint32Array([
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
]);

const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

export function sha256Bytes(bytes: Uint8Array): Uint8Array {
  const bitLen = bytes.length * 8;
  const padZeroCount = (56 - ((bytes.length + 1) % 64) + 64) % 64;
  const padded = new Uint8Array(bytes.length + 1 + padZeroCount + 8);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, hi, false);
  view.setUint32(padded.length - 4, lo, false);

  const H = new Uint32Array(H_INIT);
  const w = new Uint32Array(64);

  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = H[0], b = H[1], c = H[2], d = H[3];
    let e = H[4], f = H[5], g = H[6], h = H[7];

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ ((~e) & g);
      const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;

      h = g; g = f; f = e;
      e = (d + t1) >>> 0;
      d = c; c = b; b = a;
      a = (t1 + t2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) outView.setUint32(i * 4, H[i], false);
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += bytes[i].toString(16).padStart(2, '0');
  return s;
}

export function sha256Hex(str: string): string {
  return bytesToHex(sha256Bytes(encoder.encode(str)));
}

export function hmacSha256Bytes(keyStr: string, msgStr: string): Uint8Array {
  let key: Uint8Array = encoder.encode(keyStr);
  const msg = encoder.encode(msgStr);
  if (key.length > 64) key = sha256Bytes(key);
  const kPad = new Uint8Array(64);
  kPad.set(key);

  const iPad = new Uint8Array(64 + msg.length);
  const oPad = new Uint8Array(64 + 32);
  for (let i = 0; i < 64; i++) {
    iPad[i] = kPad[i] ^ 0x36;
    oPad[i] = kPad[i] ^ 0x5c;
  }
  iPad.set(msg, 64);
  oPad.set(sha256Bytes(iPad), 64);
  return sha256Bytes(oPad);
}

export function hmacSha256Hex(keyStr: string, msgStr: string): string {
  return bytesToHex(hmacSha256Bytes(keyStr, msgStr));
}

export interface StakeRngInput {
  serverSeed: string;
  clientSeed: string;
  nonce: number;
  cursor?: number;
}

export function* byteGenerator({ serverSeed, clientSeed, nonce, cursor = 0 }: StakeRngInput): Generator<number, void, unknown> {
  let currentRound = Math.floor(cursor / 32);
  let currentRoundCursor = cursor - currentRound * 32;
  while (true) {
    const digest = hmacSha256Bytes(serverSeed, `${clientSeed}:${nonce}:${currentRound}`);
    while (currentRoundCursor < 32) {
      yield digest[currentRoundCursor];
      currentRoundCursor += 1;
    }
    currentRoundCursor = 0;
    currentRound += 1;
  }
}

export function generateFloats(params: StakeRngInput & { count?: number }): number[] {
  const count = params.count ?? 1;
  const rng = byteGenerator(params);
  const floats: number[] = [];
  for (let n = 0; n < count; n++) {
    let val = 0;
    for (let i = 0; i < 4; i++) {
      const next = rng.next().value ?? 0;
      val += next / (256 ** (i + 1));
    }
    floats.push(val);
  }
  return floats;
}

/**
 * Stake Fisher-Yates unique selection from [0..poolSize-1] using `drawCount` floats.
 */
export function selectUniqueIndices(
  params: StakeRngInput,
  poolSize: number,
  drawCount: number
): number[] {
  const floats = generateFloats({ ...params, count: drawCount });
  const pool = Array.from({ length: poolSize }, (_, i) => i);
  const chosen: number[] = [];
  for (let i = 0; i < drawCount; i++) {
    const idx = Math.floor(floats[i] * pool.length);
    chosen.push(pool[idx]);
    pool.splice(idx, 1);
  }
  return chosen;
}

export function randomHex(byteLen: number): string {
  const arr = new Uint8Array(byteLen);
  crypto.getRandomValues(arr);
  return bytesToHex(arr);
}

/**
 * Precomputed HMAC-SHA256 Dice rollInt generator (~1.6M rolls/sec per worker thread).
 * Bit-for-bit equivalent to Math.floor(generateFloats(...)[0] * 10001).
 */
export function makeFastRollInt(serverSeed: string, clientSeed: string): (nonce: number) => number {
  const wScratch = new Uint32Array(64);
  function compress(H: Uint32Array, blockWords: Uint32Array) {
    for (let i = 0; i < 16; i++) wScratch[i] = blockWords[i];
    for (let i = 16; i < 64; i++) {
      const x = wScratch[i - 15];
      const y = wScratch[i - 2];
      const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
      const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
      wScratch[i] = (wScratch[i - 16] + s0 + wScratch[i - 7] + s1) >>> 0;
    }
    let a = H[0], b = H[1], c = H[2], d = H[3];
    let e = H[4], f = H[5], g = H[6], h = H[7];
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ ((~e) & g);
      const t1 = (h + S1 + ch + K[i] + wScratch[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }

  let key: Uint8Array = encoder.encode(serverSeed);
  if (key.length > 64) key = sha256Bytes(key);
  const kPad = new Uint8Array(64);
  kPad.set(key);

  const iWords = new Uint32Array(16);
  const oWords = new Uint32Array(16);
  for (let i = 0; i < 16; i++) {
    const b0 = kPad[i * 4], b1 = kPad[i * 4 + 1], b2 = kPad[i * 4 + 2], b3 = kPad[i * 4 + 3];
    const word = ((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0;
    iWords[i] = (word ^ 0x36363636) >>> 0;
    oWords[i] = (word ^ 0x5c5c5c5c) >>> 0;
  }
  const H_IN = new Uint32Array(H_INIT);
  compress(H_IN, iWords);
  const H_OUT = new Uint32Array(H_INIT);
  compress(H_OUT, oWords);

  const prefixBytes = encoder.encode(`${clientSeed}:`);
  const maxMsgLen = prefixBytes.length + 24;
  const msgBytes = new Uint8Array(Math.ceil((maxMsgLen + 9) / 64) * 64);
  msgBytes.set(prefixBytes);

  const H1 = new Uint32Array(8);
  const H2 = new Uint32Array(8);
  const bw = new Uint32Array(16);
  const oBlock = new Uint32Array(16);
  oBlock[8] = 0x80000000;
  oBlock[15] = 768;

  return function rollIntFast(nonce: number): number {
    let pos = prefixBytes.length;
    if (nonce === 0) {
      msgBytes[pos++] = 48;
    } else {
      let tmp = nonce;
      let digits = 0;
      while (tmp > 0) {
        digits++;
        tmp = Math.floor(tmp / 10);
      }
      tmp = nonce;
      for (let d = digits - 1; d >= 0; d--) {
        msgBytes[pos + d] = 48 + (tmp % 10);
        tmp = Math.floor(tmp / 10);
      }
      pos += digits;
    }
    msgBytes[pos++] = 58; // ':'
    msgBytes[pos++] = 48; // '0'

    const msgLen = pos;
    const padZeroCount = (56 - ((msgLen + 1) % 64) + 64) % 64;
    const totalLen = msgLen + 1 + padZeroCount + 8;
    msgBytes[msgLen] = 0x80;
    for (let i = msgLen + 1; i < totalLen - 8; i++) msgBytes[i] = 0;
    const bitLen = (64 + msgLen) * 8;
    msgBytes[totalLen - 8] = 0;
    msgBytes[totalLen - 7] = 0;
    msgBytes[totalLen - 6] = 0;
    msgBytes[totalLen - 5] = 0;
    msgBytes[totalLen - 4] = (bitLen >>> 24) & 0xff;
    msgBytes[totalLen - 3] = (bitLen >>> 16) & 0xff;
    msgBytes[totalLen - 2] = (bitLen >>> 8) & 0xff;
    msgBytes[totalLen - 1] = bitLen & 0xff;

    H1.set(H_IN);
    for (let off = 0; off < totalLen; off += 64) {
      for (let i = 0; i < 16; i++) {
        const j = off + i * 4;
        bw[i] = ((msgBytes[j] << 24) | (msgBytes[j + 1] << 16) | (msgBytes[j + 2] << 8) | msgBytes[j + 3]) >>> 0;
      }
      compress(H1, bw);
    }

    for (let i = 0; i < 8; i++) oBlock[i] = H1[i];
    H2.set(H_OUT);
    compress(H2, oBlock);
    return Math.floor((H2[0] / 4294967296) * 10001);
  };
}
