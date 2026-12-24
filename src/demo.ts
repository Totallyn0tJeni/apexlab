// Guided demo: a timed tour that shows the main features in order.
import { BASELINE, Setup } from './sim/types';
import type { ViewId } from './App';

export interface DemoApi {
  setView: (v: ViewId) => void;
  selectPart: (p: string | null) => void;
  setWind: (v: number) => void;
  patchSetup: (p: Partial<Setup>) => void;
  replaceSetup: (s: Setup) => void;
  setSpeed: (m: number) => void;
  setRunning: (on: boolean) => void;
  optimize: () => void;
  say: (text: string | null) => void;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runDemo(api: DemoApi, startSetup: Setup, stopped: () => boolean) {
  // Wait in small steps so Stop responds quickly.
  const wait = async (ms: number) => {
    for (let t = 0; t < ms; t += 100) {
      if (stopped()) return false;
      await sleep(100);
    }
    return !stopped();
  };
  const ramp = async (from: number, to: number, ms: number, fn: (v: number) => void) => {
    const steps = Math.max(1, Math.round(ms / 60));
    for (let i = 1; i <= steps; i++) {
      if (stopped()) return false;
      fn(from + ((to - from) * i) / steps);
      await sleep(60);
    }
    return !stopped();
  };

  try {
    api.setRunning(true);
    api.setSpeed(1);
    api.setView('garage');
    api.selectPart('rearWing');
    api.say('Garage. Click any part to see what it does. The rear wing is selected now.');
    if (!(await wait(5000))) return;

    api.selectPart(null);
    api.setView('circuit');
    api.setSpeed(2);
    api.say('The car laps a fictional circuit. Speed, throttle, braking, and tire temperatures update live.');
    if (!(await wait(6000))) return;

    api.setView('wind');
    api.say('Wind tunnel. Faster air means more downforce and more drag. Watch the readings climb.');
    if (!(await ramp(40, 90, 3000, (v) => api.setWind(v)))) return;
    if (!(await wait(1500))) return;

    api.setView('circuit');
    api.say('Now the rear wing. More angle adds downforce and drag. Corners get quicker, straights slower.');
    if (!(await ramp(BASELINE.rearWing, 30, 2500, (v) => api.patchSetup({ rearWing: Math.round(v) })))) return;
    if (!(await wait(3500))) return;
    api.patchSetup({ rearWing: BASELINE.rearWing });
    if (!(await wait(1000))) return;

    api.setView('strategy');
    api.say('Strategy. The optimizer fills Plans B and C with the fastest one-stop and two-stop plans it finds.');
    api.optimize();
    if (!(await wait(6000))) return;

    api.setView('circuit');
    api.setSpeed(4);
    api.say('Setup, tires, and strategy all run on one simplified model. That is the end of the tour.');
    if (!(await wait(5000))) return;
  } finally {
    api.setSpeed(1);
    api.replaceSetup(startSetup);
    api.say(null);
  }
}
