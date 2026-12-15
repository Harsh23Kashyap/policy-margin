# A conservative guard can cost the entire gain

This is an independent simulation, not a reproduction of the paper's advertising experiment. Four authored models each have eight population segments and two binary outcomes. For each model, 100 independent training/evaluation streams produce policies and test them at three prespecified sample sizes: **400 training tasks and 1,200 evaluation cases**.

The training algorithm evaluates 501 scalarization weights, deduplicates the resulting deterministic policies and adds the known all-control baseline. Held-out paired inverse-propensity scores estimate each policy's outcome change relative to that baseline. The population truth is known from the authored probabilities. Outcome changes are probabilities, not advertising seconds or video quarters.

## Primary result

At 4,096 evaluation observations, pointwise-normal selection violates the population organic-retention floor in **12 of 400 tasks (3%)**. The simultaneous Hoeffding guard has **zero violations**. The paired macro difference is **−3.00 percentage points**, with a stratified replicate-bootstrap 95% interval of **[−4.75, −1.50] points**.

The cost is substantial: Hoeffding chooses the unchanged baseline in **all 400 tasks**, so its sponsorship gain is zero. Pointwise selection chooses the baseline in 43 tasks and has a mean true sponsorship gain of 0.05795625. A lower violation rate alone would give an incomplete account of this comparison.

The stronger Bonferroni-normal control also has **zero observed violations**, while choosing a non-baseline policy in **340 tasks**. Its mean true sponsorship gain is **0.0425**. There is no observed primary safety advantage for Hoeffding over that control, and Hoeffding forgoes its gain. Normal intervals are approximations; zero observed violations in this authored sample does not prove zero operational risk.

## Prespecified sample-size comparison

The table averages the four models equally. Gain is the selected policy's actual sponsored-event probability change in the authored population.

| Evaluation observations | Guard | Selected-policy violations | Baseline choices | Mean sponsorship gain |
|---|---|---:|---:|---:|
| 512 | Pointwise normal | 11 / 400 | 203 / 400 | 0.0259875 |
| 512 | Bonferroni normal | 2 / 400 | 295 / 400 | 0.0104625 |
| 512 | Simultaneous Hoeffding | 0 / 400 | 400 / 400 | 0 |
| 4,096 | Pointwise normal | 12 / 400 | 43 / 400 | 0.05795625 |
| 4,096 | Bonferroni normal | 0 / 400 | 60 / 400 | 0.0425 |
| 4,096 | Simultaneous Hoeffding | 0 / 400 | 400 / 400 | 0 |
| 32,768 | Pointwise normal | 6 / 400 | 24 / 400 | 0.08095 |
| 32,768 | Bonferroni normal | 0 / 400 | 25 / 400 | 0.0728875 |
| 32,768 | Simultaneous Hoeffding | 0 / 400 | 46 / 400 | 0.0445125 |

These are the frozen secondary sample sizes, not extra runs chosen after inspecting the primary result. Evaluation sizes use nested prefixes, so comparisons across sizes are dependent. Full per-model results, plug-in selection, family-wide coverage and the same-family oracle are retained in `first-run/summary.json`.

## What this establishes

Standard Hoeffding concentration plus a union bound provides a finite-family lower bound under the specified independent-training and iid bounded-evaluation assumptions. It is an established method, not a new causal estimator or optimization algorithm. Its guarantee is for one evaluated family at the stated confidence level; it does not cover all 1,200 tasks jointly or establish safety on operational traffic.

The oracle is restricted to the same learned deterministic candidate family. It does not find the original paper's complete randomized-policy Pareto frontier. The four models are authored examples, not estimates fitted to advertising records or a representative sample of marketing settings.

The practical extension is a review tool that shows whether a policy passes a declared retention floor, how uncertainty changes that decision, and what the guard costs. The display should keep point estimates, approximate normal guards, the finite bound and known simulation truth separate. A sample-size control will replay saved outcomes rather than generate a new prediction.

## Verification and reading limits

The independent checker regenerates all 400 random training/evaluation streams and sufficient counts. It reconstructs the 501-weight candidate mappings, all 1,200 cases, all 6,000 method decisions and the primary bootstrap. For 32 prospectively hash-selected cases, it also reconstructs 516 outcome/mask IPS calculations from individual observations.

A fresh complete run and independent check passed. The five scientific/proof files compare byte for byte, and all original scientific seals remain unchanged. This is an independent implementation of the same authored model, not external empirical validation.

The source article's full extracted text, endnotes and references were read. All ten main figures were visually inspected through the native Chrome PDF viewer after the Mac became available. The publisher returned an access challenge for supplementary material; the appendix and original data remain unacquired and unread. The original 51,423-user experiment, causal forests, XGBoost policies and reported covered-area proportion were not reproduced. No outreach was sent.
