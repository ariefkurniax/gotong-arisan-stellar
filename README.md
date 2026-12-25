# Gotong — Arisan Tanpa Bendahara

**Rotating savings (arisan / ROSCA) on Stellar where the organizer never holds the money.**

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
  round's recipient, and **only at/after the round's unlock time**
  (`NOT(before unlockAt)` predicate).
- If the recipient never claims, the sender can reclaim after a later deadline.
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
keys, no signing) that reads Horizon testnet: paste a round recipient's
address to see the claimable balances still locked for them — total pot,
sender of each contribution, and the unlock/reclaim times in plain language.
Members can verify who has paid and when the pot unlocks without trusting the
organizer's notebook. Open the file in a browser, or serve the folder with
any static file server.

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

## How it works

```
Round r:  recipient = members[(r-1) % n]
          every other member ──createClaimableBalance──▶ locked balance
                                   claimants: [recipient after unlockAt,
                                               sender    after reclaimAt]
          recipient ──claimClaimableBalance (after unlockAt)──▶ pot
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

## Roadmap

1. Full web UI for groups: create group, share invite link, watch rounds fill
   and unlock. (A read-only verification page already ships in `ui/index.html`.)
2. USDC (mainnet) contributions + rupiah on/off-ramp guidance.
3. Soroban contract for round scheduling, late flags, and reputation.
4. WhatsApp-friendly notifications (where arisan groups actually live).

## License

MIT
