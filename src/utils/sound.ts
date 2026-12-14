import { useSimulatorStore } from '../store/useSimulatorStore';

let audioCtx: AudioContext | null = null;

function playTone(
  freq: number,
  dur: number,
  type: OscillatorType = 'sine',
  gainVal = 0.05,
  slideTo: number | null = null
) {
  const { settings } = useSimulatorStore.getState();
  if (!settings.sound || (typeof document !== 'undefined' && document.hidden)) return;
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    const now = audioCtx.currentTime;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + dur);
  } catch {
    // ignore audio block
  }
}

export const sfxTick = () => playTone(620, 0.025, 'triangle', 0.024);
export const sfxWin = () => playTone(523.25, 0.09, 'sine', 0.05, 783.99);
export const sfxLoss = () => playTone(180, 0.065, 'triangle', 0.036, 120);
export const sfxGem = () => playTone(740, 0.08, 'sine', 0.045, 987.77);
export const sfxMine = () => playTone(140, 0.22, 'sawtooth', 0.055, 55);
export const sfxCard = () => playTone(420, 0.035, 'triangle', 0.025, 540);
export const sfxCashout = () => {
  playTone(587.33, 0.08, 'sine', 0.05, 880);
  setTimeout(() => playTone(880, 0.12, 'sine', 0.05, 1174.66), 65);
};
export const sfxPop = () => playTone(260, 0.15, 'sawtooth', 0.05, 70);
export const sfxPeg = () => playTone(880, 0.018, 'sine', 0.015);
