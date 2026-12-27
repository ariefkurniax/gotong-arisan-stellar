import { test } from "node:test";
import assert from "node:assert/strict";
import {
  contributorsForRound,
  potForRound,
  recipientForRound,
  totalRounds,
} from "../src/rotation.js";
import { lockedContributionClaimants } from "../src/predicates.js";

const A = "GAHVDMDMHMPLYTJ7WBDLM4RQTWT2RZSKVYXIKTMZAXYBAV6MXNS27LGS";
const B = "GCYDZRHRD3JKT4JQKKRID4LOUZQ3DNUSTDS3DU7HMDNKGKUZWDFK64T7";
const C = "GB7ZYGEBNRC6QN2TK3LZWUHC5SU4PINJ5UXGIWLAZMKZJDJX2DAR4O4Y";
const members = [A, B, C];

test("rotation pays every member exactly once per cycle", () => {
  assert.equal(recipientForRound(members, 1), A);
  assert.equal(recipientForRound(members, 2), B);
  assert.equal(recipientForRound(members, 3), C);
  assert.equal(recipientForRound(members, 4), A);
  assert.equal(totalRounds(members), 3);
});

test("contributors are everyone except the recipient", () => {
  assert.deepEqual(contributorsForRound(members, 1), [B, C]);
  assert.deepEqual(contributorsForRound(members, 2), [A, C]);
});

test("pot is contribution times the number of contributors", () => {
  assert.equal(potForRound(members, "5"), "10");
  assert.equal(potForRound(members, "2.5"), "5");
});

test("invalid groups and rounds are rejected", () => {
  assert.throws(() => recipientForRound([A], 1));
  assert.throws(() => recipientForRound([A, A], 1));
  assert.throws(() => recipientForRound(members, 0));
  assert.throws(() => potForRound(members, "0"));
});

test("locked contribution claimants: recipient window expires at reclaimAt, sender reclaim after, nobody else", () => {
  const claimants = lockedContributionClaimants({
    recipient: A,
    sender: B,
    unlockAt: 1_800_000_000,
    reclaimAt: 1_800_604_800,
  });
  assert.equal(claimants.length, 2);
  assert.equal(claimants[0].destination, A);
  assert.equal(claimants[1].destination, B);
  // Recipient: NOT(before unlockAt) AND (before reclaimAt), so the
  // recipient window is [unlockAt, reclaimAt) and cannot race the
  // sender's reclaim after reclaimAt.
  assert.equal(claimants[0].predicate.type, "claimPredicateAnd");
  const [fromUnlock, untilReclaim] = claimants[0].predicate.andPredicates;
  assert.equal(fromUnlock.type, "claimPredicateNot");
  assert.equal(fromUnlock.notPredicate.type, "claimPredicateBeforeAbsoluteTime");
  assert.equal(fromUnlock.notPredicate.absBefore, 1800000000n);
  assert.equal(untilReclaim.type, "claimPredicateBeforeAbsoluteTime");
  assert.equal(untilReclaim.absBefore, 1800604800n);
  // Sender: NOT(before reclaimAt), claimable only at/after reclaimAt.
  assert.equal(claimants[1].predicate.type, "claimPredicateNot");
  assert.equal(
    claimants[1].predicate.notPredicate.type,
    "claimPredicateBeforeAbsoluteTime",
  );
  assert.equal(claimants[1].predicate.notPredicate.absBefore, 1800604800n);
});

test("predicate guard rails", () => {
  assert.throws(() =>
    lockedContributionClaimants({ recipient: A, sender: A, unlockAt: 1, reclaimAt: 2 }),
  );
  assert.throws(() =>
    lockedContributionClaimants({ recipient: A, sender: B, unlockAt: 2, reclaimAt: 2 }),
  );
});

import {
  amountToStroops,
  claimEligibility,
  matchesLockedContribution,
} from "../src/predicates.js";

test("claim window boundaries: unlockAt-1 / unlockAt / reclaimAt-1 / reclaimAt / reclaimAt+1", () => {
  const w = { unlockAt: 1_800_000_000, reclaimAt: 1_800_000_600 };
  assert.deepEqual(claimEligibility(w, w.unlockAt - 1), { recipient: false, sender: false });
  assert.deepEqual(claimEligibility(w, w.unlockAt), { recipient: true, sender: false });
  assert.deepEqual(claimEligibility(w, w.reclaimAt - 1), { recipient: true, sender: false });
  assert.deepEqual(claimEligibility(w, w.reclaimAt), { recipient: false, sender: true });
  assert.deepEqual(claimEligibility(w, w.reclaimAt + 1), { recipient: false, sender: true });
});

test("organizer enforcement and input validation", () => {
  const base = { recipient: A, sender: B, unlockAt: 1_800_000_000, reclaimAt: 1_800_000_600 };
  // Pure organizer distinct from both parties: fine.
  assert.equal(lockedContributionClaimants({ ...base, organizer: C }).length, 2);
  // Organizer as recipient or sender: rejected.
  assert.throws(() => lockedContributionClaimants({ ...base, organizer: A }), /organizer/);
  assert.throws(() => lockedContributionClaimants({ ...base, organizer: B }), /organizer/);
  // Bad StrKeys and timestamps rejected.
  assert.throws(() => lockedContributionClaimants({ ...base, recipient: "not-a-key" }));
  assert.throws(() => lockedContributionClaimants({ ...base, sender: A.slice(0, 55) + "A" }));
  assert.throws(() => lockedContributionClaimants({ ...base, unlockAt: 0 }));
  assert.throws(() => lockedContributionClaimants({ ...base, unlockAt: 1.5 }));
  assert.throws(() => lockedContributionClaimants({ ...base, reclaimAt: 99_999_999_999 }));
  // Amount validation in stroops.
  assert.equal(amountToStroops("5"), 50_000_000n);
  assert.equal(amountToStroops("0.0000001"), 1n);
  assert.throws(() => amountToStroops("0"));
  assert.throws(() => amountToStroops("-1"));
  assert.throws(() => amountToStroops("1.00000001"));
  assert.throws(() => amountToStroops("abc"));
});

test("exact claimable-balance lookup match rejects older identical balance", () => {
  const want = { sender: B, recipient: A, amount: "5", unlockAt: 1_800_000_000, reclaimAt: 1_800_000_600 };
  const record = (unlockAt, reclaimAt) => ({
    id: "x",
    asset: "native",
    amount: "5.0000000",
    sponsor: B,
    claimants: [
      {
        destination: A,
        predicate: {
          and: [
            { not: { abs_before_epoch: String(unlockAt) } },
            { abs_before_epoch: String(reclaimAt) },
          ],
        },
      },
      { destination: B, predicate: { not: { abs_before_epoch: String(reclaimAt) } } },
    ],
  });
  assert.equal(matchesLockedContribution(record(want.unlockAt, want.reclaimAt), want), true);
  // Same amount + recipient but older window: not a match.
  assert.equal(matchesLockedContribution(record(want.unlockAt - 86400, want.reclaimAt - 86400), want), false);
  // Old-style recipient predicate without expiry: not a match.
  const oldStyle = record(want.unlockAt, want.reclaimAt);
  oldStyle.claimants[0].predicate = { not: { abs_before_epoch: String(want.unlockAt) } };
  assert.equal(matchesLockedContribution(oldStyle, want), false);
});
