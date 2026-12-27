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

**Check it yourself — hosted demo (testnet, no real money):**
[https://ariefkurniax.github.io/gotong-arisan-stellar/ui/](https://ariefkurniax.github.io/gotong-arisan-stellar/ui/)
· **Demo video (87s, English narration + captions):**
[`demo/gotong-demo-87s.mp4`](https://github.com/ariefkurniax/gotong-arisan-stellar/blob/main/demo/gotong-demo-87s.mp4)
— the read-only member page, live on GitHub Pages. It reads Stellar
**testnet only** (test XLM, no real money), no keys, no signing. Source:
[`ui/index.html`](https://github.com/ariefkurniax/gotong-arisan-stellar/blob/main/ui/index.html).
**Language note:** the UI labels are in Indonesian (the members' language);
in English they read: *Cek Arisan* = "check the arisan", *Alamat yang
dicek* = "address to check", *Cek di Horizon testnet* = "check on Horizon
testnet", *Lihat contoh live terkunci — legacy* = "view the live locked example
(legacy, old predicate with no expiry)",
*terkunci* = "locked", *Pengirim/sponsor* = "sender/sponsor".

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
  contribution) is recorded on-chain in the organizer's account data
  entries (`manageData`). **Those entries are mutable, not immutable:**
  whoever controls the organizer account can overwrite or delete them in
  a later transaction, so the current entries alone are not proof of the
  group members originally agreed — verify them against the registration
  transaction and the hash agreed at the start. Changing the entries
  cannot redirect an already-locked contribution (its two claimants were
  fixed when the balance was created), but members who blindly trust the
  current entries could be misled about membership or order for future
  rounds. That is the trust boundary of the config hash: a checkable
  commitment as of its registration transaction, not a permanent record.
- Every contribution and claim is a public Stellar transaction. The ledger is
  the group ledger book; any member can verify the whole history in an explorer.

## Roles: organizer, organizer-as-member, and a member who does not pay

- **Pure organizer.** The organizer registers the group configuration
  on-chain and coordinates rounds, but is **never a claimant** on any
  member's contribution and cannot touch the pot. Only two addresses can
  ever claim a locked contribution: that round's recipient inside the claim
  window, and the sender reclaiming after `reclaimAt`.
- **Organizer who is also a member.** In many real arisan the organizer also
  joins as a member. Then the same person wears two hats: as organizer they
  still cannot touch anyone's contribution; as a member they contribute,
  receive the pot in their own round, and reclaim their own unclaimed
  contribution exactly like any other member — no extra power over other
  members' money. This separation is enforced in code: the predicate
  builder takes the organizer address and rejects any contribution where
  the organizer would be the recipient or the sender in the
  pure-organizer flow, and validates addresses, timestamps, and amount
  (unit-tested, including claim-window boundary times). **Explicitly: an
  organizer who is also a member can receive the pot in their own round
  and reclaim their own unclaimed contribution, but has no claim on any
  other member's contribution — the organizer role itself never adds a
  claimant.**

  **The boundary in one line:** a pure organizer never claims anything,
  on any round; an organizer-as-member claims only what any member
  could — the pot in their own round as recipient, and reclaim of their
  own unclaimed contribution as sender — and never another member's pot
  or contribution.
- **A member who does not pay.** Gotong cannot force anyone to contribute —
  no protocol can pull money a member never locked. What it changes is
  visibility: the pot is only the contributions actually locked on-chain,
  so a missing contribution is publicly visible as the absence of that
  member's lock transaction, instead of a notebook entry the treasurer
  could edit. The round recipient claims what was really locked; members
  who did lock can reclaim after `reclaimAt` if the recipient never claims.
  Social enforcement (the group seeing exactly who paid) replaces blind
  trust, but default risk itself is not solved by cryptography.

## Trust boundaries

| Party / component | Trusted for | Not trusted / cannot do | How members verify |
|---|---|---|---|
| Stellar network | Enforcing each balance's time predicate exactly as created | Cannot force a member to lock a contribution | Claim/reclaim transactions and rejections in an explorer |
| Pure organizer | Registering the group config and coordinating rounds | Is never a claimant; cannot claim, redirect, or touch any locked contribution | Compare the organizer address against the two claimants on each balance |
| Organizer-as-member | The above, plus contributing like a member | Claims only their own round's pot and reclaim of their own contribution; the organizer hat adds no claim on anyone else's money | Same claimant check, per balance |
| Sender (member) | Actually locking their contribution | Cannot claim another member's contribution, or reclaim before `reclaimAt` | Their lock transaction is public; a missing lock is publicly visible |
| Recipient | Claiming inside `unlockAt <= t < reclaimAt` | Cannot claim early, and on new balances cannot claim at/after `reclaimAt` (legacy balances without expiry are labelled as such) | Claim transaction timestamp vs the balance's predicate |
| Group config (`manageData` entries + hashes) | A hash commitment as of the registration transaction | **Mutable:** the organizer account holder can overwrite/delete the current entries later; they are not an immutable record and cannot change already-locked balances | Check the registration transaction / agreed hash, not only the current entries |
| Hosted UI, Horizon, explorer | Read-only display of public testnet data | No keys, no signing; cannot move funds. A wrong/down Horizon can mislead the display, and unknown/foreign predicates are excluded from totals rather than guessed | Cross-check the Horizon / stellar.expert links in the evidence tables below |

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
sees reclaimable contributions mislabelled as a recipient pot. A balance
whose predicate does not exactly match a Gotong recipient/sender lock
shape is labelled unknown and excluded from both totals — it is never
counted into the recipient pot by fallback. Each balance
shows its status against the current time (locked / claimable now / expired
for the recipient, sender reclaim next), the sender, and the claim window in
plain language with WIB (Asia/Jakarta) dates. The page follows Horizon
pagination (50 per page, up to 10 pages) and warns explicitly if results
were truncated instead of silently stopping at 50. Members can verify who
has paid and when the pot unlocks without trusting the organizer's
notebook. **Use the hosted demo first:**
[https://ariefkurniax.github.io/gotong-arisan-stellar/ui/](https://ariefkurniax.github.io/gotong-arisan-stellar/ui/)
— nothing to install or serve. (Optional, secondary alternative for
offline/local inspection only: open `ui/index.html` as a local file, or
serve the folder with any static file server.) While a lookup is loading both buttons are disabled, a
request token makes only the latest lookup render (a slow earlier response
can never overwrite a newer one), and totals/counts are kept per asset
and per role so mixed assets are never added or counted together.
**UI limitation, honestly:** the page depends on Horizon testnet being
reachable from the visitor's browser; if Horizon is down, slow, or the
browser is offline, the page shows a "Gagal memuat" (failed to load)
message and no totals — in that case verify directly via the Horizon /
explorer links in the claim → evidence table below. It is a read-only
verification page, not a wallet: it cannot claim, reclaim, or sign
anything.

**Live locked example (testnet, created 24 Dec 2026) — legacy predicate:**
this balance was created before the expiring recipient window was added, so
its recipient predicate has **no expiry**: from 30 Jan 2027 both the
recipient and the sender would be eligible and whoever claimed first would
win. It is kept as a live, checkable example and labelled legacy honestly;
every new contribution (including the 27 Dec 2026 proof below) uses the
expiring window `unlockAt <= t < reclaimAt`, where that race cannot happen.
One 5 test XLM (testnet, no real money)
contribution is locked right now for recipient
`GB2ERLVZXIH7YZTK2LXSDRVJF5IXAAZSIEHNBBIJLYIAGXZPLVIBNZGM` — claimable by
that recipient only from 23 Jan 2027 09:00 WIB, reclaimable by the sender
only from 30 Jan 2027 if never claimed (lock tx
`7733a683366dc38f1081386ba72be71c2cf9ec396abc88438d3ffa94c2c25fa8`).
On the [hosted demo](https://ariefkurniax.github.io/gotong-arisan-stellar/ui/),
click the **legacy** live-example button (*Lihat contoh live terkunci —
legacy*), or check the
[claimable balance on the testnet explorer](https://stellar.expert/explorer/testnet/claimable-balance/000000003bbf329bffd800bcfd00fa07aeb28014db1a2ecb5d6812beff4f4e91df35778b).
(Opening the local `ui/index.html` file and clicking the same button is
only an optional, secondary alternative.) Nobody else — in particular no
organizer — is a claimant.

## How to run

Requirements: Node.js ≥ 20 and internet access (Stellar testnet + Friendbot).
No real money, no API keys, no secrets needed.

### Judge quickstart (copy-paste, ~3 minutes total)

```bash
git clone https://github.com/ariefkurniax/gotong-arisan-stellar.git
cd gotong-arisan-stellar
npm ci
npm test
npm run proof
```

- `npm ci` installs the exact locked dependencies (seconds to ~1 minute).
- `npm test` runs the 10 unit tests, no network, ~2 seconds. **Expected
  success output:** `tests 10`, `pass 10`, `fail 0`.
- `npm run proof` runs the fresh expiring-window proof on Stellar
  **testnet** with ephemeral Friendbot-funded accounts. It waits for real
  time locks (unlock after ~30 s, reclaim window after ~90 s), so expect
  **~2 minutes** end to end. **Expected success output** includes, in
  order: `A early claim (before unlockAt): rejected (op_cannot_claim)`,
  `A recipient claim inside window: succeeded tx …`,
  `B recipient claim at/after reclaimAt (window expired): rejected
  (op_cannot_claim)`, `B sender reclaim at/after reclaimAt: succeeded
  tx …`, and finally **`PROOF PASS`**.
- **Dirty working tree after a run is normal:** `npm run proof` rewrites
  `evidence-2026-12-27.json` and `npm run demo` / `npm run demo:extended`
  rewrite `demo-state.json` with your run's public keys and tx hashes
  (never secrets). Seeing those files as modified in `git status` is
  expected — discard them with
  `git checkout -- demo-state.json evidence-2026-12-27.json` if you want
  the committed evidence back.
- **Optional secret is testnet-only:** no secret is needed at all. If you
  set the optional `GOTONG_ORGANIZER_SECRET` (see below), it must be a
  **Stellar testnet** secret — never put a mainnet secret in this demo.
- The member UI ([hosted demo](https://ariefkurniax.github.io/gotong-arisan-stellar/ui/))
  is in Indonesian with English glosses noted at the top of this README;
  it is read-only, testnet-only, and needs no keys or signing.

### Full demo

```bash
npm run demo
```

That one command runs the full flow on **Stellar testnet**:

1. Creates an organizer + 3 member accounts, funded free via Friendbot.
2. Registers the group on-chain (`manageData`).
3. Round 1: the two non-recipient members lock 5 test XLM each (testnet, no real money) as claimable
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
| `GOTONG_ORGANIZER_SECRET` | *(ephemeral)* | Optional **testnet-only** organizer secret key for a persistent organizer account — never a mainnet secret |
| `STELLAR_HORIZON_URL` | `https://horizon-testnet.stellar.org` | Horizon endpoint |

## Verified on Stellar testnet

**What was proven, in plain language** (all amounts are testnet/test XLM,
no real money):

1. **Money locked for one named person only.** In round 1, the two members
   who were not receiving locked 5 test XLM each, payable only to that
   round's recipient. The organizer was not able to claim any of it.
2. **Taking it early failed.** The recipient tried to claim before the
   unlock time and the Stellar network itself rejected the claim
   (`op_cannot_claim`) — the lock is enforced by the network, not by an
   app rule or a treasurer's promise.
3. **Claiming after unlock worked.** After the unlock time the recipient
   claimed both locked contributions and their balance rose by the pot
   (minus tiny testnet fees).
4. **The turn really rotates.** In round 2 a different member was the
   recipient, the round-1 recipient contributed like everyone else, an
   early claim was rejected again, and the new recipient claimed after
   unlock.
5. **Unclaimed money returns to the sender.** One contribution of
   2 test XLM was locked for a recipient who never claimed; an early reclaim by
   the sender was rejected, and after the reclaim deadline the sender
   successfully took their own contribution back.
6. **The recipient window really expires (fresh proof, 27 Dec 2026).**
   After the expiring-window predicate fix, a new testnet run
   (`npm run proof`, evidence in
   [`evidence-2026-12-27.json`](evidence-2026-12-27.json)) locked
   2 test XLM and 3 test XLM with a pure organizer who is never a
   claimant: an early claim was rejected (`op_cannot_claim`), the
   recipient claimed inside the window, then on the second balance the
   recipient's claim at/after `reclaimAt` was rejected by the network
   (window expired — no first-claim-wins race) and the sender reclaimed
   successfully.

**Exact checkable figures** (re-verified 27 Dec 2026):

- Unit tests: `npm test` passes **10/10** (rotation logic, claim
  predicates incl. boundary times unlockAt-1/unlockAt/reclaimAt-1/
  reclaimAt/reclaimAt+1, organizer enforcement, exact balance-lookup
  matching, and strict UI role classification so unknown/foreign
  predicates never count into the recipient pot; no network).
- Recorded demo transactions: **16 recorded testnet transactions** in
  [`demo-state.json`](demo-state.json) — 5 from the first demo run
  (20 Dec 2026: group registration, 2 contributions locked, 2 claims) and
  11 from the extended demo (21 Dec 2026: group registration, round 1
  lock/claim, round 2 lock/claim, sender-reclaim lock/reclaim). The
  rejected early-claim/early-reclaim attempts are recorded as flags in the
  same file; rejected transactions do not produce a successful hash.
- Live locked example (separate from the 16 above): **5 test XLM** locked
  24 Dec 2026, claimable by the recipient only from **23 Jan 2027
  09:00 WIB**, reclaimable by the sender only from **30 Jan 2027** if
  never claimed (details in "Read-only member UI" above).

Recorded runs are committed in [`demo-state.json`](demo-state.json). Every
hash can be checked on
[stellar.expert testnet explorer](https://stellar.expert/explorer/testnet).

Extended demo run (21 Dec 2026, testnet XLM, no real money): group
registration `345d6438…b4d8b`; round 1 recipient member 1, locked
`b98d822d…737a` + `ba2cde09…2a76`, early claim rejected
(`op_cannot_claim`), claimed `f23f515d…0715` + `c2cee84f…a1d6`, balance
10000 → 10009.99997 test XLM. Round 2 recipient shifted to member 2, locked
`c1212779…5a9a` (from the round-1 recipient) + `5a562a53…2036`, early
claim rejected (`op_cannot_claim`), claimed `157144f3…4a91` +
`ac47f919…6405`, balance 9994.99999 → 10004.99996 test XLM. Sender reclaim:
2 test XLM locked `08a47be8…41b5` for a recipient who never claimed, early
reclaim rejected (`op_cannot_claim`), sender reclaimed after `reclaimAt`
in `2bea1e69…a4d`, balance 10002.99995 → 10004.99993 test XLM.

### Claim → evidence (click to verify)

Every main claim, linked to its evidence. Rejected attempts produce no
successful transaction hash, so those rows link the recorded rejection
flag in the evidence file plus the lock transaction it was attempted
against.

| Claim | Evidence |
|---|---|
| Early claim (before `unlockAt`) is rejected by the network (`op_cannot_claim`) | [`evidence-2026-12-27.json` → `earlyClaimRejected: true`](https://github.com/ariefkurniax/gotong-arisan-stellar/blob/main/evidence-2026-12-27.json) · lock tx on [Horizon testnet](https://horizon-testnet.stellar.org/transactions/ea1621980ee888f9845227a59ab8dc89f8dc4c874e1a0778d44966e20c521956) |
| Recipient claims inside the window (`unlockAt <= t < reclaimAt`) | Claim tx on [Horizon testnet](https://horizon-testnet.stellar.org/transactions/74266338a6b055495b96318a5f871b454db165ba3e13078bf4107b552a1f2a31) · [explorer](https://stellar.expert/explorer/testnet/tx/74266338a6b055495b96318a5f871b454db165ba3e13078bf4107b552a1f2a31) |
| Recipient claim at/after `reclaimAt` is rejected (window expired, no first-claim-wins race) | [`evidence-2026-12-27.json` → `recipientClaimAfterReclaimRejected: true`](https://github.com/ariefkurniax/gotong-arisan-stellar/blob/main/evidence-2026-12-27.json) · lock tx on [Horizon testnet](https://horizon-testnet.stellar.org/transactions/d807ea7aa0a57cf2acf7f8f6f67c1bc6636c4de750732a0d7ded8881a1f080cf) |
| Sender reclaims after `reclaimAt` when the recipient never claims | Reclaim tx on [Horizon testnet](https://horizon-testnet.stellar.org/transactions/c66df094dee3fa1425d2597be25d73fa56765b5ae3daf24287b1733ce79ceb33) · earlier extended-demo reclaim [explorer](https://stellar.expert/explorer/testnet/tx/2bea1e6975365e6ab44f2587d19012c70fea240bc8cce95016bc01d4b4529a4d) |
| A pure organizer is never a claimant and cannot touch the pot | Proof organizer account [`GA4UL4CQ…STDYJ5` on Horizon testnet](https://horizon-testnet.stellar.org/accounts/GA4UL4CQDGYJMQKZR2GY5FP6A6Z4KCK7C632XXU46XP6GFTYORSTDYJ5) (compare its address against the claimants in [`evidence-2026-12-27.json`](https://github.com/ariefkurniax/gotong-arisan-stellar/blob/main/evidence-2026-12-27.json)) · predicate code [`src/predicates.js`](https://github.com/ariefkurniax/gotong-arisan-stellar/blob/main/src/predicates.js) |
| Unit tests pass 10/10 (rotation, predicates incl. boundaries, organizer enforcement, strict UI role classification) | Test sources [`test/rotation.test.js`](https://github.com/ariefkurniax/gotong-arisan-stellar/blob/main/test/rotation.test.js) + [`test/ui-role.test.js`](https://github.com/ariefkurniax/gotong-arisan-stellar/blob/main/test/ui-role.test.js) — run `npm test`, expect `pass 10`, `fail 0` |
| Live locked example: 5 test XLM still locked (legacy predicate, see label above) | [Hosted UI on GitHub Pages](https://ariefkurniax.github.io/gotong-arisan-stellar/ui/) · [claimable balance on the testnet explorer](https://stellar.expert/explorer/testnet/claimable-balance/000000003bbf329bffd800bcfd00fa07aeb28014db1a2ecb5d6812beff4f4e91df35778b) · lock tx on [Horizon testnet](https://horizon-testnet.stellar.org/transactions/7733a683366dc38f1081386ba72be71c2cf9ec396abc88438d3ffa94c2c25fa8) |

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
| Fresh proof 27 Dec 2026 — A locked (2 test XLM) | [`ea162198…1956`](https://stellar.expert/explorer/testnet/tx/ea1621980ee888f9845227a59ab8dc89f8dc4c874e1a0778d44966e20c521956) |
| Fresh proof 27 Dec 2026 — A claimed inside window | [`74266338…2a31`](https://stellar.expert/explorer/testnet/tx/74266338a6b055495b96318a5f871b454db165ba3e13078bf4107b552a1f2a31) |
| Fresh proof 27 Dec 2026 — B locked (3 test XLM), recipient claim after `reclaimAt` rejected | [`d807ea7a…80cf`](https://stellar.expert/explorer/testnet/tx/d807ea7aa0a57cf2acf7f8f6f67c1bc6636c4de750732a0d7ded8881a1f080cf) |
| Fresh proof 27 Dec 2026 — B sender reclaim after `reclaimAt` | [`c66df094…b33`](https://stellar.expert/explorer/testnet/tx/c66df094dee3fa1425d2597be25d73fa56765b5ae3daf24287b1733ce79ceb33) |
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
- **Demo-grade edges, known and not hidden.** Member secrets in the demo
  are ephemeral, so a crashed demo run can strand its testnet balances.
  The group configuration recorded on-chain is a hash commitment, not a
  full member list, and its `manageData` entries are **mutable** by the
  organizer account holder (overwrite/delete in a later transaction) —
  verify the registration transaction/agreed hash, not only the current
  entries (see "Trust boundaries"). These are testnet-demo limits to
  fix before any real-money use, not properties claimed as solved.

## Roadmap

1. Full web UI for groups: create group, share invite link, watch rounds fill
   and unlock. (A read-only verification page already ships in `ui/index.html`.)
2. USDC (mainnet) contributions + rupiah on/off-ramp guidance.
3. Soroban contract for round scheduling, late flags, and reputation.
4. WhatsApp-friendly notifications (where arisan groups actually live).

## Team roles and disclosure

| Role | Who |
|---|---|
| Human lead — direction, decisions, review, submission, responsibility for the project | **Arief Kurnia** |
| AI assistance — research, coding, documentation, and quality control, disclosed here and used under the human lead's direction | AI assistant(s) |

AI assistance was used for research, coding, documentation, and quality
control in building Gotong. The human lead, Arief Kurnia, is responsible
for the project, reviews the work, and submits it. This repository was
created on 20 Dec 2026, during the Stellar Hacks: Full Orbit submission
period, and the work in it was done in that period. Gotong is a testnet
demo with test XLM and no real money; it has no traction and no mainnet
users, and none is claimed. It does not claim to be the first ROSCA on
Stellar (see "How Gotong differs from other Stellar ROSCAs"), and it
cannot force a member to keep contributing in later rounds (see "Honest
limitations").

### Third-party dependencies and licenses

From [`package.json`](package.json) / [`package-lock.json`](package-lock.json):
Gotong has exactly **one direct dependency** —

| Dependency | Version (locked) | License |
|---|---|---|
| [`@stellar/stellar-sdk`](https://www.npmjs.com/package/@stellar/stellar-sdk) | 17.5.0 | Apache-2.0 |

There are no other direct dependencies. The 40 transitive packages the
SDK pulls in are recorded with exact versions in `package-lock.json`;
across all 41 locked packages the licenses are MIT (38 packages),
Apache-2.0 (2 packages: `@stellar/stellar-sdk` and `@stellar/js-xdr`),
and BSD-3-Clause (1 package: `smol-toml`). No other third-party code is vendored in this repository;
the demo proof image in `docs/` was produced for this project.

## License

MIT
