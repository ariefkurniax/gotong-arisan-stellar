import { Claimant, StrKey } from "@stellar/stellar-sdk";

/**
 * Claimants for one locked contribution.
 *
 * The recipient may claim only in the window unlockAt <= t < reclaimAt:
 *   NOT (before unlockAt) AND (before reclaimAt)
 * The sender may reclaim only at/after `reclaimAt`:
 *   NOT (before reclaimAt)
 *
 * The recipient window deliberately expires at reclaimAt. Without that
 * expiry both parties would be eligible after reclaimAt and whoever
 * claimed first would win, so "sender reclaims if the recipient never
 * claimed" would not be guaranteed by the protocol. With the expiry,
 * exactly one side is eligible at any moment: nobody before unlockAt,
 * only the recipient in [unlockAt, reclaimAt), only the sender from
 * reclaimAt on.
 *
 * Nobody else — in particular not the group organizer — is a claimant,
 * so the organizer cryptographically cannot touch the money. That is
 * the whole point of Gotong: arisan without a treasurer holding funds.
 * When `organizer` is supplied (the pure-organizer flow used by the
 * demos), the builder rejects any contribution where the organizer
 * would be the recipient or the sender, enforcing that separation in
 * code instead of only by construction. An organizer who is also a
 * member must contribute/receive through their member account, which
 * is a different address from the organizer account.
 *
 * Note: balances created before this expiry was added (including the
 * recorded demo runs and the live locked example in the README) carry
 * the old recipient predicate NOT(before unlockAt) with no expiry, so
 * the first-claim-wins race still applies to those specific balances.
 */

function assertAddress(label, value) {
  if (!value || !StrKey.isValidEd25519PublicKey(value)) {
    throw new Error(`${label} must be a valid Stellar public key (G...)`);
  }
}

function assertTimestamp(label, value) {
  // Unix seconds, positive and within a sane range (before year 2100).
  if (!Number.isInteger(value) || value <= 0 || value > 4_102_444_800) {
    throw new Error(`${label} must be a sane unix-seconds integer`);
  }
}

export function lockedContributionClaimants({
  recipient,
  sender,
  unlockAt,
  reclaimAt,
  organizer,
}) {
  assertAddress("recipient", recipient);
  assertAddress("sender", sender);
  if (recipient === sender) throw new Error("recipient and sender must differ");
  if (organizer !== undefined) {
    assertAddress("organizer", organizer);
    if (organizer === recipient || organizer === sender) {
      throw new Error(
        "organizer must not be a claimant: organizer cannot be recipient or sender in the pure-organizer flow",
      );
    }
  }
  assertTimestamp("unlockAt", unlockAt);
  assertTimestamp("reclaimAt", reclaimAt);
  if (reclaimAt <= unlockAt) {
    throw new Error("reclaimAt must be after unlockAt");
  }
  return [
    new Claimant(
      recipient,
      Claimant.predicateAnd(
        Claimant.predicateNot(Claimant.predicateBeforeAbsoluteTime(String(unlockAt))),
        Claimant.predicateBeforeAbsoluteTime(String(reclaimAt)),
      ),
    ),
    new Claimant(
      sender,
      Claimant.predicateNot(Claimant.predicateBeforeAbsoluteTime(String(reclaimAt))),
    ),
  ];
}

/**
 * Who may claim at unix time `t` under the predicates above.
 * Exactly one side (or nobody) is eligible at any moment.
 */
export function claimEligibility({ unlockAt, reclaimAt }, t) {
  assertTimestamp("unlockAt", unlockAt);
  assertTimestamp("reclaimAt", reclaimAt);
  if (!Number.isInteger(t) || t < 0) throw new Error("t must be unix seconds");
  return {
    recipient: t >= unlockAt && t < reclaimAt,
    sender: t >= reclaimAt,
  };
}

/** Parse a positive decimal amount string into integer stroops (7dp). */
export function amountToStroops(amount) {
  const s = String(amount).trim();
  if (!/^\d+(\.\d{1,7})?$/.test(s)) {
    throw new Error("amount must be a positive decimal with at most 7 decimal places");
  }
  const [whole, frac = ""] = s.split(".");
  const stroops = BigInt(whole) * 10_000_000n + BigInt(frac.padEnd(7, "0"));
  if (stroops <= 0n) throw new Error("amount must be positive");
  return stroops;
}

function predicateEpoch(node) {
  if (!node || typeof node !== "object") return null;
  if (node.abs_before_epoch !== undefined) return Number(node.abs_before_epoch);
  return null;
}

/**
 * Exact match of a Horizon claimable-balance record against the
 * contribution we just created: sponsor, native asset, amount in
 * stroops, and both claimants with their exact time predicates.
 * This prevents picking an older identical amount+recipient balance.
 */
export function matchesLockedContribution(
  record,
  { sender, recipient, amount, unlockAt, reclaimAt },
) {
  if (!record || record.asset !== "native" || record.sponsor !== sender) return false;
  try {
    if (amountToStroops(record.amount) !== amountToStroops(amount)) return false;
  } catch {
    return false;
  }
  const claimants = record.claimants ?? [];
  if (claimants.length !== 2) return false;
  const recip = claimants.find((c) => c.destination === recipient);
  const send = claimants.find((c) => c.destination === sender);
  if (!recip || !send) return false;
  const and = recip.predicate?.and;
  if (!Array.isArray(and) || and.length !== 2) return false;
  const notBeforeUnlock = and.find((p) => p.not);
  const beforeReclaim = and.find((p) => !p.not);
  if (predicateEpoch(notBeforeUnlock?.not) !== unlockAt) return false;
  if (predicateEpoch(beforeReclaim) !== reclaimAt) return false;
  if (predicateEpoch(send.predicate?.not) !== reclaimAt) return false;
  return true;
}
