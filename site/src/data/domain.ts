/**
 * Domain facts used in explanations and in the simulated demo. These are NOT
 * model results (those live only in results/metrics.json, via metrics.ts).
 */

/** USD reporting threshold; same value as THRESHOLD in model/sentinel/features.py. */
export const REPORTING_LIMIT_USD = 10_000;

/** Demo pattern search (simulated accounts only). */
export const DEMO_RULES = {
  /** a fan-in counts transfers in [floor, limit) */
  structuringFloorUsd: 8_000,
  minFanInSenders: 5,
  /** the mule must forward the money within this many hours */
  fanOutWindowH: 48,
  /** a cycle must close within this many hours */
  cycleWindowH: 72,
  maxCycleHops: 6,
  /** each hop of a cycle stays within ±20% of the first amount */
  cycleAmountTolerance: 0.2,
};

export const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
