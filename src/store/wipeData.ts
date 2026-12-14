/**
 * Deletes everything PaperBet stores in this browser: balances, bet history, strategies, settings, local accounts.
 * The Pro pass is kept (it was paid for) unless includePass is true.
 */
const PREFIXES = ['stake-originals-sim', 'stake-sim', 'paperbet-'];

export function wipeAllLocalData({ includePass = false } = {}) {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && PREFIXES.some((p) => k.startsWith(p)) && (includePass || k !== 'paperbet-premium-v1')) keys.push(k);
  }
  keys.forEach((k) => localStorage.removeItem(k));
  try { sessionStorage.clear(); } catch { /* ignore */ }
  // Reload straight away so in-memory state can't be written back.
  location.replace('/');
}
