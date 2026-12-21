# FlakeWitness v3 verification record

## Investigation workspace update · 21 December 2026

Linux with Node 22 passed 62 automated tests and killed all 9 mutants. New coverage: percentage and run-count derivations, outcome summaries that never read as matching failures, canonical restoration of an added factor, semantic claim diffs, immutability of the original witness, the run reducer, structured factor inspection, hostile Markdown text, the NDJSON decoder (split multibyte text, multiple lines, malformed, unknown version, duplicate completion, missing completion, out-of-order sequence), the accepted-path hook in the search (identical decisions and observations with and without it), the verify observer (identical result, no extra trials), the opt-in versioned event stream and unchanged legacy stream, raw-text witness validation (duplicate keys, negative zero, truncation, extra fields), the asset allowlist and the saved-witness route, and release of the busy flag after a client disconnect.

Real-browser checks (Chromium via Playwright, local server, no console errors beyond the intentional 400 responses): full Compound checkout run (15 to 3, 80%, 12 replay trials), factor inspection and removal replay, Stale cache, Welcome email, Invoice time zone, Cyclic failure, a deselected seed that passed, an empty seed, removal and restore, an added decoy factor (rejected-minimality), changed suite and graph digests (rejected without a matrix), a count-only change, truncated JSON, duplicate keys and negative zero, a custom subset export replayed through the CLI, a double click producing one job, console filter and clear, and layouts at 1440, 1366, 1280, 768, 390 and 360 pixels in both themes. These checks used Linux and Node 22.

A separate Windows run used Node 24.11.0 and Chromium 151. All 62 tests passed and all nine mutations were detected. Browser checks covered the five scenarios, two simultaneous tabs, interrupted streams and recovery, edited and malformed claims, log controls, and CLI verification of downloaded files with both matching and mismatched configurations. The three tabs had no page-level horizontal overflow in either theme at 320, 360, 390, 640, 768, 1280, 1366 and 1440 CSS pixels. Browser checks ran separately from npm test and GitHub Actions.


## Explanation and sharing update · 21 December 2026

Windows with Node 24.11.0 and npm 11.6.1 passed 42 tests and killed all 9 mutants. The new tests cover context, file and global state traces, retained environment keys, Markdown verification evidence, script export for both adapters, literal names, multiline errors and refusal to trace or export a changed suite. The loopback API test checks the observed users.json handoff.

The checkout demo, explanation and report ran successfully. Independent replay of the stale-cache witness reproduced the exact error and passed all three removal controls. The trace is observational and never determines verification.

## Earlier v3 checkpoints

Windows, Node 24.11.0, 20 December 2026. Native adapter checkpoint — 27 tests and 9 mutation checks. The native fixture isolates createDuplicateUser. Independent replay expects two duplicate-email failures and two passes after removal. Tests also cover literal filtering, wrong order, wrong message, and synthetic missing, skipped, nested, failed precursor and cancellation events. The ninth mutation ignores cancellation.

JUnit import checkpoint — 30 tests and 9 mutation checks. CLI tests check exact recorded order, invalid placeholders, missing and passing targets, exclusive output and truncation. Additional tests exercise file grouping, references, unsupported markup, size and depth limits and ambiguous failures.

Confidence checkpoint — 32 tests and 9 mutation checks. Zero-failure limits are compared with known values at 1, 2, 5 and 10 runs. Tests check monotonic tightening through 100 runs, invalid counts, omission on incomplete and non-pass rows and fresh bounds on the native search and replay.

Static import checkpoint — 34 tests and 9 mutation checks. The graph tests exercise cyclic re-exports, a transitive helper edit, an unrelated file, a missing import and a missing or forged graph hash. A marker checks that fingerprinting does not evaluate the helper body. The v3 checkpoints were run on Windows with Node 24.11.0. The earlier version matrix below applies only to v2.

## Historical v2 results

Local Windows NT 10.0.26300, 19 December 2026. Each full run uses npm's default test and posttest lifecycle. No installation or network service is required by the suite. The web tests bind only to loopback.

| Node | npm | Tests | Mutants killed | Demo, replay and CLI help |
|---|---|---|---|---|
| 18.18.0 | 9.8.1 | 23/23 | 8/8 | passed |
| 20.19.0 | 10.8.2 | 23/23 | 8/8 | passed |
| 22.14.0 | 10.9.2 | 23/23 | 8/8 | passed |
| 24.11.0 | 11.6.1 | 23/23 | 8/8 | passed |

No warnings appeared in the recorded command output. After strengthening API input validation the web integration test was repeated on 18 and 24. Versions 20 and 22 ran the full suite with that change. Standalone npm run mutate also killed all eight on Node 24.

No macOS or Linux execution was available. The CLI and worker use Node paths and direct child spawning. Filesystem and process isolation are for reproducibility. They provide no kernel, network or race-scheduling sandbox.

## Evidence by test file

| File | Checks |
|---|---|
| test/search.test.js | Three independent 1,024-subset tables, all 256 Boolean functions of three ordered factors, mixed and different outcomes, timeout, limits and repeat counts |
| test/cli.test.js | All four actual suites, setup and crash outcomes, child environment, marker cleanup, async order, literal hostile labels, passing cleanup seed, CLI help, exclusive output, captured error and altered witness or suite |
| test/verify.test.js | Decoded duplicate keys, negative zero, malformed input and schema bounds, fingerprint mismatch, ordered claims, fresh runs and removal policy |
| test/web.test.js | Local assets, query strings, HEAD, method and origin restrictions, body limit, subset validation, streamed mixed seed, verified diagnosis, standalone replay and rejection of changed claims |

## Fixture outcomes

The real search tests use one repeat per candidate for the three reductions and constant failure. Cyclic behavior uses three. The shipped checkout witness uses three repeats and was generated with 132 child runs across 44 distinct probes. The full demo and replay commands independently run 12 fresh children each.

| Config | Result |
|---|---|
| order | createDuplicateUser alone triggers duplicate email sent |
| timezone | TZ alone shifts the invoice date. The message is captured from the seed. |
| checkout | seedPromoCache, loginAdmin and FW_STRICT_TAX together trigger guest tax missing. Three matching failures. Each removal passes three times. |
| stochastic | Two passes then a different error when no message was supplied. Mixed, inconclusive. |
| hang | Child killed on timeout |
| constant | Empty witness still reproduces |

The initial checkout fixture used an assertion that appended a value diff on the installed runtime. Exact comparison correctly declined to reduce it. The fixture now throws a stable error message. The matcher still checks the complete message.

## Mutation checks

Each mutation runs a named test in an isolated temporary copy. The unmodified copy must pass the selected test before the edit. A kill requires that test to fail under the TAP reporter. Unrelated failures do not count.

| Fault | Detecting test |
|---|---|
| Shrink on mixed | mixed, different and timeout cannot shrink a pair |
| Assume reproduction | fresh verification |
| Extra repeat | repeat exactly as planned |
| Map timeout to failure | timeout stays distinct |
| Ignore changed digest | suite hash mismatch |
| Accept duplicate keys | decoded duplicate keys |
| Accept negative zero | negative zero input |
| Inherit parent environment | minimal child environment |

These eight edits measure specific policies. They do not estimate general defect coverage.

A separate headless Edge check exercised the welcome-email UI with one selected step, observed verified, dropped that step with Tamper Witness, and observed rejected-reproduction. The automated HTTP tests cover the API independently.
