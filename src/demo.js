/**
 * Gotong end-to-end demo on Stellar testnet (free, no real money).
 *
 *   npm run demo
 *
 * What it proves, with real testnet transactions:
 *   1. A 3-member arisan group is registered on-chain (manageData).
 *   2. Round 1: the two non-recipient members lock their contributions
 *      as claimable balances payable only to the round-1 recipient,
 *      and only after the unlock time. The organizer holds nothing.
 *   3. An early claim attempt is rejected by the network.
 *   4. After the unlock time the recipient claims both contributions
 *      and their balance increases by the pot (minus tiny tx fees).
 *
 * If GOTONG_ORGANIZER_SECRET is set it is used as the organizer account
 * (testnet only); otherwise an ephemeral organizer is generated.
 * Member accounts are always ephemeral testnet accounts funded by
 * Friendbot. Results are written to demo-state.json (public keys and
 * tx hashes only — never secrets).
 */
import { writeFileSync } from "node:fs";
import { Keypair } from "@stellar/stellar-sdk";
import {
  claim,
  contribute,
  explorerAccount,
  explorerTx,
  fundWithFriendbot,
  registerGroup,
  xlmBalance,
} from "./stellar.js";
import { contributorsForRound, potForRound, recipientForRound } from "./rotation.js";

const CONTRIBUTION = process.env.GOTONG_CONTRIBUTION_XLM ?? "5";
const UNLOCK_SECONDS = Number(process.env.GOTONG_UNLOCK_SECONDS ?? 75);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const organizer = process.env.GOTONG_ORGANIZER_SECRET
    ? Keypair.fromSecret(process.env.GOTONG_ORGANIZER_SECRET)
    : Keypair.random();
  const members = [Keypair.random(), Keypair.random(), Keypair.random()];
  const memberIds = members.map((m) => m.publicKey());
  const round = 1;
  const recipientId = recipientForRound(memberIds, round);
  const recipient = members.find((m) => m.publicKey() === recipientId);
  const contributors = contributorsForRound(memberIds, round).map((id) =>
    members.find((m) => m.publicKey() === id),
  );

  console.log("Gotong — arisan tanpa bendahara (Stellar testnet)\n");
  console.log(`Organizer : ${organizer.publicKey()}`);
  memberIds.forEach((id, i) =>
    console.log(`Member ${i + 1}  : ${id}${id === recipientId ? "  <- round 1 recipient" : ""}`),
  );
  console.log(
    `\nContribution ${CONTRIBUTION} XLM x ${contributors.length} = pot ${potForRound(memberIds, CONTRIBUTION)} XLM\n`,
  );

  console.log("Funding accounts via Friendbot...");
  for (const kp of [organizer, ...members]) {
    try {
      await fundWithFriendbot(kp.publicKey());
    } catch (e) {
      // Organizer may already be funded from a previous run.
      if (!String(e.message).includes("400")) throw e;
      console.log(`  (already funded: ${kp.publicKey().slice(0, 8)}...)`);
    }
  }

  console.log("Registering group on-chain (manageData)...");
  const group = await registerGroup(organizer, {
    name: "Arisan Gotong Demo",
    members: memberIds,
    contribution: CONTRIBUTION,
  });
  console.log(`  tx ${group.hash}\n  ${explorerTx(group.hash)}`);

  const now = Math.floor(Date.now() / 1000);
  const unlockAt = now + UNLOCK_SECONDS;
  const reclaimAt = unlockAt + 7 * 24 * 3600;
  const contributions = [];
  for (const sender of contributors) {
    console.log(`Locking contribution from ${sender.publicKey().slice(0, 8)}...`);
    const c = await contribute({
      sender,
      recipient: recipientId,
      amount: CONTRIBUTION,
      unlockAt,
      reclaimAt,
      organizer: organizer.publicKey(),
    });
    contributions.push({ from: sender.publicKey(), ...c });
    console.log(`  tx ${c.hash}\n  claimable balance ${c.balanceId}`);
  }

  const before = await xlmBalance(recipientId);
  console.log(`\nRecipient balance before claim: ${before} XLM`);

  console.log("Trying an early claim (must be rejected by the network)...");
  let earlyClaimRejected = false;
  try {
    await claim({ claimer: recipient, balanceId: contributions[0].balanceId });
    console.log("  UNEXPECTED: early claim succeeded");
  } catch (e) {
    earlyClaimRejected = true;
    const codes =
      e?.response?.data?.extras?.result_codes?.operations?.join(",") ?? e.message;
    console.log(`  rejected as expected (${codes})`);
  }

  const waitMs = Math.max(0, unlockAt * 1000 - Date.now()) + 6000;
  console.log(`Waiting ${Math.ceil(waitMs / 1000)}s for unlock time...`);
  await sleep(waitMs);

  const claims = [];
  for (const c of contributions) {
    console.log(`Recipient claiming balance ${String(c.balanceId).slice(0, 16)}...`);
    const r = await claim({ claimer: recipient, balanceId: c.balanceId });
    claims.push(r);
    console.log(`  tx ${r.hash}\n  ${explorerTx(r.hash)}`);
  }

  const after = await xlmBalance(recipientId);
  console.log(`\nRecipient balance after claim : ${after} XLM`);
  console.log(`Increase: ${(after - before).toFixed(7)} XLM (pot minus claim fees)`);

  const state = {
    network: "stellar-testnet",
    generatedAt: new Date().toISOString(),
    group: {
      name: "Arisan Gotong Demo",
      organizer: organizer.publicKey(),
      members: memberIds,
      contributionXlm: CONTRIBUTION,
      registerTx: group.hash,
      membersSha256: group.membersHash,
    },
    round: {
      number: round,
      recipient: recipientId,
      unlockAt,
      reclaimAt,
      contributions,
      earlyClaimRejected,
      claims,
      recipientBalanceBefore: before,
      recipientBalanceAfter: after,
    },
    explorer: {
      organizer: explorerAccount(organizer.publicKey()),
      registerTx: explorerTx(group.hash),
    },
  };
  writeFileSync("demo-state.json", JSON.stringify(state, null, 2) + "\n");
  console.log("\nWrote demo-state.json (public keys + tx hashes only).");
  if (!earlyClaimRejected) process.exitCode = 1;
}

main().catch((e) => {
  console.error("Demo failed:", e?.response?.data ?? e);
  process.exit(1);
});
