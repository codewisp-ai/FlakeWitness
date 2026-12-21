# Submission checklist

**FlakeWitness · Precision · Code Olympics Winter 2026**

This is a team checklist. The [official brief](https://codeolympics.com/winter-2026/brief/) and [submission form](https://tally.so/r/YjOzrd) govern the entry.

## Before submitting

- [ ] Every team member has [registered](https://tally.so/r/5Xb5RQ). Confirm certificate names, team name and contact email privately.
- [ ] Confirm all project code was written within the build window from 18 December 2026 at 18:00 UTC to 21 December 2026 at 18:00 UTC.
- [ ] Review the [public repository](https://github.com/codewisp-ai/FlakeWitness) for secrets and check that it opens while signed out. Keep it public through results on 8 January 2027.
- [ ] Check the [README](../README.md) against the final revision. Confirm the [AI disclosure](../README.md#ai-disclosure) is accurate and someone on the team can explain every part of the code.
- [ ] Run `npm test` from a clean checkout. Use that exact command in the Precision field.
- [ ] Open the chosen live link, build or short video while signed out. Confirm it demonstrates the same revision.
- [ ] Read the rules and have one team member submit before **21 December 2026 at 18:00 UTC**. Keep the confirmation.

## Suggested project description

FlakeWitness reduces a failing Node.js test sequence and its environment to a replayable JSON witness. A separate verifier checks that the exact target error returns in fresh trials and that removing any one retained factor makes the test pass.
