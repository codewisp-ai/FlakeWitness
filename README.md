# FlakeWitness

**Find out why a Node.js test passes alone and fails in the suite.** FlakeWitness narrows a failing run to the earlier tests and environment settings that reproduce the same error. It saves a JSON file a teammate can replay independently.

[![CI](https://github.com/codewisp-ai/FlakeWitness/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/codewisp-ai/FlakeWitness/actions/workflows/ci.yml)
[Code Olympics Winter 2026 · Precision](https://codeolympics.com/winter-2026/brief/) · [Run locally](#run-locally) · [Test evidence](docs/TEST-MATRIX.md) · [MIT](LICENSE)

## Where did the 80¢ go?

In the checkout example, a guest should pay **$10.80**. The test passes alone. After an admin logs in with a cached promotion and a particular tax setting, the same guest pays **$10.00**. The test fails with `guest tax missing`.

[**▶ Watch the full walkthrough on YouTube · 2:54**](https://youtu.be/nx3C_HdBbAg)

<a href="https://youtu.be/nx3C_HdBbAg"><img src="docs/checkout-demo.png" width="640" alt="Watch FlakeWitness reduce 15 checkout factors to three. All three reproduce the error, and each single removal passes."></a>

**15 factors reduced to 3 (80% fewer).** In 12 fresh trials, the three factors together reproduced the exact error three times. Each of the three single-factor removals passed three times.

[0:12 Reduce the sequence](https://youtu.be/nx3C_HdBbAg?t=12) · [0:35 Trace shared state](https://youtu.be/nx3C_HdBbAg?t=35) · [0:48 Verify](https://youtu.be/nx3C_HdBbAg?t=48) · [1:14 Challenge the result](https://youtu.be/nx3C_HdBbAg?t=74) · [1:35 Share and replay](https://youtu.be/nx3C_HdBbAg?t=95) · [2:24 Import from CI](https://youtu.be/nx3C_HdBbAg?t=144)

## Run locally

Use Node.js 20, 22 or 24 with npm. The project uses built-in modules only. From a fresh clone, you can skip `npm install`.

**Run all Precision tests with one command** from the repository root.

```sh
npm test
```

The [recorded run](docs/TEST-MATRIX.md) passed **62 tests** and caught **nine deliberately introduced defects**. The mutation checks run automatically through npm’s default `posttest` hook.

| To try it yourself | Command |
|---|---|
| See the checkout failure and three passing controls | `npm run demo` |
| Replay the saved witness in fresh processes and print each outcome | `npm run replay` |
| Explore five bundled scenarios in the browser | `npm run web` then open [127.0.0.1:4173](http://127.0.0.1:4173) |
| Trace the state shared by earlier steps and the target | `npm run explain` |
| Generate a Markdown bug report with fresh evidence | `npm run report` |

On Windows, use `npm.cmd` if PowerShell blocks `npm.ps1`. The local server accepts bundled scenarios only. Set `FLAKEWITNESS_PORT` to change the port.

## What a witness proves

A **factor** is one earlier test or one environment override. A **witness** is a JSON file that records the target, exact error, configuration, suite fingerprints and retained factors. Replay checks the files and runs the experiments again without repeating the search.

The [checkout configuration](fixtures/configs/checkout.json) starts with ten earlier steps and five environment settings. The [saved witness](fixtures/checkout.witness.json) keeps just three factors, an **80% reduction**.

1. `seedPromoCache` stores an admin tax exemption in `ctx.promo`.
2. `loginAdmin` leaves `ctx.role` set to `admin`.
3. With `FW_STRICT_TAX=1`, [`guestCheckoutTotal`](fixtures/suites/compound-checkout.mjs) reads both values and incorrectly applies the exemption to the guest.

Run `npm run demo` to check all four rows.

| Experiment | Expected result for `guestCheckoutTotal` |
|---|---|
| All three factors together | **FAIL 3/3** with the exact message `guest tax missing` |
| Without `seedPromoCache` | **PASS 3/3** |
| Without `loginAdmin` | **PASS 3/3** |
| Without `FW_STRICT_TAX` | **PASS 3/3** |

The first row is the failure we want to reproduce. The demo exits successfully when all four rows match. This witness is **1-minimal, verified in these runs under this configuration**. That means every single removal passed. A different or smaller failing set may exist, and three passes cannot guarantee future behavior.

## Challenge the result in your browser

![Checkout investigation showing 15 factors reduced to three and the observed role passed from loginAdmin to guestCheckoutTotal](docs/checkout.png)

1. **Investigate.** Run `npm run web`, open the local address and choose **Run diagnosis**. Switch between **Accepted path** and **All probes** to see which reductions preserved the error. **Load saved checkout** skips search and starts a fresh replay.
2. **Inspect.** Select `loginAdmin`. Follow the observed write to `ctx.role` and the read by the target. Open **Evidence** to compare the full witness with the trials that omitted the login. Viewing existing rows runs no tests.
3. **Challenge.** Remove the selected factor and run the standalone verifier. Expect `rejected-reproduction`. Restore the original, add an excluded checkout step and replay. Expect `rejected-minimality` because removing that extra step still reproduces the error.
4. **Share.** Restore the original and choose **Share findings**. Download the matching configuration and witness together. The browser builds its Markdown report from the evidence on screen. The JSON files can include environment values. Review them before sharing.

The screenshot shows one local run. The 132 search trials helped find the witness. Only the 12 fresh replay trials determined the verdict. The trace records what one instrumented run observed.

## Why the verdict is credible

| Decision | What it protects against |
|---|---|
| [Check the supplied sequence first](src/find.js) | A later cleanup can hide an earlier failure. A passing start returns `seed-did-not-reproduce` and leaves smaller subsets unresolved. |
| [Keep the order of surviving steps](src/search.js) | Reordering could introduce a different bug. Only an exact target failure on every planned run allows a reduction. |
| [Start each trial in a fresh process and directory](src/runner.js) | Earlier steps share state with the target inside one trial. The next trial starts with a controlled environment. |
| [Verify independently](src/verify.js) | Replay validates the claim and fingerprints, then runs new trials without calling search or trusting cached outcomes. |

A different assertion, mixed results, timeout, crash, setup failure or exhausted budget cannot establish verification. The [trial classifier](src/classify.js) preserves the observations so you can tell those outcomes apart.

## What the tests cover

The [CI workflow](.github/workflows/ci.yml) runs the suite, demo, replay, explanation and report on Windows and Ubuntu with Node 20, 22 and 24. The [verification record](docs/TEST-MATRIX.md) separates automated checks from browser testing.

| Try to break it | Where to look |
|---|---|
| Empty and singleton seeds, budget limits, all 256 Boolean tables over three ordered factors | [Search oracle](test/search.test.js) |
| Order dependence, cleanup masking a failure, state leakage, crashes and timeouts | [CLI and child processes](test/cli.test.js) |
| Empty, oversized or malformed JSON, duplicate decoded keys, negative zero, invalid paths and altered claims | [Input and replay](test/verify.test.js) · [Dependency changes](test/graph.test.js) |
| Ambiguous JUnit cases, skipped tests and cancelled targets | [JUnit import](test/junit.test.js) · [Native adapter](test/native.test.js) |
| Interrupted streams, malformed events, claim edits and exported evidence | [Workspace](test/workspace.test.js) · [Sharing](test/share.test.js) |
| Deliberately introduced defects that the suite must detect | [Nine mutation checks](scripts/mutate.js) |

## Find and replay a new witness

```sh
node src/cli.js find fixtures/configs/checkout.json witness.json
node src/cli.js verify fixtures/configs/checkout.json witness.json
node src/cli.js replay fixtures/configs/checkout.json witness.json
```

Find requires an unused output path. Use `--` before filenames beginning with a dash. Verify and replay are equivalent. Exit 0 means a candidate was written or a replay verified. Exit 1 means a seed did not reproduce, evidence was inconclusive or a claim was rejected. Exit 2 means invalid input or an I/O error. The witness stores the normalized config, including environment values. Keep secrets out of it.

## Reference

Use the CLI for your own trusted local code. Open a section for a runnable example and its limits.

<details>
<summary><strong>Trace shared state, export a reproducer or write a report</strong></summary>

Use a saved witness to inspect shared state, export a single-run reproducer or prepare a Markdown bug report.

```sh
node src/cli.js explain fixtures/configs/checkout.json fixtures/checkout.witness.json
node src/cli.js repro   fixtures/configs/checkout.json fixtures/checkout.witness.json repro.mjs
node src/cli.js report  fixtures/configs/checkout.json fixtures/checkout.witness.json
```

- **explain** instruments one fresh `suite` run. It matches earlier writes with later reads of context keys, selected synchronous file operations and some global properties. Checkout shows `ctx.promo`, `ctx.role` and a read of `FW_STRICT_TAX`. The tracer omits environment values. Instrumentation can affect behavior, miss accesses or associate a read with an overwritten value. These are clues only. Native tests support replay without tracing.
- **repro** exports a plain Node module for either adapter. Run `node repro.mjs`. Exit 1 means the expected error reproduced, 0 means the target passed, and 2 indicates another outcome. Keep the trusted suite and its dependencies in the same relative location. The generated script embeds selected environment values. Inspect them before sharing. The export checks both digests, but the generated script performs one trial without independent verification or fingerprint checks.
- **report** re-verifies the witness and prints Markdown with the verdict, retained factors, fresh outcomes and confidence bounds. It includes trace clues only after successful verification. Review the output for sensitive test names and error messages before posting.

The [stale-cache fixture](fixtures/configs/stale-cache.json) combines a price file, a global flag and an environment override. Open **Evidence** to see the observed shared state. Try `node src/cli.js explain fixtures/configs/stale-cache.json fixtures/stale-cache.witness.json`.

</details>

<details>
<summary><strong>Draft an ordered sequence from a JUnit XML report</strong></summary>

```sh
node src/cli.js draft fixtures/junit/welcome.xml sendWelcomeEmail draft.json
```

This only derives candidate order. It runs no code and performs no flake detection. The target must be a unique failing or errored case. Earlier non-skipped cases must match its classname and file when present. Report order may differ from execution order, especially in parallel CI. Check the draft against the source.

Replace the three null placeholders with `"adapter": "node-test"`, `"suite": "fixtures/suites/welcome-native.mjs"` and `"env": {}` for this example. Leave `expectedError` null for seed capture. Use an unused filename for every output.

```sh
node src/cli.js find draft.json mail.json
node src/cli.js verify draft.json mail.json
```

The restricted UTF-8 XML reader accepts testsuites, testsuite and testcase elements, failure/error/skipped results, properties and output text, comments, CDATA and built-in or numeric references. It rejects DTDs, external entities, namespaces, unsupported elements, malformed documents, files over 256 KiB and nesting beyond 64 elements. No environment or test command comes from XML.

</details>

<details>
<summary><strong>Run an existing node:test file</strong></summary>

Schema version 3 requires `adapter`. For a file with ordinary top-level `test('name', fn)` calls use `"adapter": "node-test"`. The [native config](fixtures/configs/native.json) points at a [real ESM test file](fixtures/suites/welcome-native.mjs). No exported map is required.

```sh
node src/cli.js find fixtures/configs/native.json native-witness.json
node src/cli.js verify fixtures/configs/native.json native-witness.json
```

List unique literal precursor names in file declaration order. The question is which subset of naturally earlier tests reproduces the target failure. Node controls execution order. The adapter escapes the names, anchors each pattern and calls [node:test run()](https://nodejs.org/docs/latest-v24.x/api/test.html#testrunoptions) in the fresh worker. Node runs the selected file in its own subprocess. Module initialization and hooks can still run. Only a target test-code failure with the matching underlying message counts.

Use flat, serial, top-level ESM tests. CommonJS, nested suites, subtests and arbitrary reordering are unsupported. Missing, skipped, cancelled, ambiguous or out-of-order selections cannot verify a claim. The adapter consumes structured events without parsing TAP. For a previous v2 config set `schemaVersion` to 3, add `"adapter": "suite"` and regenerate the witness.

</details>

<details>
<summary><strong>Write a suite and configure input limits</strong></summary>

Export a plain object named `tests` from a project-local `.mjs` file. Each own property names a synchronous or async function. The same context object is passed to the selected steps in sequence and then to the target. It starts with `cwd` and zero-based `trialIndex`. Save this as `example.mjs`.

```js
export const tests = {
  async warmCache(ctx) { ctx.stale = true; },
  readPrice(ctx) {
    if (ctx.stale && process.env.STRICT === '1') throw Error('stale price');
  }
};
```

Save this as `example.json` and run `node src/cli.js find example.json price.json` followed by `node src/cli.js verify example.json price.json`.

```json
{
  "schemaVersion": 3,
  "adapter": "suite",
  "suite": "example.mjs",
  "target": "readPrice",
  "expectedError": "stale price",
  "sequence": ["warmCache"],
  "env": {"STRICT": "1"},
  "repeats": 5,
  "timeoutMs": 5000,
  "candidateLimit": 80
}
```

| Input | Contract |
|---|---|
| suite | Relative to the current project root. Must resolve to an existing regular .mjs file inside it. |
| target and sequence | Names are 1–120 Unicode code points without control, format, line or paragraph separator characters or unpaired surrogates. Up to 64 distinct earlier steps. No target in the sequence. |
| expectedError | Exact Error.message, 1–200 code points. Omit or use null to capture the first seed failure. |
| env | Up to 16 distinct keys, sorted by key during search. ASCII identifiers up to 64 characters. No case collisions, reserved loader or system keys. String values up to 256 UTF-16 units without NUL or lone surrogates. |
| repeats | 1–10, default 5 |
| timeoutMs | 50–10000, default 5000 |
| candidateLimit | 1–120 distinct probes, default 80 |

Config and witness documents are UTF-8 JSON up to 256 KiB. BOMs, duplicate decoded keys, negative zero and unknown fields are rejected. Test names are data, including punctuation and prototype names. Use console logging for diagnostics and reserve stdout for the worker protocol.

</details>

<details>
<summary><strong>Trial isolation, search budgets and fingerprint coverage</strong></summary>

1. Every trial starts a fresh process in a new temporary directory. Only selected env values overlay TEMP, TMP, TMPDIR, UTC timezone, C locale and Windows SystemRoot. Steps and target share memory and files within the trial. The child uses no shell, a kill timeout and a 16 KiB output cap.
2. Find checks the full supplied seed first. A passing seed yields `seed-did-not-reproduce`. A cleanup step may have hidden a smaller failure. A mixed seed is inconclusive. An unconditional matching error can reduce to an empty witness.
3. Ordered delta debugging probes contiguous chunks and complements of `step:` and `env:` tokens. Only a unanimous exact target failure permits shrinking. Each search and replay has its own 60-second execution budget plus process and cleanup overhead.
4. Verify validates the ordered claim, recomputes both fingerprints and refuses changed suites before starting trials. It uses no search cache or reported run count. A matching failure after removal disproves minimality. Successful verification requires every removal to pass every time. Mixed, different, timeout, crash, setup and budget outcomes cannot establish verification.

### What the fingerprints cover

`suiteSha256` hashes the exact entry bytes. `graphSha256` hashes a sorted list of project-relative filenames and byte digests for the entry and files Node links through static imports and re-exports. Regenerate older witnesses that lack this second field. A changed graph returns `rejected-suite-changed`. An unreadable or unresolvable graph gives an inconclusive replay before any trial.

An isolated helper uses Node's experimental loader hook to record files during linking. Its first dependency exits before suite evaluation. Limits are 256 file loads, 16 MiB combined, 256 KiB of output and ten seconds. File imports must resolve inside the project. Use the same Node version and project layout for replay. The loader API can vary across Node releases.

</details>

<details>
<summary><strong>Interpret uncertainty after a passing row</strong></summary>

Every complete all-pass row in `find.observations` and in the `reproduction` or `removals` rows of verify and replay includes `failureRateUpperBound95`. Other verdicts omit that field. The verifier computes it from its own fresh runs. It never changes the shrink or verification rules.

For zero failures in n independent runs with a constant failure probability, the one-sided 95% Clopper–Pearson upper limit is `1 - 0.05 ** (1 / n)`. At this probability the chance of seeing n clean runs is 5%. Two passes leave an upper limit of 77.64%. Ten passes still leave 25.89%. For a real 5% failure rate the chance of ten clean runs is about 60%.

These are individual row limits, conditional on the stated model. Fresh processes cannot guarantee independence or a stable failure rate. Adaptive search and multiple comparisons preclude reading this as a 95% guarantee for the whole witness.

</details>

## Scope and safety

Run only trusted local suites and imports. Suite code has your user permissions, including filesystem and network access. A temporary working directory provides isolation for relative files. It provides no operating-system sandbox.

- The two adapters support exported functions and flat, serial `node:test` cases. Arbitrary runner commands, Jest, Mocha, pytest, nested tests and concurrency diagnosis are outside scope.
- Static fingerprints exclude dynamic imports, CommonJS dependency chains, runtime data files and the Node runtime. Files must remain stable during execution. Digests detect changes but cannot authenticate an author.
- JUnit order is a starting hypothesis. Confirm it against actual execution, especially in parallel CI. Never put secrets into a shared configuration, witness or generated reproducer.

## Prior art

[Delta Debugging](https://www.st.cs.uni-saarland.de/dd/) describes systematic failure reduction. [Hypothesis](https://hypothesis.readthedocs.io/en/latest/tutorial/replaying-failures.html) documents replay of failing examples. FlakeWitness applies these ideas to ordered Node.js tests and environment settings, with a fresh removal experiment for each retained factor.

## AI disclosure

We used AI coding assistants to help design the search and verification logic, implement the CLI and browser workspace, write tests, investigate failures, run local checks, prepare documentation and manage Git changes. We checked the software through clean-checkout tests, mutation checks, browser walkthroughs and CI on Windows and Ubuntu. We also used AI to draft the video script and generate the narration.
