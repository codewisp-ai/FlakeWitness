# Two-minute demo

1. Show the ordinary top-level tests in `fixtures/suites/welcome-native.mjs`. Node keeps file declaration order.
2. Run `node src/cli.js draft fixtures/junit/welcome.xml sendWelcomeEmail draft.json`. Point out the other class, skipped case and later case were excluded.
3. Set adapter to `"node-test"`, suite to `"fixtures/suites/welcome-native.mjs"` and env to `{}`. Add `"repeats": 2` for the short demo. Leave expectedError null.
4. Run `node src/cli.js find draft.json mail.json`. Only createDuplicateUser remains.
5. Run `node src/cli.js verify draft.json mail.json`. Show two matching failures and two clean runs after removing createDuplicateUser. Point at `failureRateUpperBound95` on the removal. Two clean trials still leave a one-sided 95% upper limit of 77.64% assuming independent runs with a stable failure probability. This is evidence for these runs only.

### Optional browser walkthrough

1. Run `npm run demo`. The checkout target throws “guest tax missing” only with all three retained factors in this removal matrix.
2. Open the local lab after `npm run web`. Choose Compound checkout. Start Find & Verify Root Cause and show the shrinking seed. If time is short, use Welcome email.
3. Explain the fresh repeat pills, each passing removal and the separate fingerprints for the entry file and its static import graph. Download the witness. Drop one factor with Tamper Witness and run the standalone verifier. Show rejected-reproduction.
4. Run `npm run replay` for the original saved checkout claim. Close with “1-minimal, verified in these runs under this configuration.” Show the completed `npm test` output.

Keep recordings outside the repository.
