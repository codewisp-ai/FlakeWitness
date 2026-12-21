# Two-minute demo

1. Show the ordinary top-level tests in `fixtures/suites/welcome-native.mjs`. Node keeps file declaration order.
2. Run `node src/cli.js draft fixtures/junit/welcome.xml sendWelcomeEmail draft.json`. Point out the other class, skipped case and later case were excluded.
3. Set adapter to `"node-test"`, suite to `"fixtures/suites/welcome-native.mjs"` and env to `{}`. Add `"repeats": 2` for the short demo. Leave expectedError null.
4. Run `node src/cli.js find draft.json mail.json`. Only createDuplicateUser remains.
5. Run `node src/cli.js verify draft.json mail.json`. Show two matching failures and two clean runs after removing createDuplicateUser. Point at `failureRateUpperBound95` on the removal. Two clean trials still leave a one-sided 95% upper limit of 77.64% assuming independent runs with a stable failure probability. This is evidence for these runs only.

### Browser walkthrough

1. Run `npm run web` and open http://127.0.0.1:4173. Compound checkout is selected. Press **Run diagnosis** and watch real probes in the reduction history and console. If time is short, press **Load saved checkout** for a fresh replay of the bundled witness.
2. When it finishes, read the totals: 15 factors to 3, search trials and replay trials counted separately.
3. In **Inspect a factor** select `loginAdmin`. Point at the observed `ctx.role` read by `guestCheckoutTotal` and the three clean runs without it, with the 63.16% upper bound. Say that opening this view ran nothing.
4. Press **Create edited copy without this factor and verify**. It opens Challenge, replays fresh and shows rejected-reproduction. Press **Restore original** and replay to show verified again.
5. In **Challenge** change the suite digest and replay. It is rejected before any trial.
6. Press **Restore original**, then **Share findings**. Download `config.json` and `witness.json` and show the printed commands. Close with “1-minimal, verified in these runs under this configuration.”

Keep recordings outside the repository.
