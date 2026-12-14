import { runSeedHorizons, type BatchSeedTask } from './diceRunner';

self.onmessage = (e: MessageEvent<{ type: string; task: BatchSeedTask }>) => {
  if (e.data && e.data.type === 'runSeed') {
    const result = runSeedHorizons(e.data.task);
    self.postMessage({ type: 'seedDone', result });
  }
};
