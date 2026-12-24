// Shared constants and types for the simulated (fictional) car model.
// Every view reads from this one model, so the numbers always agree.

export type Compound = 'soft' | 'medium' | 'hard' | 'intermediate' | 'wet';
export const COMPOUNDS: Compound[] = ['soft', 'medium', 'hard', 'intermediate', 'wet'];

export interface Setup {
  frontWing: number; // degrees, 0-30
  rearWing: number; // degrees, 0-30
  suspension: number; // stiffness, 1-10
  brakeBalance: number; // percent of braking on the front, 50-70
  tirePressure: number; // bar, 1.6-2.4
  compound: Compound;
  wetness: number; // track wetness percent, 0-100
}

export const BASELINE: Setup = {
  frontWing: 15,
  rearWing: 18,
  suspension: 5,
  brakeBalance: 58,
  tirePressure: 1.9,
  compound: 'medium',
  wetness: 0,
};

export interface CompoundInfo {
  label: string;
  color: string;
  mu: number; // peak grip coefficient in ideal conditions
  center: number; // ideal tire temperature, deg C
  halfWidth: number; // half-width of the working window, deg C
  wear: number; // wear per lap at average load
  wetSensitivity: number; // grip lost at 100% wetness
  heat: number; // heating multiplier (intermediates run hotter on dry track)
}

export const COMPOUND_INFO: Record<Compound, CompoundInfo> = {
  soft: { label: 'Soft', color: '#ff3b3b', mu: 1.8, center: 90, halfWidth: 14, wear: 0.034, wetSensitivity: 0.6, heat: 1.0 },
  medium: { label: 'Medium', color: '#ffd23f', mu: 1.7, center: 90, halfWidth: 14, wear: 0.024, wetSensitivity: 0.6, heat: 1.0 },
  hard: { label: 'Hard', color: '#f2f2f2', mu: 1.6, center: 92, halfWidth: 14, wear: 0.017, wetSensitivity: 0.6, heat: 1.0 },
  intermediate: { label: 'Intermediate', color: '#3ddc84', mu: 1.5, center: 68, halfWidth: 12, wear: 0.03, wetSensitivity: 0.2, heat: 1.5 },
  wet: { label: 'Wet', color: '#3aa0ff', mu: 1.3, center: 52, halfWidth: 12, wear: 0.026, wetSensitivity: 0.2, heat: 1.0 },
};

export const G = 9.81;
export const RHO = 1.225; // air density, kg/m^3
export const AREA = 1.5; // frontal area, m^2
export const BASE_MASS = 740; // car plus driver, kg, before fuel
export const MAX_POWER = 750000; // watts
export const MAX_THRUST = 16000; // newtons at low speed
export const ROLLING = 0.015; // rolling resistance coefficient
export const AMBIENT = 25; // deg C on a dry track
export const WET_COOLING = 12; // extra cooling at full wetness, deg C
export const HEAT_RATE = 10; // tire heating per unit load, deg C per second
export const COOL_BASE = 0.035; // cooling coefficient
export const COOL_SPEED = 0.0015; // extra cooling per m/s of speed
export const LOAD_SCALE = 25; // acceleration (m/s^2) that counts as full tire load
export const FUEL_BURN = 1.6; // kg per lap
export const PRED_FUEL = 60; // fuel used for predicted lap times, kg
export const PIT_LOSS = 22; // seconds lost in a pit stop
export const COLD_PENALTY = 0.8; // seconds lost on the first lap of a stint
export const TRACK_SAMPLES = 400;
export const GEAR_TOP = [22, 34, 45, 56, 67, 78, 89, 100]; // top speed of each gear, m/s
