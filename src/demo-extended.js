/**
 * Gotong extended demo on Stellar testnet (free, no real money).
 *
 *   npm run demo:extended
 *
 * Proves the two money paths the round-1 demo does not:
 *   1. Rotation actually shifts: round 1 pays member 1, round 2 pays
 *      member 2, and the round-1 recipient contributes in round 2.
 *      An early claim in round 2 is rejected by the network; after the
 *      unlock time the round-2 recipient claims the pot.
 *   2. Sender reclaim: a contribution whose recipient never claims can
 *      be reclaimed by the sender after `reclaimAt`. An early reclaim
 *      attempt is rejected; after `reclaimAt` the sender claims it back.
 *
 * Results are merged into demo-state.json under `extendedDemo`
 * (public keys and tx hashes only — never secrets). If
 * GOTONG_ORGANIZER_SECRET is set it is used as the organizer account
 * (testnet only); otherwise an ephemeral organizer is generated.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { Keypair } from "@stellar/stellar-sdk";
import {
  claim,
  contribute,
  explorerTx,
  fundWithFriendbot,
  registerGroup,
  xlmBalance,
} from "./stellar.js";
import { contributorsForRound, recipientForRound } from "./rotation.js";

const CONTRIBUTION = process.env.GOTONG_CONTRIBUTION_XLM ?? "5";
const RECLAIM_AMOUNT = "2";
const UNLOCK_SECONDS = Number(process.env.GOTONG_UNLOCK_SECONDS ?? 35);
const RECLAIM_UNLOCK_SECONDS = Number(process.env.GOTONG_RECLAIM_UNLOCK_SECONDS ?? 20);
const RECLAIM_SECONDS = Number(process.env.GOTONG_RECLAIM_SECONDS ?? 75);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowSec = () => Math.floor(Date.now() / 1000);

async function expectRejected(label, fn) {
  try {
    await fn();
    console.log(`  UNEXPECTED: ${label} succeeded`);
    return false;
  } catch (e) {
    const codes =
      e?.response?.data?.extras?.result_codes?.operations?.join(",") ?? e.message;
    console.log(`  ${label} rejected as expected (${codes})`);
    return true;
  }
}

async function runRound({ members, memberIds, round, organizer }) {
  const recipientId = recipientForRound(memberIds, round);
  const recipient = members.find((m) => m.publicKey() === recipientId);
  const contributors = contributorsForRound(memberIds, round).map((id) =>
    members.find((m) => m.publicKey() === id),
  );
  console.log(`\nRound ${round}: recipient ${recipientId}`);
  const unlockAt = nowSec() + UNLOCK_SECONDS;
  const reclaimAt = unlockAt + 7 * 24 * 3600;
  const contributions = [];
  for (const sender of contributors) {
    const c = await contribute({
      sender,
      recipient: recipientId,
      amount: CONTRIBUTION,
      unlockAt,
      reclaimAt,
      organizer: organizer.publicKey(),
    });
    contributions.push({ from: sender.publicKey(), ...c });
    console.log(`  locked ${CONTRIBUTION} XLM from ${sender.publicKey().slice(0, 8)}... tx ${c.hash}`);
  }
  const before = await xlmBalance(recipientId);
  const earlyClaimRejected = await expectRejected("early claim", () =>
    claim({ claimer: recipient, balanceId: contributions[0].balanceId }),
  );
  const waitMs = Math.max(0, unlockAt * 1000 - Date.now()) + 6000;
  console.log(`  waiting ${Math.ceil(waitMs / 1000)}s for unlock...`);
  await sleep(waitMs);
  const claims = [];
  for (const c of contributions) {
    const r = await claim({ claimer: recipient, balanceId: c.balanceId });
    claims.push(r);
    console.log(`  claimed tx ${r.hash}\n  ${explorerTx(r.hash)}`);
  }
  const after = await xlmBalance(recipientId);
  console.log(`  recipient balance ${before} -> ${after} XLM`);
  return {
    number: round,
    recipient: recipientId,
    unlockAt,
    reclaimAt,
    contributions,
    earlyClaimRejected,
    claims,
    recipientBalanceBefore: before,
    recipientBalanceAfter: after,
  };
}

async function main() {
  const organizer = process.env.GOTONG_ORGANIZER_SECRET
    ? Keypair.fromSecret(process.env.GOTONG_ORGANIZER_SECRET)
    : Keypair.random();
  const members = [Keypair.random(), Keypair.random(), Keypair.random()];
  const memberIds = members.map((m) => m.publicKey());

  console.log("Gotong extended demo — round 2 rotation + sender reclaim (testnet)\n");
  console.log(`Organizer : ${organizer.publicKey()}`);
  memberIds.forEach((id, i) => console.log(`Member ${i + 1}  : ${id}`));

  console.log("\nFunding accounts via Friendbot...");
  for (const kp of [organizer, ...members]) {
    try {
      await fundWithFriendbot(kp.publicKey());
    } catch (e) {
      if (!String(e.message).includes("400")) throw e;
      console.log(`  (already funded: ${kp.publicKey().slice(0, 8)}...)`);
    }
  }

  const group = await registerGroup(organizer, {
    name: "Arisan Gotong Demo",
    members: memberIds,
    contribution: CONTRIBUTION,
  });
  console.log(`Group registered tx ${group.hash}`);

  const round1 = await runRound({ members, memberIds, round: 1, organizer });
  const round2 = await runRound({ members, memberIds, round: 2, organizer });
  if (round1.recipient === round2.recipient) {
    throw new Error("rotation did not shift recipient");
  }

  // Reclaim path: member 1 locks RECLAIM_AMOUNT for member 3, who never
  // claims. Sender may reclaim only at/after reclaimAt.
  const sender = members[0];
  const reclaimRecipient = members[2];
  console.log(`\nReclaim path: ${sender.publicKey()} -> ${reclaimRecipient.publicKey()} (recipient never claims)`);
  const unlockAt = nowSec() + RECLAIM_UNLOCK_SECONDS;
  const reclaimAt = nowSec() + RECLAIM_SECONDS;
  const locked = await contribute({
    sender,
    recipient: reclaimRecipient.publicKey(),
    amount: RECLAIM_AMOUNT,
    unlockAt,
    reclaimAt,
    organizer: organizer.publicKey(),
  });
  console.log(`  locked ${RECLAIM_AMOUNT} XLM tx ${locked.hash}\n  claimable balance ${locked.balanceId}`);
  // Signal for an optional UI screenshot while the balance is still locked.
  writeFileSync(
    "/tmp/gotong-extended-ready.json",
    JSON.stringify({ reclaimRecipient: reclaimRecipient.publicKey(), balanceId: locked.balanceId }) + "\n",
  );
  const senderBefore = await xlmBalance(sender.publicKey());
  const earlyReclaimRejected = await expectRejected("early reclaim", () =>
    claim({ claimer: sender, balanceId: locked.balanceId }),
  );
  const waitMs = Math.max(0, reclaimAt * 1000 - Date.now()) + 6000;
  console.log(`  waiting ${Math.ceil(waitMs / 1000)}s for reclaim time...`);
  await sleep(waitMs);
  const reclaim = await claim({ claimer: sender, balanceId: locked.balanceId });
  const senderAfter = await xlmBalance(sender.publicKey());
  console.log(`  sender reclaimed tx ${reclaim.hash}\n  ${explorerTx(reclaim.hash)}`);
  console.log(`  sender balance ${senderBefore} -> ${senderAfter} XLM`);

  const extendedDemo = {
    generatedAt: new Date().toISOString(),
    group: {
      name: "Arisan Gotong Demo",
      organizer: organizer.publicKey(),
      members: memberIds,
      contributionXlm: CONTRIBUTION,
      registerTx: group.hash,
      membersSha256: group.membersHash,
    },
    round1,
    round2,
    reclaim: {
      sender: sender.publicKey(),
      recipient: reclaimRecipient.publicKey(),
      amountXlm: RECLAIM_AMOUNT,
      unlockAt,
      reclaimAt,
      contribution: { from: sender.publicKey(), ...locked },
      recipientClaimed: false,
      earlyReclaimRejected,
      reclaimTx: reclaim.hash,
      senderBalanceBefore: senderBefore,
      senderBalanceAfter: senderAfter,
    },
  };

  const state = existsSync("demo-state.json")
    ? JSON.parse(readFileSync("demo-state.json", "utf8"))
    : { network: "stellar-testnet" };
  state.extendedDemo = extendedDemo;
  writeFileSync("demo-state.json", JSON.stringify(state, null, 2) + "\n");
  console.log("\nMerged extendedDemo into demo-state.json (public keys + tx hashes only).");
  if (!round2.earlyClaimRejected || !earlyReclaimRejected) process.exitCode = 1;
}

main().catch((e) => {
  console.error("Extended demo failed:", e?.response?.data ?? e);
  process.exit(1);
});
