import {
  Asset,
  BASE_FEE,
  Horizon,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { createHash } from "node:crypto";
import {
  amountToStroops,
  lockedContributionClaimants,
  matchesLockedContribution,
} from "./predicates.js";

export const HORIZON_URL =
  process.env.STELLAR_HORIZON_URL ?? "https://horizon-testnet.stellar.org";
export const NETWORK_PASSPHRASE = Networks.TESTNET;
export const server = new Horizon.Server(HORIZON_URL);

export const explorerTx = (hash) =>
  `https://stellar.expert/explorer/testnet/tx/${hash}`;
export const explorerAccount = (id) =>
  `https://stellar.expert/explorer/testnet/account/${id}`;

export async function fundWithFriendbot(publicKey) {
  const res = await withRetry(() =>
    fetch(`https://friendbot.stellar.org/?addr=${encodeURIComponent(publicKey)}`),
  );
  if (!res.ok) throw new Error(`Friendbot failed for ${publicKey}: HTTP ${res.status}`);
  return res.json();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Retry transient network failures (Horizon/Friendbot hiccups). */
export async function withRetry(fn, attempts = 5) {
  let lastError;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (e) {
      lastError = e;
      const status = e?.response?.status;
      // Only retry network errors and 5xx; 4xx is a real answer.
      if (status && status < 500) throw e;
      await sleep(1500 * (i + 1));
    }
  }
  throw lastError;
}

export async function loadAccount(publicKey) {
  return withRetry(() => server.loadAccount(publicKey));
}

export async function xlmBalance(publicKey) {
  const account = await loadAccount(publicKey);
  const native = account.balances.find((b) => b.asset_type === "native");
  return native ? Number(native.balance) : 0;
}

async function submit(keypair, operations, memo) {
  const account = await loadAccount(keypair.publicKey());
  const builder = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  });
  for (const op of operations) builder.addOperation(op);
  builder.setTimeout(120);
  if (memo) builder.addMemo(memo);
  const tx = builder.build();
  tx.sign(keypair);
  return server.submitTransaction(tx);
}

/**
 * Record the group configuration on-chain in the organizer's account
 * data entries (each value <= 64 bytes). Anyone can read this back from
 * Horizon and check the rotation order and contribution against the
 * actual contribution transactions — the ledger is the group ledger book.
 */
export async function registerGroup(organizer, { name, members, contribution }) {
  const membersHash = createHash("sha256").update(members.join(",")).digest("hex");
  const ops = [
    Operation.manageData({ name: "gotong:name", value: name.slice(0, 64) }),
    Operation.manageData({
      name: "gotong:members_sha256",
      value: membersHash.slice(0, 64),
    }),
    Operation.manageData({
      name: "gotong:member_count",
      value: String(members.length),
    }),
    Operation.manageData({ name: "gotong:contribution_xlm", value: String(contribution) }),
    // First 3 members fit in 64 bytes as short ids; full list hash above
    // is the commitment. Order = array order, round r pays members[r-1].
    Operation.manageData({
      name: "gotong:order_sha256",
      value: createHash("sha256").update(members.join(">")).digest("hex").slice(0, 64),
    }),
  ];
  const result = await submit(organizer, ops);
  return { hash: result.hash, membersHash };
}

/**
 * One member's contribution for a round: a claimable balance locked
 * until `unlockAt`, claimable only by the round recipient (or back by
 * the sender after `reclaimAt`). Returns tx hash + claimable balance id.
 */
export async function contribute({
  sender,
  recipient,
  amount,
  unlockAt,
  reclaimAt,
  organizer,
}) {
  amountToStroops(amount); // positive, <=7dp; throws otherwise
  const claimants = lockedContributionClaimants({
    recipient,
    sender: sender.publicKey(),
    unlockAt,
    reclaimAt,
    organizer,
  });
  const result = await submit(sender, [
    Operation.createClaimableBalance({
      asset: Asset.native(),
      amount: String(amount),
      claimants,
    }),
  ]);
  // Exact-match lookup: sponsor + native asset + amount in stroops +
  // both claimants with their exact time predicates, searched over the
  // sponsor's 200 most recent balances. Matching only amount+recipient
  // over the last 10 could pick an older identical balance.
  const balances = await withRetry(() =>
    server
      .claimableBalances()
      .sponsor(sender.publicKey())
      .limit(200)
      .order("desc")
      .call(),
  );
  const created = balances.records.find((r) =>
    matchesLockedContribution(r, {
      sender: sender.publicKey(),
      recipient,
      amount,
      unlockAt,
      reclaimAt,
    }),
  );
  if (!created) throw new Error("claimable balance not found after creation");
  return { hash: result.hash, balanceId: created.id };
}

export async function claim({ claimer, balanceId }) {
  const result = await submit(claimer, [
    Operation.claimClaimableBalance({ balanceId }),
  ]);
  return { hash: result.hash };
}

export { Keypair };
