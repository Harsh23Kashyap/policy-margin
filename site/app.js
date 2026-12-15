import { METHODS, BUDGETS, reconstructPolicy, selectPolicy } from "./math.mjs";
const names = {
  plug_in: "Point estimate",
  pointwise_normal: "Pointwise normal",
  bonferroni_normal: "Bonferroni normal",
  simultaneous_hoeffding: "Finite bound",
};
const profiles = {
  favourable_heterogeneity: "Favourable heterogeneity",
  conflicted_heterogeneity: "Conflicting effects",
  near_floor: "Near the retention floor",
  no_sponsorship_gain: "No sponsorship gain",
};
const state = {
  workspace: "desk",
  id: null,
  method: "simultaneous_hoeffding",
  inspect: null,
  note: "",
  search: "",
  filter: "all",
  page: 0,
  step: 0,
  motionOff: false,
};
let index,
  loaded = null,
  token = 0,
  timer = null,
  observer = null,
  undo = null,
  lastWorkspace = null;
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const pp = (v) => (v > 0 ? "+" : "") + (v * 100).toFixed(2) + " pp";
const pct = (v) => (v * 100).toFixed(1) + "%";
const button = (label, attrs = "") => `<button ${attrs}>${label}</button>`;
const root = () => document.getElementById("workspace");
const message = (s) => {
  const el = document.getElementById("message");
  if (el) el.textContent = s;
};
function stop() {
  clearInterval(timer);
  timer = null;
  document.querySelector(".flow")?.classList.remove("playing");
  const el = document.querySelector('[data-action="stop"]');
  if (el) el.disabled = true;
}
async function fetchJson(path, hash) {
  const r = await fetch(path, { cache: "no-store" });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const body = await r.arrayBuffer();
  if (hash) {
    const sum = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", body)),
      (v) => v.toString(16).padStart(2, "0"),
    ).join("");
    if (sum !== hash) throw new Error("Checksum mismatch");
  }
  return JSON.parse(new TextDecoder().decode(body));
}
function view() {
  return {
    id: state.id,
    method: state.method,
    inspect: state.inspect,
    note: state.note,
  };
}
function remember() {
  undo = view();
}
async function loadCase(id, keepUndo = true) {
  if (keepUndo) remember();
  const entry = index.cases.find((c) => c.id === id);
  state.id = id;
  state.inspect = null;
  loaded = null;
  const request = ++token;
  stop();
  render();
  try {
    if (!entry) throw new Error("Unknown saved case");
    const data = await fetchJson(`data/cases/${id}.json`, entry.sha256);
    if (request !== token) return;
    if (
      data.case.id !== id ||
      data.protocol_sha256 !== index.protocol_sha256 ||
      data.source_cases_sha256 !== index.source_cases_sha256
    )
      throw new Error("Source provenance mismatch");
    for (const m of METHODS)
      if (
        selectPolicy(data.case, m, index.critical_values).mask !==
        data.case.selected[m]
      )
        throw new Error("Saved choice failed arithmetic check");
    loaded = data;
    render();
  } catch (error) {
    if (request !== token) return;
    loaded = { error: error.message };
    render();
  }
}
function settings() {
  const entry = index.cases.find((c) => c.id === state.id);
  return entry || index.cases[0];
}
function selectionControls() {
  const entry = settings();
  return `<div class="controls"><label>Authored model<select id="scenario">${Object.entries(
    profiles,
  )
    .map(
      ([key, name]) =>
        `<option value="${key}" ${key === entry.scenario ? "selected" : ""}>${name}</option>`,
    )
    .join(
      "",
    )}</select></label><label>Replicate (1–100)<input type="number" id="replicate" min="1" max="100" step="1" value="${entry.replicate + 1}"></label><fieldset><legend>Held-out observations</legend><div class="inline-controls">${BUDGETS.map((n) => button(n.toLocaleString(), 'data-n="' + n + '" aria-pressed="' + (n === entry.n) + '"')).join("")}</div></fieldset></div><p class="fine" style="margin-top:12px">A saved replay of authored randomizations. Changing the sample size uses a nested evaluation prefix; it does not run a new experiment.</p>`;
}
function frontier(task, chosen, inspected) {
  const xs = task.policies.flatMap((p) => [p.estimated[0], p.truth[0]]);
  const ys = task.policies.flatMap((p) => [
    p.estimated[1],
    p.lower_organic[state.method],
    p.truth[1],
  ]);
  const xmin = Math.min(-0.025, ...xs) - 0.01,
    xmax = Math.max(0.16, ...xs) + 0.015,
    ymin = Math.min(-0.065, ...ys) - 0.01,
    ymax = Math.max(0.03, ...ys) + 0.015;
  const compact = window.innerWidth <= 640;
  const width = compact ? 400 : 580,
    height = compact ? 330 : 374;
  const left = compact ? 80 : 72,
    right = compact ? 376 : 544;
  const bottom = compact ? 260 : 306,
    font = compact ? 16 : 11;
  const x = (v) => left + ((v - xmin) / (xmax - xmin)) * (right - left);
  const y = (v) => bottom - ((v - ymin) / (ymax - ymin)) * (bottom - 48);
  const target = task.policies.find((p) => p.mask === inspected),
    lower = target.lower_organic[state.method];
  let lines = "";
  for (let i = 0; i <= 4; i++) {
    const yy = ymin + ((ymax - ymin) * i) / 4,
      xx = xmin + ((xmax - xmin) * i) / 4;
    lines += `<path d="M${left} ${y(yy)}H${right}" stroke="var(--line)" stroke-width=".5"/><text x="${left - 10}" y="${y(yy) + 4}" text-anchor="end" font-size="${font}">${(100 * yy).toFixed(1)}</text><text x="${x(xx)}" y="${bottom + 24}" text-anchor="middle" font-size="${font}">${(100 * xx).toFixed(1)}</text>`;
  }
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="plot-title plot-desc"><title id="plot-title">Saved candidates under ${esc(names[state.method])}</title><desc id="plot-desc">Horizontal axis sponsored probability change, vertical axis organic probability change, both in percentage points. The dashed floor is minus 5 points. Circles are estimates; the diamond is the inspected policy's known simulation truth. A vertical line joins its organic estimate to its lower bound. Exact values are in the table.</desc>${lines}<path d="M${left} ${y(-0.05)}H${right}" stroke="var(--bad)" stroke-dasharray="6 5"/><text x="${right - 4}" y="${y(-0.05) - 8}" text-anchor="end" font-size="${font}" fill="var(--bad)">Retention floor −5 pp</text>${task.policies.map((p) => `<circle cx="${x(p.estimated[0])}" cy="${y(p.estimated[1])}" r="${p.mask === chosen ? 7 : 4}" fill="${p.passes[state.method] ? "var(--accent)" : "var(--muted)"}" opacity="1"/>`).join("")}<path d="M${x(target.estimated[0])} ${y(lower)}V${y(target.estimated[1])}M${x(target.estimated[0]) - 6} ${y(lower)}h12" stroke="var(--accent)" stroke-width="2"/><circle cx="${x(target.estimated[0])}" cy="${y(target.estimated[1])}" r="11" fill="none" stroke="var(--accent)" stroke-width="2"/><path d="M${x(target.truth[0])} ${y(target.truth[1]) - 6}l6 6-6 6-6-6Z" fill="var(--good)"/><text x="${(left + right) / 2}" y="${height - 9}" text-anchor="middle" font-size="${compact ? 16 : 12}">Sponsored change (pp)</text><text transform="translate(16 ${(48 + bottom) / 2}) rotate(-90)" text-anchor="middle" font-size="${compact ? 16 : 12}">Organic change (pp)</text></svg><div class="plot-legend"><span>● Estimated candidates</span><span>◇ Known simulation truth</span><span>│ ${state.method === "plug_in" ? "No interval" : "Lower organic bound"}</span></div>`;
}
function desk() {
  const head = `<div class="section-head"><div><h2>Read the margin.</h2><p>Choose a guard, inspect its saved decision and compare it with the outcome that is known only in this simulation.</p></div></div>${selectionControls()}`;
  if (!loaded)
    return head + '<p role="status">Loading saved policy evidence…</p>';
  if (loaded.error)
    return (
      head +
      `<div class="error" role="alert"><h3>This case could not be verified.</h3><p>${esc(loaded.error)}. Previous case evidence has been cleared. Review actions are unavailable.</p>${button("Retry", 'data-action="retry"')}${button("Open first saved case", 'data-action="first"')}</div>`
    );
  const t = loaded.case;
  const chosen = t.selected[state.method],
    inspected = state.inspect ?? chosen,
    p =
      t.policies.find((p) => p.mask === inspected) ||
      t.policies.find((p) => p.mask === chosen);
  const selected = p.mask === chosen;
  const lower = p.lower_organic[state.method];
  return (
    head +
    `<div class="method-tabs" role="group" aria-label="Selection guard">${METHODS.map((m) => button(names[m], `data-method="${m}" aria-pressed="${m === state.method}"`)).join("")}</div><div class="desk-grid"><figure class="plot-panel" style="margin:0"><h3>The same candidates, a different margin.</h3>${frontier(t, chosen, p.mask)}<figcaption class="fine">Family of ${t.policies.length} distinct deterministic policies, including the baseline. The chart includes the full lower-bound range. It is not the complete Pareto frontier.</figcaption></figure><aside class="decision"><span class="status">${selected ? "Guard’s selected policy" : "Inspecting another candidate"}</span><h3>${p.mask === 0 ? "Keep the baseline." : `Policy ${p.mask}`}</h3><p>${p.mask === 0 ? "No change is selected. This avoids a violation here, but it also gives up any potential sponsorship gain." : p.passes[state.method] ? "This candidate clears the selected guard’s floor. Its realized population value is available here because the model is authored." : "This candidate does not clear the selected guard’s floor."}</p><dl class="metric-list"><dt>Estimated sponsored change</dt><dd>${pp(p.estimated[0])}</dd><dt>Estimated organic change</dt><dd>${pp(p.estimated[1])}</dd><dt>${state.method === "plug_in" ? "Organic point estimate" : "Organic lower bound"}</dt><dd>${pp(lower)}</dd><dt>Declared floor</dt><dd>−5.00 pp</dd><dt>Known sponsored change</dt><dd>${pp(p.truth[0])}</dd><dt>Known organic change</dt><dd>${pp(p.truth[1])}</dd></dl><div class="assignment" aria-label="Assignment across eight equally weighted authored segments">${Array.from({ length: 8 }, (_, g) => `<div class="${p.mask & (1 << g) ? "treated" : ""}">S${g + 1}<br>${p.mask & (1 << g) ? "Treat" : "Base"}</div>`).join("")}</div><p class="fine">Eight equally weighted segments; ${pct(p.exposure)} receive treatment. These are authored model segments, not people or demographic groups.</p>${p.truth[1] < -0.05 - 1e-12 ? '<p class="outcome-warning">Known floor violation in this simulation. Passing an estimated guard can still be wrong.</p>' : ""}${!selected ? button("Return to selected policy", 'data-action="selected"') : ""}</aside></div><details><summary>All candidates and exact displayed values</summary><div class="table-wrap" tabindex="0" role="region" aria-label="Saved policy values table"><table><thead><tr><th scope="col">Policy</th><th scope="col">Est. sponsored</th><th scope="col">Est. organic</th><th scope="col">Lower bound</th><th scope="col">Passes floor</th><th scope="col">True organic</th></tr></thead><tbody>${t.policies.map((row) => `<tr class="${row.mask === p.mask ? "active" : ""}"><th scope="row">${button("Inspect " + row.mask, `data-inspect="${row.mask}"`)}</th><td>${pp(row.estimated[0])}</td><td>${pp(row.estimated[1])}</td><td>${pp(row.lower_organic[state.method])}</td><td>${row.passes[state.method] ? "Yes" : "No"}</td><td>${pp(row.truth[1])}</td></tr>`).join("")}</tbody></table></div></details>${review()}${flow()}`
  );
}
function review() {
  return `<section class="review"><div><h3>Keep a review with its evidence.</h3><p class="fine">Save this view locally or export the complete saved case, provenance and a separate note. Nothing is sent.</p><label for="note">Your review note</label><textarea id="note" maxlength="4000" placeholder="What would you want to check before using this policy?">${esc(state.note)}</textarea><div class="actions">${button("Save locally", 'data-action="save"')}${button("Restore", 'data-action="restore"')}${button("Undo view", 'data-action="undo" ' + (!undo ? "disabled" : ""))}${button("Clear saved review", 'data-action="clear"')}${button("Export this review", 'class="primary" data-action="export"')}</div></div><div><h3>What the guard does not promise.</h3><p class="fine">Normal intervals are approximations. The finite bound assumes independent training, iid evaluation and bounded outcomes. Its confidence level concerns one finite candidate family, not operational traffic or every task in this study.</p><p class="fine">The unchanged baseline has an exact zero paired change. The oracle is restricted to this same learned family. No causal forest, XGBoost policy or original field-data result is reproduced here.</p></div></section>`;
}
function flow() {
  return `<section class="flow" aria-label="How a policy is selected"><h3>From a candidate to a choice.</h3><div id="flow-drawing"></div><p id="flow-caption"></p><div class="actions">${button(state.motionOff ? "One static step" : "Play explanation", 'data-action="play"')}${button("Stop", 'data-action="stop" disabled')}${button("Next static step", 'data-action="next"')}</div></section>`;
}
const stepText = [
  "Start with independent training data.",
  "Learn a finite candidate family before evaluation.",
  "Measure policy changes on independent randomized observations.",
  "Apply the organic lower bound, then choose by estimated sponsorship gain.",
];
function updateFlow() {
  const el = document.getElementById("flow-drawing");
  if (!el) return;
  const narrow = window.innerWidth < 640;
  const positions = narrow
    ? [
        [8, 8],
        [180, 8],
        [8, 100],
        [180, 100],
      ]
    : [
        [8, 8],
        [180, 8],
        [352, 8],
        [524, 8],
      ];
  el.innerHTML = `<svg viewBox="0 0 ${narrow ? 350 : 696} ${narrow ? 188 : 94}" role="img" aria-label="Selection explanation, step ${state.step + 1} of 4">${positions.map(([x, y], i) => `<g class="${i === state.step ? "active-step" : ""}" transform="translate(${x},${y})"><rect width="164" height="76" rx="2" fill="${i === state.step ? "var(--accent)" : "var(--paper)"}" stroke="var(--line)"/><text x="12" y="24" font-size="11">0${i + 1}</text><text x="12" y="52" font-size="13">${["Train", "Fix candidates", "Evaluate", "Guard & choose"][i]}</text></g>`).join("")}</svg>`;
  document.getElementById("flow-caption").textContent = stepText[state.step];
}
function aggregates(n) {
  return index.summary.by_scenario_and_n.filter((r) => r.n === n);
}
function meanMetric(n, method, key) {
  return aggregates(n).reduce((sum, r) => sum + r.methods[method][key], 0) / 4;
}
function bars(title, key, n) {
  return `<div class="result-box"><h3>${title}</h3><p class="fine">400 tasks; equally weighted authored models. Full scale 0–100%.</p>${METHODS.map((m) => `<div class="metric-bar"><span>${names[m]}</span><div class="bar-shell"><span style="width:${meanMetric(n, m, key) * 100}%"></span></div><strong>${pct(meanMetric(n, m, key))}</strong></div>`).join("")}</div>`;
}
function results() {
  const n = settings().n;
  let filtered = index.cases.filter((c) => c.n === n);
  const query = state.search.trim().toLowerCase();
  if (query)
    filtered = filtered.filter((c) =>
      (c.id + " " + profiles[c.scenario]).toLowerCase().includes(query),
    );
  if (state.filter !== "all")
    filtered = filtered.filter((c) =>
      state.filter === "violation"
        ? c.summary.pointwise_normal.selected_violation
        : c.summary.simultaneous_hoeffding.baseline_selected,
    );
  const pages = Math.max(1, Math.ceil(filtered.length / 8));
  state.page = Math.min(state.page, pages - 1);
  const rows = filtered.slice(state.page * 8, state.page * 8 + 8);
  return `<div class="section-head"><div><h2>The margin has two costs.</h2><p>Count floor violations and forgone changes together. A guard that always chooses the baseline can avoid violations without delivering a gain.</p></div></div><fieldset><legend>Saved evaluation observations</legend><div class="inline-controls">${BUDGETS.map((v) => button(v.toLocaleString(), `data-n="${v}" aria-pressed="${v === n}"`)).join("")}</div></fieldset><div class="results-grid">${bars("Selected-policy floor violations", "selected_violation", n)}${bars("Unchanged baseline selected", "baseline_selected", n)}</div><p class="fine" id="results-caption">Actual authored-population changes, averaged over 400 tasks. The oracle is restricted to the same learned deterministic family.</p><div class="table-wrap" tabindex="0" role="region" aria-label="Saved policy values table"><table aria-labelledby="results-caption"><thead><tr><th scope="col">Method</th><th scope="col">Violations</th><th scope="col">Baseline choices</th><th scope="col">Sponsored change</th><th scope="col">Organic change</th></tr></thead><tbody>${[...METHODS, "oracle"].map((m) => `<tr><th scope="row">${names[m] || "Same-family oracle"}</th><td>${Math.round(400 * meanMetric(n, m, "selected_violation"))}/400</td><td>${Math.round(400 * meanMetric(n, m, "baseline_selected"))}/400</td><td>${pp(meanMetric(n, m, "true_sponsored_gain"))}</td><td>${pp(meanMetric(n, m, "true_organic_change"))}</td></tr>`).join("")}</tbody></table></div><details><summary>The frozen primary comparison and its limits</summary><p>At n = 4,096 the paired selected-violation difference, finite bound minus pointwise normal, is −3.00 percentage points. The stratified replicate-bootstrap 95% interval is [−4.75, −1.50] points. The finite bound chooses the baseline in all 400 tasks. Bonferroni also has zero observed violations and chooses nonbaseline in 340 tasks. This does not establish the finite bound’s practical superiority. Other sample sizes are prespecified secondary comparisons using nested evaluation prefixes.</p></details><section style="margin-top:40px"><h3>Find a saved task.</h3><div class="search-controls"><label>Search task or model<input id="search" type="search" value="${esc(state.search)}" placeholder="Try near floor or s1-r010"></label><label>Show<select id="result-filter"><option value="all">All tasks</option><option value="violation" ${state.filter === "violation" ? "selected" : ""}>Pointwise floor violations</option><option value="baseline" ${state.filter === "baseline" ? "selected" : ""}>Finite-bound baseline choices</option></select></label>${button("Clear filters", 'data-action="filters-clear"')}</div><p class="fine" style="margin-top:16px">${filtered.length} of 400 tasks at this sample size.</p><div class="case-list">${rows.length ? rows.map((c) => `<article class="case-item"><p>${profiles[c.scenario]}<small>Replicate ${c.replicate + 1} · ${c.id}<br>Pointwise ${c.summary.pointwise_normal.selected_violation ? "violates floor" : "meets floor in truth"} · finite bound ${c.selected.simultaneous_hoeffding === 0 ? "baseline" : "nonbaseline"}</small></p>${button("Inspect", `data-case="${c.id}"`)}</article>`).join("") : "<div><h3>No tasks match.</h3><p>Clear filters to see all saved tasks.</p></div>"}</div><div class="pagination">${button("Previous tasks", 'data-page="-1" ' + (state.page === 0 ? "disabled" : ""))}<span>Page ${state.page + 1} of ${pages}</span>${button("Next tasks", 'data-page="1" ' + (state.page === pages - 1 ? "disabled" : ""))}</div></section>`;
}
function source() {
  return `<div class="section-head"><div><h2>What was actually tested?</h2><p>A separate finite-family selection study, motivated by the paper’s distinction between learning policies and evaluating them on held-out observations.</p></div></div><div class="source-grid"><div><h3>The source paper</h3><p>Omid Rafieian, Anuj Kapoor and Amitt Sharma, <a href="https://omidraf.github.io/data/MOP.pdf">Multiobjective Personalization of Marketing Interventions</a>, Marketing Science 44(2), 457–477 (2025), DOI 10.1287/mksc.2023.0122.</p><p>The paper combines causal estimates and policy learning with scalarization. Its experimental example studies competing sponsored and organic consumption outcomes. The text, references and ten main figures were read. Supplementary proofs and data remain blocked and unread.</p><h3>The independent extension</h3><p>Once a candidate family is learned, a reader may choose among its policies subject to an outcome floor. This work compares ordinary point estimates, pointwise and Bonferroni-normal margins, and a standard finite-sample Hoeffding union bound. It tests the cost of caution as well as false passes.</p><details open><summary>Frozen simulation and controls</summary><p>Four authored models, eight equally weighted segments, independent binary sponsored and organic outcomes conditional on segment and assignment. Treatment probability is one half. Each of 400 training tasks uses 4,096 observations to form 501 weight settings and deduplicate deterministic policies. Each independent evaluation stream is inspected at 512, 4,096 and 32,768 observations. These are simulated event probabilities, not original ad/video units.</p><p>Paired IPS relative to baseline: D=2π(X)(2W−1)Y, bounded in [−2, 2]. A nonbaseline candidate passes the finite guard when its organic mean minus √(8log(M/0.05)/n) is at least −0.05, where M is the number of distinct nonbaseline candidates. The known baseline is always feasible.</p></details><details><summary>What the confidence claim means</summary><p>The finite bound has a conditional finite-family guarantee under independent training and iid bounded evaluation. It is standard concentration plus a union bound. Normal margins use sample variance and are approximate. There is no claim across all 1,200 tasks jointly, under distribution shift or on operational traffic. The simulated oracle knows authored population means, but is restricted to the same learned deterministic family.</p></details><details><summary>Independent checks and fresh reproduction</summary><p>A separate checker regenerates all 400 random streams, reconstructs every 501-weight candidate map, 1,200 cases and 6,000 method decisions, and checks the primary bootstrap. 32 hash-selected cases additionally reconstruct 516 outcome/mask calculations directly from individual observations. A fresh complete run and checker reproduced five output/proof files byte for byte.</p><p>Browser arithmetic reconstructs 9,192 policy rows and 4,800 non-oracle choices from the saved sufficient counts. Normal critical values are supplied by Python statistics; the browser does not independently estimate those quantiles.</p></details><details><summary>Reading and publication boundaries</summary><p>The article’s main text and figures were read. Publisher supplementary access returned a challenge; the appendix and field records were not acquired. No causal forest, XGBoost, original experimental outcomes or covered-area proportion was reproduced. The linked copyrighted paper is not redistributed. Fonts retain their source and license notices. Simulation code and computed evidence are separately inspectable in the repository.</p></details></div><aside><h3>Keep the limits visible.</h3><ul><li>Authored models, not field observations.</li><li>Zero observed violations is not zero risk.</li><li>A baseline choice has zero change and zero gain.</li><li>Bonferroni is a stronger comparison than a point estimate alone.</li><li>A finite learned family is not the full Pareto frontier.</li><li>No new estimator or operational safety certificate.</li></ul><p class="fine">Protocol SHA-256<br><code>${index.protocol_sha256}</code></p><a href="https://github.com/Harsh23Kashyap/policy-margin">Inspect code and saved evidence</a></aside></div>`;
}
function render() {
  stop();
  observer?.disconnect();
  const el = root();
  if (!el) return;
  lastWorkspace = el;
  el.setAttribute("contenteditable", "false");
  el.setAttribute("aria-busy", String(!loaded && state.workspace === "desk"));
  el.innerHTML =
    state.workspace === "desk"
      ? desk()
      : state.workspace === "results"
        ? results()
        : source();
  document.querySelectorAll("[data-workspace]").forEach((b) => {
    if (b.dataset.workspace === state.workspace)
      b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  updateFlow();
  const flowEl = document.querySelector(".flow");
  if (flowEl) {
    observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting) stop();
      },
      { threshold: 0.05 },
    );
    observer.observe(flowEl);
  }
}
function newSetting({
  scenario = settings().scenario,
  replicate = settings().replicate,
  n = settings().n,
} = {}) {
  const entry = index.cases.find(
    (c) => c.scenario === scenario && c.replicate === replicate && c.n === n,
  );
  if (!entry) {
    message("Choose a replicate from 1 to 100.");
    render();
    return;
  }
  state.page = 0;
  loadCase(entry.id);
}
function valid() {
  return loaded && !loaded.error;
}
function save() {
  if (!valid()) return;
  try {
    localStorage.setItem(
      "policy-margin-review",
      JSON.stringify({
        version: 1,
        protocol: index.protocol_sha256,
        view: view(),
      }),
    );
    message("Review saved in this browser.");
  } catch {
    message("Browser storage is unavailable. You can still export the review.");
  }
}
async function restore(value) {
  if (
    !value ||
    !index.cases.some((c) => c.id === value.id) ||
    !METHODS.includes(value.method) ||
    typeof value.note !== "string" ||
    value.note.length > 4000
  )
    throw new Error("Saved view is invalid");
  remember();
  state.method = value.method;
  state.note = value.note;
  await loadCase(value.id, false);
  state.inspect =
    Number.isInteger(value.inspect) &&
    loaded?.case?.policies.some((p) => p.mask === value.inspect)
      ? value.inspect
      : null;
  render();
}
function exportReview() {
  if (!valid()) return;
  const data = {
    kind: "Policy / Margin review",
    label: index.label,
    saved_evidence: loaded,
    review: {
      ...view(),
      chosen_policy: selectPolicy(
        loaded.case,
        state.method,
        index.critical_values,
      ),
    },
    scope:
      "Authored simulation, not original advertising data or an operational deployment certificate.",
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2) + "\n"], {
      type: "application/json",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "policy-margin-review.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  message("Review export prepared.");
}
document.addEventListener("input", (e) => {
  if (e.target.id === "note") state.note = e.target.value;
});
document.addEventListener("change", (e) => {
  if (!index) return;
  const t = e.target;
  if (t.id === "scenario") newSetting({ scenario: t.value });
  if (t.id === "replicate") newSetting({ replicate: Number(t.value) - 1 });
  if (t.id === "search") {
    state.search = t.value;
    state.page = 0;
    render();
  }
  if (t.id === "result-filter") {
    state.filter = t.value;
    state.page = 0;
    render();
  }
  if (t.id === "dark")
    document.documentElement.classList.toggle("dark", t.checked);
  if (t.id === "motion-off") {
    state.motionOff = t.checked;
    document.documentElement.classList.toggle("motion-off", t.checked);
    stop();
    render();
  }
});
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b || !index) return;
  if (b.dataset.workspace) {
    state.workspace = b.dataset.workspace;
    render();
    return;
  }
  if (b.dataset.n) {
    newSetting({ n: Number(b.dataset.n) });
    return;
  }
  if (b.dataset.method) {
    remember();
    state.method = b.dataset.method;
    state.inspect = null;
    render();
    return;
  }
  if (b.dataset.inspect) {
    state.inspect = Number(b.dataset.inspect);
    render();
    return;
  }
  if (b.dataset.case) {
    state.workspace = "desk";
    await loadCase(b.dataset.case);
    root()?.focus();
    return;
  }
  if (b.dataset.page) {
    state.page += Number(b.dataset.page);
    render();
    return;
  }
  const action = b.dataset.action;
  if (action === "retry") loadCase(state.id, false);
  if (action === "first") loadCase(index.cases[0].id);
  if (action === "selected") {
    state.inspect = null;
    render();
  }
  if (action === "filters-clear") {
    state.search = "";
    state.filter = "all";
    state.page = 0;
    render();
  }
  if (action === "save") save();
  if (action === "restore")
    try {
      const data = JSON.parse(localStorage.getItem("policy-margin-review"));
      if (!data) {
        message("No saved review in this browser.");
        return;
      }
      if (data.protocol !== index.protocol_sha256)
        throw new Error("Different study protocol");
      await restore(data.view);
      message("Saved review restored.");
    } catch (error) {
      message("Could not restore this review: " + error.message);
    }
  if (action === "undo" && undo) {
    const previous = undo;
    await restore(previous);
    message("Previous view restored.");
  }
  if (action === "clear")
    try {
      localStorage.removeItem("policy-margin-review");
      message(
        "Saved review cleared. The current view and study data are unchanged.",
      );
    } catch {
      message("Browser storage could not be cleared.");
    }
  if (action === "export") exportReview();
  if (action === "stop") stop();
  if (action === "next") {
    stop();
    state.step = (state.step + 1) % 4;
    updateFlow();
  }
  if (action === "play") {
    stop();
    if (
      state.motionOff ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      state.step = (state.step + 1) % 4;
      updateFlow();
      return;
    }
    state.step = 0;
    updateFlow();
    document.querySelector('[data-action="stop"]').disabled = false;
    document.querySelector(".flow")?.classList.add("playing");
    timer = setInterval(() => {
      state.step++;
      updateFlow();
      if (state.step >= 3) stop();
    }, 900);
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stop();
});
window.addEventListener("resize", () => {
  stop();
  updateFlow();
});
matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", stop);
new MutationObserver(() => {
  const el = root();
  if (index && el && el !== lastWorkspace) render();
}).observe(document.body, { childList: true, subtree: true });
try {
  index = await fetchJson("data/index.json");
  if (index.cases.length !== 1200 || !index.critical_values)
    throw new Error("Invalid study index");
  const requested = new URLSearchParams(location.search).get("case");
  state.id =
    requested ||
    index.cases.find(
      (c) => c.n === 4096 && c.summary.pointwise_normal.selected_violation,
    )?.id ||
    index.cases[0].id;
  await loadCase(state.id, false);
} catch (error) {
  root().setAttribute("aria-busy", "false");
  root().innerHTML = `<div class="error" role="alert"><h2>The study could not be loaded.</h2><p>${esc(error.message)}. Reload the page to try again.</p><a href="./">Reload study</a></div>`;
}

matchMedia("(max-width:640px)").addEventListener("change", () => {
  if (index) render();
});
