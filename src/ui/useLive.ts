import { useEffect, useState } from 'react';
import { liveSim, LiveState } from '../sim/live';

// Read a copy of the live state about 10 times per second for React.
export function useLive(intervalMs = 100): LiveState {
  const [snap, setSnap] = useState<LiveState>(() => liveSim.snapshot());
  useEffect(() => {
    const id = window.setInterval(() => setSnap(liveSim.snapshot()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return snap;
}
