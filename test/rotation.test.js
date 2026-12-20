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

test("locked contribution claimants: recipient after unlock, sender reclaim later, nobody else", () => {
  const claimants = lockedContributionClaimants({
    recipient: A,
    sender: B,
    unlockAt: 1_800_000_000,
    reclaimAt: 1_800_604_800,
  });
  assert.equal(claimants.length, 2);
  assert.equal(claimants[0].destination, A);
  assert.equal(claimants[1].destination, B);
  // Both predicates are NOT(before t): claimable only at/after t.
  assert.equal(claimants[0].predicate.type, "claimPredicateNot");
  assert.equal(
    claimants[0].predicate.notPredicate.type,
    "claimPredicateBeforeAbsoluteTime",
  );
  assert.equal(claimants[0].predicate.notPredicate.absBefore, 1800000000n);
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
