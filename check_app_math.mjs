import fs from "node:fs";
import assert from "node:assert/strict";
import { reconstructPolicy, selectPolicy, METHODS } from "./site_math.mjs";
const index = JSON.parse(
  fs.readFileSync(new URL("./site/data/index.json", import.meta.url), "utf8"),
);
let policies = 0,
  decisions = 0;
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} != ${b}`);
for (const entry of index.cases) {
  const { case: task } = JSON.parse(
    fs.readFileSync(
      new URL(`./site/data/cases/${entry.id}.json`, import.meta.url),
      "utf8",
    ),
  );
  for (const row of task.policies) {
    const value = reconstructPolicy(task, row.mask, index.critical_values);
    value.estimated.forEach((v, j) => close(v, row.estimated[j]));
    value.se.forEach((v, j) => close(v, row.se[j]));
    for (const method of METHODS) {
      close(value.lower[method], row.lower_organic[method]);
      assert.equal(value.passes[method], row.passes[method]);
    }
    policies++;
  }
  for (const method of METHODS) {
    assert.equal(
      selectPolicy(task, method, index.critical_values).mask,
      task.selected[method],
    );
    decisions++;
  }
}
assert.throws(() => selectPolicy({}, "unknown", {}));
assert.throws(() => reconstructPolicy({ evaluation_n: 100 }, 256, {}));
const proof = {
  passed: true,
  cases: index.cases.length,
  all_nonoracle_policy_choices: decisions,
  policy_count_reconstructions: policies,
  scope:
    "Pure browser arithmetic. Normal critical values are supplied by Python statistics, not independently approximated here. No rendered or hosted audit.",
};
fs.writeFileSync(
  new URL("./APP_MATH_CHECK.json", import.meta.url),
  JSON.stringify(proof, null, 2) + "\n",
);
console.log(proof);
