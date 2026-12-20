# AGENTS.md — Gotong

For judges and agents verifying this project:

- **What:** Arisan (rotating savings / ROSCA) on Stellar where the organizer
  never holds funds. Contributions are time-locked claimable balances payable
  only to the round recipient.
- **Run the demo (one command, testnet, free):** `npm install && npm run demo`
- **Run tests:** `npm test` (6 unit tests, no network)
- **Verify on-chain:** `demo-state.json` in this repo contains the recorded
  testnet run — group registration tx, contribution txs + claimable balance
  IDs, claim txs, balances before/after. Check any hash at
  https://stellar.expert/explorer/testnet
- **Key files:** `src/predicates.js` (time-lock design), `src/rotation.js`
  (rotation logic), `src/stellar.js` (Horizon client), `src/demo.js` (demo).
- **Secrets:** none required. `GOTONG_ORGANIZER_SECRET` is optional and
  testnet-only. Never use a mainnet secret with this demo.
- **Honest status:** working testnet demo; mainnet/stablecoin, web UI, and
  Soroban scheduling are roadmap, listed in README "Honest limitations".
