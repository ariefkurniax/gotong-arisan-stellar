# Gotong — Arisan Tanpa Bendahara

**Rotating savings (arisan / ROSCA) on Stellar where the organizer never holds the money.**

> **60-second summary:** in a normal arisan the treasurer holds the pot, so
> members must trust the treasurer not to disappear and the notebook to be
> honest. In Gotong each contribution is locked on Stellar only for that
> round's recipient, claimable only inside its time window
> (`unlockAt <= t < reclaimAt`); after that window only the sender can
> reclaim. The organizer is not a claimant on anyone's contribution, so the
> organizer cannot touch the pot. This is a working **testnet** demo with
> test XLM, no real money. Honest limit: Gotong cannot force a member to
> keep contributing in later rounds.

![Gotong demo proof: contribute, time lock, claim/reclaim — verified on Stellar testnet](docs/demo-proof.png)

Arisan is how millions of Indonesians save together: a group contributes a fixed
amount every round, and each round one member takes the whole pot, rotating until
everyone has received once. The same pattern exists worldwide — tandas, tontine,
chit funds, susu. Its classic failure is trust: all the money passes through the
treasurer (*bendahara*), records live in a notebook or a WhatsApp chat, and members
cannot verify who has actually paid. Treasurers disappear; notebooks get edited.

Gotong removes the treasurer from the money path entirely, using Stellar's native
**claimable balances with time predicates**:

- Each contribution is locked as a claimable balance payable **only** to that
  round's recipient, and **only inside the claim window**
  `unlockAt <= t < reclaimAt`
  (`NOT(before unlockAt) AND before reclaimAt` predicate). The recipient
  window expires at `reclaimAt`, so the recipient and the sender are never
  eligible at the same moment.
- If the recipient never claims inside that window, only the sender can
  reclaim from `reclaimAt` on. (Balances created before this expiry was
  added — the recorded demo runs and the live locked example below — carry
  the older recipient predicate without expiry; on those specific balances
  recipient and sender would both be eligible after `reclaimAt` and whoever
  claimed first would win. New contributions use the expiring window.)
- The organizer is **not a claimant on any contribution** — cryptographically,
  they cannot touch the pot.
- The group configuration (name, member-set hash, rotation-order hash,
  contribution) is recorded on-chain in the organizer's account data entries.
- Every contribution and claim is a public Stellar transaction. The ledger is
  the group ledger book; any member can verify the whole history in an explorer.

## Who it is for

- Arisan groups in Indonesia — family, neighbourhood (RT/RW), office, UMKM
  (small-business) circles — who want the social savings habit without the
  treasurer risk.
- Indonesian migrant workers contributing to a group back home: Stellar settles
  in seconds for a fraction of a cent, from anywhere.
- Any ROSCA worldwide (tandas, tontine, chit fund, susu) with the same trust problem.

## How Gotong differs from other Stellar ROSCAs

ROSCA on Stellar is not new, and Gotong does not claim to be first. Existing
approaches put the rotation logic in a Soroban contract, which means deploying
and trusting contract code as the custodian of the pot. Gotong takes the
opposite position: no smart contract at all. Each contribution is a native
claimable balance with a time predicate, enforced by the Stellar network
itself. The organizer is not a claimant on any contribution and cannot touch
the pot even if they wanted to; there is no contract to audit, upgrade, or
exploit, and the cost per contribution is a fraction of a cent. The trade-off
is honest: a contract can automate scheduling and reputation, Gotong cannot —
it trades features for the smallest possible trust surface.

## Why Stellar native

Claimable balances with time predicates are a Stellar-native primitive: money
that is payable only to one named recipient, only after a named time, and
reclaimable by the sender after a later deadline if never claimed. On most
chains that escrow shape requires deploying a contract; on Stellar it is one
operation, settled in seconds, verifiable by anyone in an explorer. That is
exactly the shape of an arisan round, so the ledger itself becomes the group
ledger book — who paid, how much is locked, and when it unlocks are public
facts, not entries in a treasurer's notebook.

## Business model (honest, no traction claimed)

Gotong is free for small community groups: members pay only Stellar network
fees (a fraction of a cent per contribution). The revenue model, if it grows,
is a small per-active-group service fee paid by organizers/communities for
the convenience layer around the free core — round reminders, payment reports,
and support — never a cut of the pot, because Gotong never holds the pot.
No traction is claimed: this is a working testnet demo, not a launched product
with users.

## Read-only member UI

[`ui/index.html`](ui/index.html) is a single static page (no build step, no
keys, no signing) that reads Horizon testnet: paste an address to see the
claimable balances still active for it. Totals are shown per asset and per
role — pot as round recipient separately from amounts the same address sent
and could reclaim as sender, so a sender checking their own address never
sees reclaimable contributions mislabelled as a recipient pot. Each balance
shows its status against the current time (locked / claimable now / expired
for the recipient, sender reclaim next), the sender, and the claim window in
plain language with WIB (Asia/Jakarta) dates. The page follows Horizon
pagination (50 per page, up to 10 pages) and warns explicitly if results
were truncated instead of silently stopping at 50. Members can verify who
has paid and when the pot unlocks without trusting the organizer's
notebook. Open the file in a browser, or serve the folder with any static
file server.

**Live locked example (testnet, created 24 Dec 2026):** one 5 XLM
contribution is locked right now for recipient
`GB2ERLVZXIH7YZTK2LXSDRVJF5IXAAZSIEHNBBIJLYIAGXZPLVIBNZGM` — claimable by
that recipient only from 23 Jan 2027 09:00 WIB, reclaimable by the sender
only from 30 Jan 2027 if never claimed (lock tx
`7733a683366dc38f1081386ba72be71c2cf9ec396abc88438d3ffa94c2c25fa8`).
Open `ui/index.html` and click the live-example button, or check the
[claimable balance on the testnet explorer](https://stellar.expert/explorer/testnet/claimable-balance/000000003bbf329bffd800bcfd00fa07aeb28014db1a2ecb5d6812beff4f4e91df35778b).
Nobody else — in particular no organizer — is a claimant.

## How to run

Requirements: Node.js ≥ 20 and internet access (Stellar testnet + Friendbot).
No real money, no API keys, no secrets needed.

```bash
npm install
npm run demo
```

That one command runs the full flow on **Stellar testnet**:

1. Creates an organizer + 3 member accounts, funded free via Friendbot.
2. Registers the group on-chain (`manageData`).
3. Round 1: the two non-recipient members lock 5 XLM each as claimable
   balances payable only to the round-1 recipient after the unlock time.
4. Attempts an early claim — the network rejects it (the lock is real).
5. Waits for the unlock time, the recipient claims both contributions, and
   the balance increase (pot minus tiny fees) is verified and printed.

Tx hashes and public keys are written to `demo-state.json` (never secrets).

```bash
npm run demo:extended
```

The extended demo proves the two money paths the round-1 demo does not:
rotation actually shifts (round 1 pays member 1, round 2 pays member 2,
and the round-1 recipient contributes in round 2; an early claim in round
2 is rejected, the pot is claimed after unlock), and sender reclaim (a
contribution whose recipient never claims is reclaimed by the sender after
`reclaimAt`; an early reclaim attempt is rejected first). Results merge
into `demo-state.json` under `extendedDemo`.

Run the unit tests (rotation logic + claim predicates, no network):

```bash
npm test
```

### Environment variables (all optional, no secrets required)

| Variable | Default | Meaning |
|---|---|---|
| `GOTONG_CONTRIBUTION_XLM` | `5` | Contribution per member per round (testnet XLM) |
| `GOTONG_UNLOCK_SECONDS` | `75` | Seconds until the round pot unlocks in the demo |
| `GOTONG_ORGANIZER_SECRET` | *(ephemeral)* | Testnet organizer secret key, if you want a persistent organizer account |
| `STELLAR_HORIZON_URL` | `https://horizon-testnet.stellar.org` | Horizon endpoint |

## Verified on Stellar testnet

Recorded runs are committed in [`demo-state.json`](demo-state.json). Every
hash can be checked on
[stellar.expert testnet explorer](https://stellar.expert/explorer/testnet).

Extended demo run (21 Dec 2026, testnet XLM, no real money): group
registration `345d6438…b4d8b`; round 1 recipient member 1, locked
`b98d822d…737a` + `ba2cde09…2a76`, early claim rejected
(`op_cannot_claim`), claimed `f23f515d…0715` + `c2cee84f…a1d6`, balance
10000 → 10009.99997 XLM. Round 2 recipient shifted to member 2, locked
`c1212779…5a9a` (from the round-1 recipient) + `5a562a53…2036`, early
claim rejected (`op_cannot_claim`), claimed `157144f3…4a91` +
`ac47f919…6405`, balance 9994.99999 → 10004.99996 XLM. Sender reclaim:
2 XLM locked `08a47be8…41b5` for a recipient who never claimed, early
reclaim rejected (`op_cannot_claim`), sender reclaimed after `reclaimAt`
in `2bea1e69…a4d`, balance 10002.99995 → 10004.99993 XLM.

Judge quick verification — every transaction above, clickable:

| Step | Testnet transaction |
|---|---|
| Group registration (manageData) | [`345d6438…4d8b`](https://stellar.expert/explorer/testnet/tx/345d6438419a3711c02cf8c1781f30d3edaedb85ccea81d3275c6bf4c0cb4d8b) |
| Round 1 — recipient member 1: contributions locked | [`b98d822d…737a`](https://stellar.expert/explorer/testnet/tx/b98d822d8344f39fab60ece087eb91e54a1b4e8b34d4a22c99160378ec3a737a) + [`ba2cde09…2a76`](https://stellar.expert/explorer/testnet/tx/ba2cde091b4d39c07a77cd38000964a3a102b2009ad59c95d040b32e893b2a76) |
| Round 1 — recipient member 1: pot claimed after unlock | [`f23f515d…0715`](https://stellar.expert/explorer/testnet/tx/f23f515dc3c7179ba4273580f9f19d2a46263f5ac3a1d5f52c594f0b15c50715) + [`c2cee84f…a1d6`](https://stellar.expert/explorer/testnet/tx/c2cee84f6705f0fba4ee780f500638d9ebf8f75b6abf3fcc46eb82834660a1d6) |
| Round 2 — recipient shifted to member 2: contributions locked | [`c1212779…5a9a`](https://stellar.expert/explorer/testnet/tx/c1212779e46459fa77b12efb33c83cc625e00d0cfbe4b50d72d3e47af79f5a9a) + [`5a562a53…2036`](https://stellar.expert/explorer/testnet/tx/5a562a53307f50802a4b233a645d3f81934052205389e8745e83913a417e2036) |
| Round 2 — recipient shifted to member 2: pot claimed after unlock | [`157144f3…4a91`](https://stellar.expert/explorer/testnet/tx/157144f3f3d3e26befdaf17d9039a6883e67fd4999e9a1dc016974aebe164a91) + [`ac47f919…6405`](https://stellar.expert/explorer/testnet/tx/ac47f919f8d89a12aff7a560b6b851005deb53a340ed872ed9931ff49a8a6405) |
| Sender reclaim: contribution locked (recipient never claims) | [`08a47be8…41b5`](https://stellar.expert/explorer/testnet/tx/08a47be8e0c78a01bfc1eb9e9917a786dad551010ec36f43edb6256a975f41b5) |
| Sender reclaim: reclaimed after `reclaimAt` | [`2bea1e69…a4d`](https://stellar.expert/explorer/testnet/tx/2bea1e6975365e6ab44f2587d19012c70fea240bc8cce95016bc01d4b4529a4d) |
| Live locked example (24 Dec 2026, still locked) | [`7733a683…fa8`](https://stellar.expert/explorer/testnet/tx/7733a683366dc38f1081386ba72be71c2cf9ec396abc88438d3ffa94c2c25fa8) |

## How it works

```
Round r:  recipient = members[(r-1) % n]
          every other member ──createClaimableBalance──▶ locked balance
                                   claimants: [recipient unlockAt <= t < reclaimAt,
                                               sender    t >= reclaimAt]
          recipient ──claimClaimableBalance (inside the window)──▶ pot
```

- `src/rotation.js` — pure rotation/pot logic, unit-tested.
- `src/predicates.js` — the time-lock claimants; the heart of the design.
- `src/stellar.js` — Horizon client: Friendbot, group registration,
  contribute, claim.
- `src/demo.js` — the one-command end-to-end demo above.
- `src/demo-extended.js` — round-2 rotation shift + sender reclaim proof.

## Honest limitations

- **Default risk is social, not solved by cryptography.** A member who receives
  the pot early could stop contributing in later rounds. Gotong makes every
  payment (and non-payment) publicly verifiable, which strengthens social
  enforcement, but it cannot force future contributions. Roadmap: on-chain
  reputation from completed cycles, optional collateral, and ordering by trust.
- **Testnet XLM demo.** Mainnet would use a stablecoin (e.g. USDC on Stellar)
  so the pot keeps rupiah/dollar value; the claimable-balance design is
  asset-agnostic and unchanged.
- **Identity is off-chain.** Groups still know each other socially; Gotong does
  not do KYC. That is deliberate for community arisan.
- **No Soroban contract yet.** Native claimable balances were chosen because
  they need no custodian, cost almost nothing, and are enforced by the network
  itself. A Soroban contract is the roadmap for automatic round scheduling and
  reputation scoring.
- **Demo-grade edges, known and not hidden.** "Organizer is not a claimant"
  holds by construction in the demo flow; the predicate builder does not yet
  take an organizer argument to enforce it. Contribution lookup after submit
  matches sponsor + amount + recipient, which could pick an older identical
  balance. Member secrets in the demo are ephemeral, so a crashed demo run
  can strand its testnet balances. These are testnet-demo limits to fix
  before any real-money use, not properties claimed as solved.

## Roadmap

1. Full web UI for groups: create group, share invite link, watch rounds fill
   and unlock. (A read-only verification page already ships in `ui/index.html`.)
2. USDC (mainnet) contributions + rupiah on/off-ramp guidance.
3. Soroban contract for round scheduling, late flags, and reputation.
4. WhatsApp-friendly notifications (where arisan groups actually live).

## License

MIT
