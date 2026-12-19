# Verification record

19 Dec 2026 UTC · Windows NT 10.0.26300 · Node.js 24.11.0 · npm 11.6.1

| Revision | Check | Observed |
|---|---|---|
| 8ca5a1c | Phase 1 before search | 5/5 including three passes, combined checkout.guest failure, ordering and isolation |
| 173f075 | Search and controls | 12/12 |
| 491473b | Validation and independent replay | 15/15 |
| 04d83c4 | Clean local clone completed 15:50:33 UTC | 22/22, demo, saved replay, new find and verify passed |
| 0b6e570 | Added npm posttest mutation gate | 22/22 and 4/4 killed |

## What was exercised

- Three separate 1,024-subset in-memory tables for environment, order and their interaction gave the expected unique minimal sets. All 256 Boolean functions on three ordered factors were checked for seed handling or one-deletion minimality. These are synthetic oracle checks, separate from real subprocess tests.
- Actual checkout search evaluated 20 candidates × 3 runs = 60, retaining login and FW_MODE=strict. Replay gave three matching failures and six passing removal runs. The order and environment scenarios each reduced to their one required factor. Constant failure reduced to an empty set.
- Login followed by logout passed and stopped at the seed. The reversed pair failed in strict mode. Repeated trials checked in-memory state, marker cleanup and host override isolation.
- CLI covered mixed outcomes, hang, crash, setup failure, mismatched assertion, steady pass, malformed and oversize documents, changed counts, missing or extra factors and invalid witness metadata. No unexpected search or replay failure surfaced.
- Source inspection found no network APIs or external dependencies in runtime or tests. Clean local cloning and execution required no install. No packet capture was performed.

## Mutation checks

Each temporary copy runs the ordinary suite once. A kill requires the expected named test to fail. The copy omits posttest to prevent recursion.

| Injected fault | Detecting test | Result |
|---|---|---|
| Shrink on mixed | mixed, different and timeout cannot shrink a pair | killed |
| Assume reproduction without executing | empty witness still needs fresh reproduction | killed |
| One extra repeat | repeat exactly as planned | killed |
| Treat timeout as matching failure | real child outcomes remain distinct | killed |

These four edits exercise selected policies. They give no general coverage percentage. Only the local Windows and Node configuration above was exercised.
