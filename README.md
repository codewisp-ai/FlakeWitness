# FlakeWitness · Precision

A guest checkout fails after an admin logs in. Which earlier steps and environment settings are needed to reproduce it?

FlakeWitness reduces a supplied failing sequence from a trusted local Node.js suite. It saves a JSON witness and independently checks the exact error with every retained factor, then with each factor removed.

## Quick start

Use Node.js 18.18.0 or newer and npm. The project uses built-ins only. From the project root with default npm lifecycle settings, run the complete suite with one command.

```sh
npm test
```

| Command | Purpose |
|---|---|
| `npm run demo` | Show the checkout interaction and its three controls |
| `npm run replay` | Replay the saved witness and print every outcome |
| `npm run web` | Open the local investigation workspace at http://127.0.0.1:4173 in your browser |
| `npm run explain` | Trace state accessed by the saved checkout witness |
| `npm run report` | Print a PR-ready Markdown report |
| `npm run mutate` | Repeat the nine mutation checks included in posttest |
| `node src/cli.js --help` | Show CLI syntax |

PowerShell users can use `npm.cmd`. Start the web server before opening the address. Set `FLAKEWITNESS_PORT` to change its port. It never accepts a new suite path. Use the CLI for your own trusted code.

### Investigation workspace

`npm run web` opens a local, dependency-free workspace (dark by default, light on request, no remote requests) with five scenarios.

- **Investigate.** Choose any subset of steps and environment keys and run a real diagnosis. The reduction history shows the accepted path (only sets that kept the exact failure) or every probe. Click a probe for its per-run outcomes and what changed from the previous accepted set.
- **Inspect a factor.** Select a retained factor such as `loginAdmin`. The panel shows the shared state observed in one instrumented run (`ctx.role`) and its reader, plus the existing fresh runs without that factor with their uncertainty. One button creates an edited copy without the factor and replays it. That button starts new executions and says so.
- **Evidence.** Independent verification matrix with each run labelled, the status explained in words, one-sided 95% bounds per all-pass row, digest comparison, and a side-by-side view of the full set versus the set without one factor. Opening it runs nothing.
- **Challenge.** Edit a copy of the witness (remove or add a factor, change a digest or the historical count) and replay it without searching. The raw text is validated strictly by the server, so duplicate keys and negative zero are still rejected. Restore the original at any time. An edited claim never inherits the original verdict.
- **Share findings.** Download the exact normalized `config.json` and `witness.json` for the run (including a custom subset), copy the CLI commands that replay them, and copy or download a Markdown report built only from results already on screen. Restore the original before sharing. The JSON files can contain environment values. The Markdown report omits those values.
- **Execution console.** Real search, verification and trace events with measured elapsed time. Filter, pause, copy, download and clear the view. It is read only.
- **Load saved checkout.** Replays the bundled witness with fresh runs. Its recorded search count is shown as historical.

Search trials, replay trials and the state trace are counted separately. Percentages and counts come from measured results, never from the candidate limit.

### Diagnose and replay

```sh
node src/cli.js find fixtures/configs/checkout.json witness.json
node src/cli.js verify fixtures/configs/checkout.json witness.json
node src/cli.js replay fixtures/configs/checkout.json witness.json
```

Find requires an unused output path. Use `--` before filenames beginning with a dash. Verify and replay are equivalent. Exit 0 means a candidate was written or a replay verified. Exit 1 means a seed did not reproduce, evidence was inconclusive or a claim was rejected. Exit 2 means invalid input or an I/O error. The witness stores the normalized config, including environment values. Keep secrets out of it.

[Checkout](fixtures/configs/checkout.json) starts with ten steps and five environment variables. The [saved witness](fixtures/checkout.witness.json) retains two steps and one override.

| Fresh run group | Expected outcome |
|---|---|
| seedPromoCache + loginAdmin + FW_STRICT_TAX=1 | 3/3 guest tax missing |
| Remove seedPromoCache | 3/3 pass |
| Remove loginAdmin | 3/3 pass |
| Remove FW_STRICT_TAX | 3/3 pass |

This is **1-minimal, verified in these runs under this configuration**. Other failing sets can exist. Removing multiple factors at once may produce a smaller failing set.

## Explain, reproduce, report

Use a saved witness to inspect shared state, export a single-run reproducer or prepare a Markdown bug report.

```sh
node src/cli.js explain fixtures/configs/checkout.json fixtures/checkout.witness.json
node src/cli.js repro   fixtures/configs/checkout.json fixtures/checkout.witness.json repro.mjs
node src/cli.js report  fixtures/configs/checkout.json fixtures/checkout.witness.json
```

- **explain** instruments one fresh `suite` run. It matches earlier writes with later reads of context keys, selected synchronous file operations and some global properties. Checkout shows `ctx.promo`, `ctx.role` and a read of `FW_STRICT_TAX`. The tracer omits environment values. Instrumentation can affect behavior, miss accesses or associate a read with an overwritten value. These are clues only. Native tests support replay without tracing.
- **repro** exports a plain Node module for either adapter. Run `node repro.mjs`. Exit 1 means the expected error reproduced, 0 means the target passed, and 2 indicates another outcome. Keep the trusted suite and its dependencies in the same relative location. The generated script embeds selected environment values. Inspect them before sharing. The export checks both digests, but the generated script performs one trial without independent verification or fingerprint checks.
- **report** re-verifies the witness and prints Markdown with the verdict, retained factors, fresh outcomes and confidence bounds. It includes trace clues only after successful verification. Review the output for sensitive test names and error messages before posting.

The [stale-cache fixture](fixtures/configs/stale-cache.json) combines a price file, a global flag and an environment override. The dashboard shows the explanation in its “Why it fails” panel. Try `node src/cli.js explain fixtures/configs/stale-cache.json fixtures/stale-cache.witness.json`.

The GitHub Actions workflow runs `npm test` and `npm run demo` on Windows and Ubuntu with Node 20, 22 and 24. See the [MIT license](LICENSE).

## Draft from a CI report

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

## Run existing Node tests

Schema version 3 requires `adapter`. For a file with ordinary top-level `test('name', fn)` calls use `"adapter": "node-test"`. The [native config](fixtures/configs/native.json) points at a [real ESM test file](fixtures/suites/welcome-native.mjs). No exported map is required.

```sh
node src/cli.js find fixtures/configs/native.json native-witness.json
node src/cli.js verify fixtures/configs/native.json native-witness.json
```

List unique literal precursor names in file declaration order. The question is which subset of naturally earlier tests reproduces the target failure. Node controls execution order. The adapter escapes the names, anchors each pattern and calls [node:test run()](https://nodejs.org/docs/latest-v24.x/api/test.html#testrunoptions) in the fresh worker. Node runs the selected file in its own subprocess. Module initialization and hooks can still run. Only a target test-code failure with the matching underlying message counts.

Use flat, serial, top-level ESM tests. CommonJS, nested suites, subtests and arbitrary reordering are unsupported. Missing, skipped, cancelled, ambiguous or out-of-order selections cannot verify a claim. The adapter consumes structured events without parsing TAP. For a previous v2 config set `schemaVersion` to 3, add `"adapter": "suite"` and regenerate the witness.

## Bring a trusted suite

Export a plain object named `tests` from a project-local `.mjs` file. Each own property names a synchronous or async function. The same context object is passed to the selected steps in sequence and then to the target. It starts with `cwd` and zero-based `trialIndex`. For example, save this as `example.mjs`.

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

### How to read the evidence

1. Every trial starts a fresh process in a new temporary directory. Only selected env values overlay TEMP, TMP, TMPDIR, UTC timezone, C locale and Windows SystemRoot. Steps and target share memory and files within the trial. The child uses no shell, a kill timeout and a 16 KiB output cap.
2. Find checks the full supplied seed first. A passing seed yields `seed-did-not-reproduce`. A cleanup step may have hidden a smaller failure. A mixed seed is inconclusive. An unconditional matching error can reduce to an empty witness.
3. Ordered delta debugging probes contiguous chunks and complements of `step:` and `env:` tokens. Only a unanimous exact target failure permits shrinking. Each search and replay has its own 60-second execution budget plus process and cleanup overhead.
4. Verify validates the ordered claim, recomputes both fingerprints and refuses changed suites before starting trials. It uses no search cache or reported run count. A matching failure after removal disproves minimality. Successful verification requires every removal to pass every time. Mixed, different, timeout, crash, setup and budget outcomes cannot establish verification.

### What the fingerprints cover

`suiteSha256` hashes the exact entry bytes. `graphSha256` hashes a sorted list of project-relative filenames and byte digests for the entry and files Node links through static imports and re-exports. Regenerate older witnesses that lack this second field. A changed graph returns `rejected-suite-changed`. An unreadable or unresolvable graph gives an inconclusive replay before any trial.

An isolated helper uses Node's experimental loader hook to record files during linking. Its first dependency exits before suite evaluation. Limits are 256 file loads, 16 MiB combined, 256 KiB of output and ten seconds. File imports must resolve inside the project. Use the same Node version and project layout for replay. The loader API can vary across Node releases.

### What a passing row rules out

Every complete all-pass row in `find.observations` and in the `reproduction` or `removals` rows of verify and replay includes `failureRateUpperBound95`. Other verdicts omit that field. The verifier computes it from its own fresh runs. It never changes the shrink or verification rules.

For zero failures in n independent runs with a constant failure probability, the one-sided 95% Clopper–Pearson upper limit is `1 - 0.05 ** (1 / n)`. At this probability the chance of seeing n clean runs is 5%. Two passes leave an upper limit of 77.64%. Ten passes still leave 25.89%. For a real 5% failure rate the chance of ten clean runs is about 60%.

These are individual row limits, conditional on the stated model. Fresh processes cannot guarantee independence or a stable failure rate. Adaptive search and multiple comparisons preclude reading this as a 95% guarantee for the whole witness.

### Trust and non-goals

- FlakeWitness focuses on independently rechecking a 1-minimal reproducer. Its scope is JUnit XML for candidate order and local Node suites, including Node’s built-in test runner. It does not provide general Jest, Mocha or pytest detection and quarantine. [flakewall](https://pypi.org/project/flakewall/) covers multi-run scoring and CI quarantine.
- Only run trusted local suites and imports. New working directories reset relative state. There is no OS-level network, filesystem, subprocess or kernel sandbox. Suite code has your user permissions.
- Dynamic imports, CommonJS require chains, runtime data files, environment-dependent resolution and the Node runtime itself are outside the static graph guarantee. Files must remain stable throughout the command. Neither digest authenticates a witness. Review the config and expected message independently.
- There is no concurrent race-scheduler control, production-service isolation or guarantee of future outcomes. The adapter runs exported functions, with no arbitrary runner commands or flags.

Prior art includes [Zeller’s Delta Debugging project](https://www.st.cs.uni-saarland.de/dd/) and [Hypothesis failure replay](https://hypothesis.readthedocs.io/en/latest/tutorial/replaying-failures.html). FlakeWitness combines ordered test and environment reduction with a separately rerun removal matrix.

**AI disclosure.** OpenAI Codex assisted with architecture, implementation, tests, local execution, Git operations and documentation. Claude Code assisted with the investigation workspace redesign and tests. The owner reviews the work and controls publishing and submission.

[Verification record](docs/TEST-MATRIX.md) · [Demo script](docs/DEMO-SCRIPT.md) · [Submission checklist](docs/SUBMISSION.md)
