import { Claimant } from "@stellar/stellar-sdk";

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
 *
 * Note: balances created before this expiry was added (including the
 * recorded demo runs and the live locked example in the README) carry
 * the old recipient predicate NOT(before unlockAt) with no expiry, so
 * the first-claim-wins race still applies to those specific balances.
 */
export function lockedContributionClaimants({ recipient, sender, unlockAt, reclaimAt }) {
  if (!recipient || !sender) throw new Error("recipient and sender are required");
  if (recipient === sender) throw new Error("recipient and sender must differ");
  if (!Number.isInteger(unlockAt) || !Number.isInteger(reclaimAt)) {
    throw new Error("unlockAt and reclaimAt must be unix seconds (integers)");
  }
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
