# ApexLab

ApexLab is a browser-based race engineering simulator. You set up a fictional car, test it in a virtual wind tunnel, watch it lap a fictional circuit, and plan race strategy.

All numbers come from a simplified teaching model. The car, team, and track are fictional, and the data is not real Formula One telemetry.

## Views

| View | What you can do |
| --- | --- |
| Garage | Rotate the car and click each part to read what it does. |
| Circuit | Watch the car drive a live lap with telemetry and charts. Pause, restart, and run at 1x, 2x, or 4x. Switch between chase, side, top, and free cameras. |
| Wind tunnel | Change the wind speed and see airflow particles, streamlines, or smoke. Force arrows and readouts show downforce, drag, and aero balance. |
| Strategy | Compare three race plans, move pit stops, change tire compounds, add rain, and see predicted finishing times. An optimizer searches one-stop and two-stop plans. |

The setup panel on the left and the live telemetry on the right stay on screen in every view. Use **Guided demo** to see the main features in about 40 seconds.

## Requirements

- Node.js 22.12 or newer, with npm
- A browser with hardware-accelerated graphics enabled

## Run locally

```bash
npm install
npm run dev
```

Open the address that Vite prints in the terminal. To run the production build and preview it:

```bash
npm run build
npm run preview
```

If you have a `package-lock.json`, `npm ci` gives a clean install from the lock file.

## Deploy to Vercel

1. Push the project to GitHub. Include `package.json` and `package-lock.json`.
2. Import the repository in Vercel.
3. Use the Vite preset, `npm run build` as the build command, and `dist` as the output directory.
4. Deploy, then load the 3D car, move a wing slider, and run a strategy before you share the link.

## Architecture

```
src/
  sim/                  Simulation model. No React here.
    types.ts            Setup type, tire compounds, and physical constants
    track.ts            Fictional circuit, resampled by distance, with curvature
    physics.ts          Aero, grip, tire temperature and wear, lap speed profile, top speed
    race.ts             Lap-by-lap race simulation, pit stops, weather, and the optimizer
    live.ts             Live driving loop. Runs in requestAnimationFrame, outside React state.
    format.ts           Lap and race time formatting
  ui/                   Shared React components
    CarModel.tsx        Original car built from shapes. Parts are clickable in the Garage.
    SetupPanel.tsx      Left panel: sliders, compound picker, predicted lap time
    TelemetryPanel.tsx  Right panel: live readouts, sectors, lap history
    Charts.tsx          Recharts line chart wrapper
    useLive.ts          Reads a live snapshot about 10 times per second
  views/                Garage, Circuit, WindTunnel, Strategy
  demo.ts               Timed guided demo script
  App.tsx               Layout, shared state, and view switching
```

### How the model works

- **One model for every view.** The setup, the lap solver, the live car, and the race simulator all read the same physics functions.
- **Lap solver.** The track is split into about 400 samples. A corner speed limit comes from lateral grip, a forward pass applies acceleration limits, and a backward pass applies braking limits. The lap time is the sum of distance divided by speed.
- **Live loop.** The car advances along the solved speed profile at the current game speed. Tire wear, fuel, and tire temperature update each step. The profile is re-solved at each lap start and whenever the setup changes.
- **Rules in the model.** Wing downforce and drag both grow with the square of speed. Softer tires grip more and wear faster. Tires lose grip outside their temperature window. Fuel adds weight. Too much front brake balance locks the front tires. Rain cuts grip, most of all on slicks.
- **Strategy.** Each lap uses the tire wear, fuel load, and weather for that lap. A pit stop costs 22 seconds, and the first lap on new tires costs 0.8 seconds more. Dry races must use two different dry compounds. The optimizer caches lap solutions, so a full search takes well under a second.

### Tuning the model

Constants are in `src/sim/types.ts`. The aero coefficients are in `src/sim/physics.ts` (`clCoef` and `cdCoef`). Tire compounds, including grip, temperature window, and wear rate, are in `COMPOUND_INFO`. Track shape is in `src/sim/track.ts`.

## Performance notes

- Physics runs in one loop outside React state.
- Charts update about 10 times per second, and history is capped at 24 seconds of samples.
- Particle counts can be lowered in `src/views/WindTunnel.tsx` if the wind tunnel feels slow.

## Limits

- The wind tunnel flow uses a sphere-shaped potential flow around the body, so the visuals are a teaching aid. The forces come from the aero model.
- The tire temperature model uses one value for the whole axle rather than each corner.
- Race strategy assumes no safety cars, no traffic, and no fuel saving.
