# Policy / Margin

Inspect what a policy-selection guard costs as well as what it prevents. This workbench replays a completed simulation: compare uncertainty margins, inspect individual candidate policies, review known population outcomes and export a note with the saved evidence.

**These are authored models, not records from the source paper's advertising experiment.** A finite learned candidate family is not the complete Pareto frontier.

## Finding

At 4,096 held-out observations, pointwise-normal selection violated the organic-retention floor in **12 of 400 tasks**. A simultaneous Hoeffding guard had zero violations, but selected the unchanged baseline in **all 400 tasks** and delivered no sponsorship gain.

The stronger Bonferroni-normal control also had zero observed violations, selected a non-baseline policy in **340 tasks**, and retained a mean sponsored-event probability gain of **0.0425**. The finite bound showed no empirical safety advantage over that control at the primary sample size. Normal intervals are approximate; zero observed violations is not proof of zero operational risk.

The paired primary violation-rate difference is −3.00 percentage points, with a stratified replicate-bootstrap 95% interval of [−4.75, −1.50] points. The interval describes repeated randomizations of these four authored models; it is not a confidence interval for an advertising population. All prespecified sizes, controls, baseline choices and gains remain in [FINDINGS.md](FINDINGS.md).

## Open locally

```sh
python3 -m http.server 8000 --directory site
```

Open http://127.0.0.1:8000/. The choice desk compares four guards at three saved evaluation sizes. The results workspace separates violations, unchanged-baseline choices and gains. Paper/proof explains the source, checks and limits.

Case files are loaded on demand and checked against their saved hashes. Missing or altered evidence clears the prior case and blocks its review actions until recovery. Notes and saved views stay in the browser unless downloaded. Review JSON contains the full saved case, provenance and a separate note. The optional presentation HTML export is explicitly static, with inactive controls.

## Reproduce and check

Python 3.14, NumPy 2.4.4 and Node 22 are used. Install the one scientific dependency in an isolated environment:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python run_study.py new-review
.venv/bin/python check_study.py new-review
.venv/bin/python compare_fresh.py new-review
.venv/bin/python verify_release.py
.venv/bin/python verify_projection.py
node check_app_math.mjs
```

The output directory must not exist. Preserve first failures and original outcomes; do not replace the original files to obtain a passing comparison. Four authored eight-segment Bernoulli models, 100 independent training/evaluation streams each and three nested evaluation sizes produce 1,200 cases. Training uses 501 scalarization weights, deduplicates deterministic policies and adds a known all-control fallback. The same-family oracle is a diagnostic, not a deployable competitor or a full-policy-space optimum.

The independent checker regenerates every random stream and exact candidate map, reconstructs all 6,000 method decisions and the primary bootstrap, and directly checks 516 outcome/mask IPS calculations across 32 hash-selected cases. The local fresh run reproduced five scientific/proof files byte for byte. Linux reproduction also passes the original independent checker; a platform-specific normal-quantile difference affects only Bonferroni lower-bound last bits (maximum 5.56e-17), with all decisions and aggregate results exact. See [publication notes](PUBLICATION_NOTES.md). The browser module checks 4,800 non-oracle choices and 9,192 policy rows. Its normal critical values come from Python statistics; it does not independently derive normal quantiles.

[PROTOCOL.json](PROTOCOL.json), [SCIENTIFIC_SEAL.json](SCIENTIFIC_SEAL.json) and [REPRODUCTION.json](REPRODUCTION.json) preserve the original specification, scientific bytes and fresh-repeat evidence. Protocol commit e37b715 preceded runner 73bd403, checker 2a65616 and first outcomes b37140c. These are private execution chronology identifiers, not commits in this curated snapshot or an external preregistration.

## Paper and limits

Omid Rafieian, Anuj Kapoor and Amitt Sharma, [Multiobjective Personalization of Marketing Interventions](https://omidraf.github.io/data/MOP.pdf), Marketing Science 44(2), 457–477 (2025), DOI 10.1287/mksc.2023.0122. The paper motivates separating policy learning from held-out evaluation with competing outcomes. Its main text and ten figures were read; supplementary proofs and original data remain blocked and unread. No original field outcomes, causal forests, XGBoost policies or covered-area proportion were reproduced.

The guard uses standard Hoeffding concentration plus a union bound under independent training, iid bounded evaluation and known assignment probability. It is not a new estimator, a distribution-shift guarantee or an operational safety certificate. The source PDF and figures are linked rather than redistributed. Authored code and computed simulation data use MIT; Public Sans notices are retained in site/fonts.

See [PUBLICATION_NOTES.md](PUBLICATION_NOTES.md) for the scope of UI checks and remaining manual gaps.
