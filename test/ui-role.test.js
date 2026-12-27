import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The member UI is a single inline page, so extract the exact windowOf /
// roleOf source from ui/index.html and unit-test that logic (no copy that
// could drift from what the page actually runs).
const html = readFileSync(new URL("../ui/index.html", import.meta.url), "utf8");

function extractFunction(name) {
  const start = html.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `${name} not found in ui/index.html`);
  let depth = 0;
  let inString = null;
  let escaped = false;
  for (let i = html.indexOf("{", start); i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === inString) inString = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") inString = ch;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return html.slice(start, i + 1);
  }
  throw new Error(`unterminated function ${name}`);
}

const { roleOf } = new Function(
  `${extractFunction("windowOf")}\n${extractFunction("roleOf")}\nreturn { roleOf };`,
)();

const RECIPIENT = "GRECIPIENT";
const SENDER = "GSENDER";
const UNLOCK = "1800000000";
const RECLAIM = "1800604800";

const notBefore = (epoch) => ({ not: { abs_before_epoch: epoch } });
const newRecipientPredicate = {
  and: [notBefore(UNLOCK), { abs_before_epoch: RECLAIM }],
};
const legacyRecipientPredicate = notBefore(UNLOCK);
const senderPredicate = notBefore(RECLAIM);

const balance = (recipientPredicate, senderPred = senderPredicate) => ({
  sponsor: SENDER,
  claimants: [
    { destination: RECIPIENT, predicate: recipientPredicate },
    { destination: SENDER, predicate: senderPred },
  ],
});

test("UI roleOf is strict: unknown/foreign predicates never count as recipient pot", () => {
  // Known Gotong shapes still classify correctly.
  const fresh = balance(newRecipientPredicate);
  assert.equal(roleOf(fresh.claimants[0], fresh), "recipient");
  assert.equal(roleOf(fresh.claimants[1], fresh), "sender");
  const legacy = balance(legacyRecipientPredicate);
  assert.equal(roleOf(legacy.claimants[0], legacy), "recipient");
  assert.equal(roleOf(legacy.claimants[1], legacy), "sender");

  // Unknown/foreign recipient-side predicates: 'unknown', never the old
  // fallback 'recipient' that inflated the pot total.
  const foreign = [
    {}, // unconditional
    { abs_before_epoch: RECLAIM }, // expiry only, no unlock bound
    { rel_before_epoch: "60" }, // relative time
    { not: { rel_before_epoch: "60" } },
    { and: [notBefore(UNLOCK), notBefore(RECLAIM)] }, // duplicated bound
    { and: [notBefore(UNLOCK), { abs_before_epoch: RECLAIM }, notBefore(UNLOCK)] },
    { and: [notBefore(RECLAIM), { abs_before_epoch: UNLOCK }] }, // from >= until
    { not: { abs_before_epoch: UNLOCK }, abs_before_epoch: RECLAIM }, // extra key
    null,
    "predicate",
  ];
  for (const predicate of foreign) {
    const b = balance(predicate);
    assert.equal(roleOf(b.claimants[0], b), "unknown", JSON.stringify(predicate));
  }

  // Shape alone is not enough: companion/sponsor must match the lock.
  const loneLegacy = { sponsor: SENDER, claimants: [{ destination: RECIPIENT, predicate: legacyRecipientPredicate }] };
  assert.equal(roleOf(loneLegacy.claimants[0], loneLegacy), "unknown");
  const mismatched = balance(newRecipientPredicate, notBefore("1800700000"));
  assert.equal(roleOf(mismatched.claimants[0], mismatched), "unknown");
  assert.equal(roleOf(mismatched.claimants[1], mismatched), "unknown");
  const extraClaimant = balance(newRecipientPredicate);
  extraClaimant.claimants.push({ destination: "GFOREIGN", predicate: {} });
  assert.equal(roleOf(extraClaimant.claimants[0], extraClaimant), "unknown");
  const sponsorWindow = {
    sponsor: SENDER,
    claimants: [
      { destination: SENDER, predicate: newRecipientPredicate },
      { destination: RECIPIENT, predicate: senderPredicate },
    ],
  };
  assert.equal(roleOf(sponsorWindow.claimants[0], sponsorWindow), "unknown");
  assert.equal(roleOf({ destination: RECIPIENT, predicate: newRecipientPredicate }, fresh), "unknown");

  // The live example is labelled legacy at the button itself.
  assert.match(html, /id="example"[^>]*>[^<]*legacy/i);
});
