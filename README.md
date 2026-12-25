# ApexLab

ApexLab is a browser-based race engineering simulator. You set up a fictional car, test it in a virtual wind tunnel, watch it lap a fictional circuit, and plan race strategy.

All numbers come from a simplified teaching model. The car, team, and track are fictional, and the data is not real Formula One telemetry.

## Views

| View | What you can do |
| --- | --- |
| Garage | Rotate the car and click each part to read what it does. |
| Circuit | Watch the car drive a live lap with telemetry and charts. Pause, restart, and run at 1x, 2x, or 4x. Switch between chase, side, top, and free cameras. Save two setups as A and B to compare their lap times and speed traces. Download the full session as a telemetry file. |
| Wind tunnel | Change the wind speed and see airflow particles, streamlines, or smoke. Force arrows and readouts show downforce, drag, and aero balance. |
| Strategy | Compare three race plans, move pit stops, change tire compounds, add rain, and see predicted finishing times. An optimizer searches one-stop and two-stop plans. |

The setup panel on the left and the live telemetry on the right stay on screen in every view. Use **Guided demo** to see the main features in about 40 seconds.

**Vertical recording** hides the side panels and shows the car in a centered 9:16 frame, for screen recordings.

Telemetry shows each tire separately (front left, front right, rear left, rear right) with its temperature and wear. Tires on the outside of a turn carry more load and run hotter.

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
- **Live loop.** The car advances along the solved speed profile at the current game speed. Each tire's wear and temperature update each step, and the outside tires in a turn take more load. The profile is re-solved at each lap start and whenever the setup changes. Grip is set per tire, from that tire's own wear and temperature. Along the lap, grip is the load-weighted average of the four tires, so uneven wear costs time. Race planning and the setup panel use one shared wear value per car.
- **Rules in the model.** Wing downforce and drag both grow with the square of speed. Softer tires grip more and wear faster. Tires lose grip outside their temperature window. Fuel adds weight. Too much front brake balance locks the front tires. Rain cuts grip, most of all on slicks.
- **Strategy.** Each lap uses the tire wear, fuel load, and weather for that lap. A pit stop costs 22 seconds, and the first lap on new tires costs 0.8 seconds more. Dry races must use two different dry compounds. The optimizer caches lap solutions, so a full search takes well under a second.

### Tracks

- **Street** (the default) is about 4.5 km with three tight hairpins.
- **Fast** (`?track=fast`) is about 5.9 km with more and sweeper corners. Less wing is faster on it, which shows the real trade-off between cornering grip and drag on the straights.

The header link switches tracks. The page reloads, because the choice is read once at load.

### Shareable setups

The setup is kept in the web address (for example `?fw=8&rw=10&c=hard`), and it updates as you change the sliders. Use **Copy setup link** in the header to share it. Values outside the slider ranges are clamped, and anything missing uses the baseline.

### Checks

`npm test` runs the model checks in `tests/model.test.ts`. They cover the lap times and aero figures of both cars, the tire windows, the wing trade-off on both tracks, the setup links, and race planning.

### Telemetry file

The Circuit view's **Download telemetry** button saves the full session as a comma-separated file (opens in any spreadsheet app) with one row every 0.1 seconds. The first line holds the column names:

| Column | Meaning |
| --- | --- |
| `t` | Time since the session started, in seconds |
| `lap` | Lap number |
| `distance` | Distance travelled around the lap, in metres |
| `speedKmh` | Speed, in kilometres per hour |
| `gear` | Gear selected |
| `rpm` | Engine speed, in revolutions per minute |
| `throttle` | Throttle opening, from 0 to 100 percent |
| `brake` | Brake pressure, from 0 to 100 percent |
| `longG` / `latG` | Longitudinal (braking and acceleration) and lateral (cornering) acceleration, in multiples of gravity |
| `tFL`, `tFR`, `tRL`, `tRR` | Tire temperature for front left, front right, rear left and rear right, in degrees Celsius |
| `wearFL`, `wearFR`, `wearRL`, `wearRR` | Tire wear for each corner, from 0 (new) to 1 (fully worn) |
| `fuelKg` | Fuel remaining, in kilograms |

The file is simulated data only.

### Two car versions

The app has two car profiles, both defined in `src/sim/types.ts`:

- **Teaching** (the default) is the original simplified car. Its numbers are unchanged from the first version.
- **Realistic** (`?car=realistic`) uses figures closer to published Formula One numbers. The header link switches between them. The page reloads, because the choice is read once at load.

| Figure | Teaching | Realistic | Reference point |
| --- | --- | --- | --- |
| Downforce at 250 km/h | about 0.8 times car weight | about 2.1 times car weight | Published figures put downforce near the car's weight at about 150 km/h, and it grows with speed squared |
| Drag coefficient at baseline wings | 1.43 | 0.99 | Formula One cars sit within roughly 0.7 to 1.1 |
| Mass before fuel | 740 kg | 770 kg | Recent minimum weights are around 770 to 800 kg |
| Medium tire window | 76 to 104 °C | 96 to 124 °C | Older published windows for medium were about 105 to 135 °C |
| Top speed at baseline | 296 km/h | 329 km/h | Monaco's recorded top speed is about 285 to 290 km/h, and faster tracks reach more |
| Predicted lap at baseline, same track | 1:24.47 | 1:13.71 | Not a like-for-like comparison, because the car and track are fictional |

**Known gap in the realistic car.** On this track, adding wing still makes the lap a little faster all the way up to the maximum. In the teaching car, the best wing sits in the middle. Real cars show the trade-off on fast tracks, where drag costs more on the straights. This track doesn't reward that, so the realistic car's wing setting always looks best at the top of its range. Adding a fast track would show the trade-off.

The aero coefficients are `clBase`, `clSlope`, `cdBase`, and `cdSlope` in each profile. Tire compounds, including grip, temperature window, and wear rate, are in `COMPOUND_INFO`. The realistic profile shifts the dry windows with `dryTempShift`. Track shape is in `src/sim/track.ts`. The track is about 4.5 km long.

## Performance notes

- Physics runs in one loop outside React state.
- Charts update about 10 times per second, and history is capped at 24 seconds of samples.
- Particle counts can be lowered in `src/views/WindTunnel.tsx` if the wind tunnel feels slow.

## Limits

- The wind tunnel flow uses a sphere-shaped potential flow around the body, so the visuals are a teaching aid. The forces come from the aero model.
- Race planning uses one shared wear value for all four tires, so per-tire wear is not part of the race simulation.
- Race strategy assumes no safety cars, no traffic, and no fuel saving.
