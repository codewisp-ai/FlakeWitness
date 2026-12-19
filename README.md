# FlakeWitness | Precision

Why does checkout pass alone and fail after another test? FlakeWitness reduces a supplied failing sequence, saves the factors as data, then reruns the claim and every single removal in fresh processes.

Code Olympics Winter 2026 · Precision · local Node.js assertion runner only.

## Run locally

Use Node.js **24.11.0** with npm (tested with 11.6.1 on Windows). No installation, dependencies, credentials or servers. The engine floor is 18.18.0. Only the pinned version was tested.

```sh
npm test
npm run demo
npm run replay
```

The first command includes four mutation checks via npm's posttest hook. Run them separately with `npm run mutate`. Use default npm lifecycle settings. In Windows PowerShell, `npm.cmd` also works.

| Precursor | Environment override | checkout.guest |
|---|---|---|
| none | none | PASS |
| login | none | PASS |
| none | FW_MODE=strict | PASS |
| login | FW_MODE=strict | FAIL |

Login changes an in-memory session. Strict checkout requires a guest. The demo checks all four rows, and replay tests the [saved witness](fixtures/checkout.witness.json) without searching. A verified result means **verified in these runs under this configuration**. Here the exact assertion failed 3/3 times and removing either factor passed 3/3 times.

## Make another witness

```sh
node src/cli.js find fixtures/configs/checkout.json witness.json
node src/cli.js verify fixtures/configs/checkout.json witness.json
```

Choose a new output filename each time. Find writes exclusively and leaves existing files untouched. It exports a candidate, including the normalized scenario, expected assertion, ordered factors and actual total search run count. Save stdout for the detailed observations. Verify (alias replay) takes an independent local config and ignores historical counts when deciding the result. Exit 0 means candidate written or replay verified, 1 means no candidate or verification unsuccessful, 2 means invalid input or I/O error.

### Input and limits

Supply a local JSON file like [checkout](fixtures/configs/checkout.json), [order](fixtures/configs/order.json) or [environment](fixtures/configs/environment.json). UTF-8, no BOM, at most 256 KiB, unique keys and no extra fields.

| Field | Contract |
|---|---|
| schemaVersion | 1 |
| scenario | checkout, order, environment, steady, constant, mixed, hang, crash or different |
| sequence | Ordered unique IDs from login, logout, read1 through read9, broken. Empty is allowed. |
| env | Explicit null or "FW_MODE=strict" |
| repeats | 1–7, default 7 |
| timeoutMs | 1–10000 per child, default 10000 |
| candidateLimit | 1–80 distinct candidates including the seed, default 80 |

The last six scenarios exercise pass, unconditional failure, every-third-run failure, strict-mode hang, crash and assertion mismatch. The repeat index drives mixed behavior deterministically. Logout clears login state. Read steps are decoys. Broken simulates a setup error.

**Reset happens on every trial.** The adapter starts a new Node process in a fresh temporary directory with a small environment allowlist. Selected steps and target share that one process. Only the fixed local script receives validated identifiers, with shell execution disabled. The 60-second budget for each search or verification limits new trials and caps child timeouts to the remaining time. OS startup and filesystem cleanup can add overhead.

### Decisions and evidence

1. Check the supplied full sequence first. A pass yields `seed-did-not-reproduce`. An earlier login can still matter if a later logout hid it. A mixed or abnormal seed is inconclusive.
2. Check the empty set. A matching failure here can yield an empty witness. Otherwise split contiguous chunks and test each chunk and its ordered complement. Only a unanimous exact assertion failure permits shrinking. Increase granularity on no progress and stop at single removals or length one. Search caches within one invocation only.
3. Replay imports no search logic. It runs every planned repeat for the candidate and every one-factor removal within its own budget. A passing candidate rejects reproduction. A removal reproducing the named failure rejects 1-minimality. Mixed results, timeout, crash, setup error, different assertion and incomplete runs cannot verify a row. Each row retains its outcomes even if another row already disproves the claim.
4. A verified 1-minimal result concerns individual deletions. Other reproducing sets may exist, including shorter ones. Repetition provides bounded evidence and cannot guarantee future behavior.

Prior art includes [Zeller's Delta Debugging project](https://www.st.cs.uni-saarland.de/dd/) for reduction and [Hypothesis failure replay](https://hypothesis.readthedocs.io/en/latest/tutorial/replaying-failures.html) for replayable examples. FlakeWitness applies these established ideas to ordered session state and a declared environment override with separately checked deletion evidence.

| Non-goal | Boundary |
|---|---|
| Concurrency and races | No scheduling or timing diagnosis |
| External services | No network, databases or production-suite claims |
| General execution | No arbitrary commands, flags, hooks, runners or downloaded code |
| Sandboxing | Trust the local checkout, Node executable and local filesystem paths. Isolation resets state and provides no security sandbox. |

## Judging and AI disclosure

| Precision rubric from the brief | Where to look |
|---|---|
| Functionality 30% | Four controls and one-command replay |
| Discipline mastery 30% | Exhaustive tables, fresh removal runs and mutation checks |
| Code quality 20% | Separate validation, execution, search and verification modules |
| Innovation 20% | A compact witness linking the ordered interaction to auditable replay outcomes |

OpenAI Codex assisted with design, implementation, synthetic fixtures, testing, local Git commits, documentation and the submission draft. The owner is responsible for review, registration, publication and submission.

See the [test record](docs/TEST-MATRIX.md), [demo script](docs/DEMO-SCRIPT.md) and [owner checklist](docs/SUBMISSION.md).
