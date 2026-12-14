import { round8 } from '../math';
import { hmacSha256Hex, sha256Hex } from '../provablyFair';

/**
 * Authentic Bustabit / Stake-style Crash hash-chain formula:
 * - Game Hash H_k chains backward via SHA-256: SHA256(H_k) === H_{k+1}.
 * - Combined with public Bitcoin block hash salt via HMAC-SHA256.
 * - First 52 bits -> h; instant crash 1.00x if divisible by 33 (approx 3.03% -> ~99% RTP overall with scaling),
 *   else floor((100 * e - h) / (e - h)) / 100.
 */
export const DEFAULT_CRASH_SALT = '0000000000000000001b34dc6a1e86083f95500b096231436e9b25cbdd0075c4';

export function computeCrashMultiplierFromGameHash(
  gameHash: string,
  salt: string = DEFAULT_CRASH_SALT
): { hmacHex: string; crashPoint: number } {
  const hmacHex = hmacSha256Hex(gameHash, salt);
  // 1 in 33 instant crash at 1.00x (check bigint mod 33 over first 52 bits or 16 hex chars)
  const intVal = BigInt('0x' + hmacHex.slice(0, 13));
  if (intVal % 33n === 0n) {
    return { hmacHex, crashPoint: 1.0 };
  }
  const h = Number(intVal);
  const e = 2 ** 52;
  const raw = Math.floor((100 * e - h) / (e - h)) / 100;
  return { hmacHex, crashPoint: Math.max(1.0, raw) };
}

export function generateNextCrashHash(prevSeed: string): string {
  return sha256Hex(prevSeed);
}

/**
 * Generates a short verifiable reverse SHA-256 chain of `length` crash rounds
 * from a master secret seed, returning rounds in playable order (h_N down to h_1).
 */
export function buildCrashHashChain(masterSeed: string, length: number): string[] {
  const chain: string[] = [];
  let cur = sha256Hex(masterSeed);
  for (let i = 0; i < length; i++) {
    chain.push(cur);
    cur = sha256Hex(cur);
  }
  return chain.reverse();
}

export function evaluateCrashRound(bet: number, autoCashout: number, crashPoint: number) {
  const target = Math.max(1.01, autoCashout);
  const won = crashPoint >= target;
  const payout = won ? round8(bet * target) : 0;
  return { target, crashPoint, won, payout, netProfit: round8(payout - bet) };
}
