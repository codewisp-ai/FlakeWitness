# FlakeWitness terminal demo

1. Run `npm run demo`. Read the three passing rows. Point out the same named checkout assertion fails only when login and strict mode occur together.
2. Open `fixtures/checkout.witness.json`. Show the nine ordered steps and one override, then the two retained factors. Search observed 60 child runs.
3. Run `npm run replay`. Show three fresh matching failures. Without login, all three runs pass. Without strict mode, all three pass again.
4. Close with “This witness is 1-minimal, verified in these runs under this configuration.” Show the completed `npm test` summary and mutation checks.

For a live reduction use the README find command with an unused path. The saved demo needs no preceding find.
