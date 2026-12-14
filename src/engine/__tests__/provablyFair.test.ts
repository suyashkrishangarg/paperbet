import { describe, expect, it } from 'vitest';
import { rollStakeDice } from '../games/dice';
import { generateFloats, makeFastRollInt, selectUniqueIndices, sha256Hex } from '../provablyFair';

describe('Stake Provably Fair Primitives', () => {
  it('matches official Stake Dice test vectors', () => {
    const v1 = rollStakeDice({
      serverSeed: 'EddieAlwaysWins',
      clientSeed: 'StakeIsGreatest',
      nonce: 69,
    });
    expect(v1.roll).toBe(97.07);

    const v2 = rollStakeDice({
      serverSeed: '691922054928c927be2cf70614e59b9d12fec05a8686396f008c8e0c4978b8ca',
      clientSeed: '111',
      nonce: 1,
    });
    expect(v2.roll).toBe(53.11);
  });

  it('makeFastRollInt is bit-for-bit identical to rollStakeDice across 1,000 nonces', () => {
    const serverSeed = '691922054928c927be2cf70614e59b9d12fec05a8686396f008c8e0c4978b8ca';
    const clientSeed = '111';
    const fast = makeFastRollInt(serverSeed, clientSeed);
    for (let nonce = 0; nonce < 1000; nonce++) {
      const ref = rollStakeDice({ serverSeed, clientSeed, nonce }).rollInt;
      expect(fast(nonce)).toBe(ref);
    }
  });

  it('selectUniqueIndices returns unique indices without replacement', () => {
    const mines = selectUniqueIndices({ serverSeed: 'abc', clientSeed: 'xyz', nonce: 5 }, 25, 24);
    expect(mines).toHaveLength(24);
    expect(new Set(mines).size).toBe(24);
    expect(mines.every((m) => m >= 0 && m < 25)).toBe(true);
  });

  it('generateFloats handles cursor advancement across 32-byte boundaries', () => {
    const floats = generateFloats({ serverSeed: 's', clientSeed: 'c', nonce: 1, cursor: 0, count: 16 });
    expect(floats).toHaveLength(16);
    expect(floats.every((f) => f >= 0 && f < 1)).toBe(true);
  });

  it('sha256Hex computes standard NIST test vector', () => {
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});
