// Pure arisan (ROSCA) rotation logic — no network, fully unit-tested.

/**
 * A group is an ordered list of member public keys. In round r (1-based)
 * the recipient is members[(r - 1) % members.length]; every other member
 * contributes `contribution` to that recipient. After members.length
 * rounds everyone has received exactly once and paid in every other round.
 */
export function recipientForRound(members, round) {
  assertMembers(members);
  assertRound(round);
  return members[(round - 1) % members.length];
}

export function contributorsForRound(members, round) {
  const recipient = recipientForRound(members, round);
  return members.filter((m) => m !== recipient);
}

/** Total pot a recipient collects in one round, as a decimal string. */
export function potForRound(members, contribution) {
  assertMembers(members);
  const amount = Number(contribution);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error(`contribution must be a positive number, got ${contribution}`);
  }
  return ((members.length - 1) * amount).toFixed(7).replace(/\.?0+$/, "");
}

export function totalRounds(members) {
  assertMembers(members);
  return members.length;
}

function assertMembers(members) {
  if (!Array.isArray(members) || members.length < 2) {
    throw new Error("an arisan group needs at least 2 members");
  }
  if (new Set(members).size !== members.length) {
    throw new Error("members must be unique");
  }
}

function assertRound(round) {
  if (!Number.isInteger(round) || round < 1) {
    throw new Error(`round must be a positive integer, got ${round}`);
  }
}
