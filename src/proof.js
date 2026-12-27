/**
 * Fresh on-chain proof of the expiring recipient window (testnet, free).
 *
 *   npm run proof
 *
 * Sequence, all with ephemeral Friendbot-funded testnet accounts and a
 * pure organizer who is never a claimant:
 *   A) lock -> early claim rejected -> claim inside window succeeds
 *   B) lock -> recipient claim at/after reclaimAt rejected (window
 *      expired) -> sender reclaim succeeds
 * Writes evidence-2026-12-27.json (public keys + tx hashes only).
 */
import { writeFileSync } from "node:fs";
import { Keypair } from "@stellar/stellar-sdk";
import { claim, contribute, explorerTx, fundWithFriendbot } from "./stellar.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowSec = () => Math.floor(Date.now() / 1000);

async function attempt(label, fn) {
  try {
    const r = await fn();
    console.log(`  ${label}: succeeded tx ${r.hash}`);
    return { ok: true, hash: r.hash };
  } catch (e) {
    const codes =
      e?.response?.data?.extras?.result_codes?.operations?.join(",") ?? e.message;
    console.log(`  ${label}: rejected (${codes})`);
    return { ok: false, codes };
  }
}

async function main() {
  const organizer = Keypair.random();
  const sender = Keypair.random();
  const recipient = Keypair.random();
  console.log("Gotong fresh predicate proof — Stellar testnet, no real money\n");
  console.log(`Organizer: ${organizer.publicKey()}`);
  console.log(`Sender   : ${sender.publicKey()}`);
  console.log(`Recipient: ${recipient.publicKey()}`);
  for (const kp of [organizer, sender, recipient]) {
    await fundWithFriendbot(kp.publicKey());
  }
  console.log("Funded via Friendbot.");

  const t0 = nowSec();
  // A: claim inside window. B: window expires, sender reclaims.
  const a = { unlockAt: t0 + 30, reclaimAt: t0 + 600, amount: "2" };
  const b = { unlockAt: t0 + 30, reclaimAt: t0 + 90, amount: "3" };
  const lockA = await contribute({
    sender, recipient: recipient.publicKey(), organizer: organizer.publicKey(), ...a,
  });
  console.log(`A locked ${a.amount} test XLM tx ${lockA.hash}\n  ${explorerTx(lockA.hash)}`);
  const lockB = await contribute({
    sender, recipient: recipient.publicKey(), organizer: organizer.publicKey(), ...b,
  });
  console.log(`B locked ${b.amount} test XLM tx ${lockB.hash}\n  ${explorerTx(lockB.hash)}`);

  const earlyClaim = await attempt("A early claim (before unlockAt)", () =>
    claim({ claimer: recipient, balanceId: lockA.balanceId }),
  );

  const waitUnlock = Math.max(0, a.unlockAt * 1000 - Date.now()) + 6000;
  console.log(`Waiting ${Math.ceil(waitUnlock / 1000)}s for unlock...`);
  await sleep(waitUnlock);
  const claimInWindow = await attempt("A recipient claim inside window", () =>
    claim({ claimer: recipient, balanceId: lockA.balanceId }),
  );

  const waitReclaim = Math.max(0, b.reclaimAt * 1000 - Date.now()) + 6000;
  console.log(`Waiting ${Math.ceil(waitReclaim / 1000)}s for B reclaimAt...`);
  await sleep(waitReclaim);
  const recipientAfterReclaim = await attempt(
    "B recipient claim at/after reclaimAt (window expired)",
    () => claim({ claimer: recipient, balanceId: lockB.balanceId }),
  );
  const senderReclaim = await attempt("B sender reclaim at/after reclaimAt", () =>
    claim({ claimer: sender, balanceId: lockB.balanceId }),
  );

  const evidence = {
    network: "stellar-testnet",
    generatedAt: new Date().toISOString(),
    note: "Fresh proof after expiring-window predicate fix (commit 624550e) and organizer/validation/lookup hardening. Test XLM only, no real money. Ephemeral accounts.",
    organizer: organizer.publicKey(),
    sender: sender.publicKey(),
    recipient: recipient.publicKey(),
    claimInWindow: {
      ...a, lockTx: lockA.hash, balanceId: lockA.balanceId,
      earlyClaimRejected: !earlyClaim.ok, earlyClaimCodes: earlyClaim.codes ?? null,
      claimTx: claimInWindow.hash ?? null,
    },
    expiryAndReclaim: {
      ...b, lockTx: lockB.hash, balanceId: lockB.balanceId,
      recipientClaimAfterReclaimRejected: !recipientAfterReclaim.ok,
      recipientClaimAfterReclaimCodes: recipientAfterReclaim.codes ?? null,
      senderReclaimTx: senderReclaim.hash ?? null,
    },
  };
  writeFileSync("evidence-2026-12-27.json", JSON.stringify(evidence, null, 2) + "\n");
  console.log("\nWrote evidence-2026-12-27.json");
  const pass =
    !earlyClaim.ok && claimInWindow.ok && !recipientAfterReclaim.ok && senderReclaim.ok;
  console.log(pass ? "PROOF PASS" : "PROOF FAIL");
  if (!pass) process.exitCode = 1;
}

main().catch((e) => {
  console.error("Proof failed:", e?.response?.data ?? e);
  process.exit(1);
});
