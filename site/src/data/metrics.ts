/**
 * The ONLY door to the project's numbers. Everything shown on the site comes
 * from results/metrics.json, read here at build time. Rows are looked up by
 * name, so if the file changes shape the build fails instead of showing a
 * wrong number.
 */
import raw from "../../../results/metrics.json";

function pick<T>(rows: readonly T[], test: (r: T) => boolean, what: string): T {
  const row = rows.find(test);
  if (!row) throw new Error(`results/metrics.json: missing ${what}`);
  return row;
}

const byMethod = <T extends { method: string }>(rows: readonly T[], method: string) =>
  pick(rows, (r) => r.method === method, `row "${method}"`);

export const metrics = raw;
export const dataset = raw.dataset;
export const versions = raw.versions;
export const v3 = pick(raw.versions, (v) => v.version === "v3", "version v3");
export const verification = raw.verification;
export const published = raw.published_reference;
export const tunedRules = raw.tuned_rules;

export const transfers = {
  handRules: byMethod(raw.v3_test_transfers, "Rules, written by hand"),
  tunedRules: byMethod(raw.v3_test_transfers, "Rules, tuned on validation (fair baseline)"),
  model: byMethod(raw.v3_test_transfers, "Model"),
  top01: byMethod(raw.v3_test_transfers, "Model, top 0.1% reviewed"),
  top05: byMethod(raw.v3_test_transfers, "Model, top 0.5% reviewed"),
};

export const accounts = {
  rules: byMethod(raw.v3_test_accounts, "Rules, tuned"),
  model: byMethod(raw.v3_test_accounts, "Model"),
};

const steps = raw.verification.ablation;
const byStep = (name: string) => pick(steps, (s) => s.step === name, `ablation step "${name}"`);
export const ablation = {
  steps,
  behaviour: byStep("+ recent behaviour"),
  profile: byStep("+ own-profile deviation"),
};

export const threshold = raw.v3_threshold;
export const topFeatures = raw.top_features_gain as [string, number][];
export const limitations = raw.known_limitations;
export const nextSteps = raw.next_steps;

/** Readable names for the feature codes in top_features_gain. */
const FEATURE_NAMES: Record<string, string> = {
  "fmt (payment format)": "Payment format",
  log_amount: "Amount",
  amount_vs_src_usual: "Amount vs. the sender's usual",
  src_new_receivers_7d: "Sender's new receivers (7 days)",
  dst_new_sender_share_7d: "Receiver's share of new senders (7 days)",
  new_pair: "First transfer between the two accounts",
  amount_vs_dst_usual_in: "Amount vs. what the receiver usually gets",
  src_in_risk_7d: "Neighbour risk: money into the sender",
  src_out_risk_7d: "Neighbour risk: money out of the sender",
  dst_out_risk_7d: "Neighbour risk: money out of the receiver",
  dst_in_risk_7d: "Neighbour risk: money into the receiver",
  dst_in_amt_48h: "Money into the receiver (48 hours)",
};
export const featureName = (code: string) => FEATURE_NAMES[code] ?? code;

/** "Model, top 0.1% reviewed" -> "0.1%" (the share comes from the data, not typed here). */
export function reviewedShare(method: string): string {
  const m = /top ([\d.]+%)/.exec(method);
  if (!m) throw new Error(`No reviewed share in "${method}"`);
  return m[1];
}

/** Readable names for the rule codes stored in metrics.json. */
const RULE_NAMES: Record<string, string> = {
  fan_in: "Fan-in structuring",
  pass_through: "Pass-through",
  cycle: "Cycle",
  scatter_gather: "Scatter-gather",
  gather_scatter: "Gather-scatter",
  unusual_amount: "Unusual amount for the account",
};
export const ruleName = (code: string) => RULE_NAMES[code] ?? code;
