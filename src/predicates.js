import { Claimant } from "@stellar/stellar-sdk";

/**
 * Claimants for one locked contribution.
 *
 * The recipient may claim only at/after `unlockAt` (unix seconds):
 *   NOT (before unlockAt)
 * The sender may reclaim only at/after `reclaimAt` if the recipient
 * never claimed:
 *   NOT (before reclaimAt)
 *
 * Nobody else — in particular not the group organizer — is a claimant,
 * so the organizer cryptographically cannot touch the money. That is
 * the whole point of Gotong: arisan without a treasurer holding funds.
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
      Claimant.predicateNot(Claimant.predicateBeforeAbsoluteTime(String(unlockAt))),
    ),
    new Claimant(
      sender,
      Claimant.predicateNot(Claimant.predicateBeforeAbsoluteTime(String(reclaimAt))),
    ),
  ];
}
