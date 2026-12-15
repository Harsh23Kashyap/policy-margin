export const METHODS = [
  "plug_in",
  "pointwise_normal",
  "bonferroni_normal",
  "simultaneous_hoeffding",
];
export const BUDGETS = [512, 4096, 32768];
export function reconstructPolicy(task, mask, criticalValues) {
  if (
    !Number.isInteger(mask) ||
    mask < 0 ||
    mask > 255 ||
    !BUDGETS.includes(task.evaluation_n)
  )
    throw new Error("Invalid saved policy settings");
  const n = task.evaluation_n;
  const h = task.sufficient.successes;
  const estimated = [],
    se = [];
  for (let j = 0; j < 2; j++) {
    let positive = 0,
      negative = 0;
    for (let g = 0; g < 8; g++)
      if (mask & (1 << g)) {
        positive += h[g][1][j];
        negative += h[g][0][j];
      }
    const sum = 2 * (positive - negative),
      squares = 4 * (positive + negative);
    estimated.push(sum / n);
    se.push(Math.sqrt(Math.max(0, (squares - (sum * sum) / n) / (n - 1)) / n));
  }
  const critical = criticalValues[String(task.nonzero_family_size)];
  if (!critical) throw new Error("Unknown critical value");
  const lower = {
    plug_in: estimated[1],
    pointwise_normal: estimated[1] - critical.pointwise_normal * se[1],
    bonferroni_normal: estimated[1] - critical.bonferroni_normal * se[1],
    simultaneous_hoeffding:
      estimated[1] -
      Math.sqrt((8 * Math.log(task.nonzero_family_size / 0.05)) / n),
  };
  if (mask === 0) for (const method of METHODS) lower[method] = 0;
  return {
    mask,
    estimated,
    se,
    lower,
    passes: Object.fromEntries(METHODS.map((m) => [m, lower[m] >= -0.05])),
  };
}
export function selectPolicy(task, method, criticalValues) {
  if (!METHODS.includes(method)) throw new Error("Unknown guard");
  const candidates = task.policies
    .map((row) => reconstructPolicy(task, row.mask, criticalValues))
    .filter((row) => row.passes[method]);
  const bits = (m) => m.toString(2).replaceAll("0", "").length;
  candidates.sort(
    (a, b) =>
      b.estimated[0] - a.estimated[0] ||
      bits(a.mask) - bits(b.mask) ||
      a.mask - b.mask,
  );
  if (!candidates.length) throw new Error("Missing all-control fallback");
  return candidates[0];
}
