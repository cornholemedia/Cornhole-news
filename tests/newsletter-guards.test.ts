import assert from "node:assert/strict";
import test from "node:test";
import {
  FORM_RATE_LIMIT_ERROR,
  FORM_SAVE_ERROR,
  HONEYPOT_FIELD,
  NEWSLETTER_IP_WINDOW_MS,
  NEWSLETTER_MIN_SUBMIT_MS,
  NEWSLETTER_OPENED_FIELD,
  NEWSLETTER_SIGNUPS_PER_IP_PER_DAY,
  newsletterSubmitTooFast,
} from "../src/lib/form-fields";
import {
  NEWSLETTER_DUPLICATE,
  NEWSLETTER_SUCCESS,
  submitNewsletterSignup,
  type NewsletterSignupDeps,
  type NewsletterWrite,
} from "../src/lib/newsletter-signup";

const NOW = 1_800_000_000_000;
const IP = "a".repeat(64);

type InsertRow = { email: string; source: string; ip_hash: string | null };

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

function harness(options?: {
  recent?: number;
  countError?: string;
  database?: NewsletterWrite | null;
  human?: { ok: false; error: string } | null;
  attempt?: { ok: true } | { ok: false; error: string };
  insertResult?: { ok: true } | { ok: false; duplicate: boolean; message: string };
  notifyError?: Error;
  ipHash?: string | null;
}) {
  const inserts: InsertRow[] = [];
  const notified: Array<{ email: string; source: string }> = [];
  const counts: Array<{ ipHash: string; sinceIso: string }> = [];
  let attempts = 0;
  const database =
    options && "database" in options
      ? options.database ?? null
      : {
          async countRecent(ipHash: string, sinceIso: string) {
            counts.push({ ipHash, sinceIso });
            if (options?.countError) return { ok: false as const, message: options.countError };
            return { ok: true as const, count: options?.recent ?? 0 };
          },
          async insert(row: InsertRow) {
            inserts.push(row);
            return options?.insertResult ?? { ok: true as const };
          },
        };

  const deps: NewsletterSignupDeps = {
    now: NOW,
    verifyHuman: async () => options?.human ?? null,
    ipHash: async () => (options && "ipHash" in options ? options.ipHash ?? null : IP),
    database: async () => database,
    recordAttempt: async () => {
      attempts += 1;
      return options?.attempt ?? { ok: true as const };
    },
    notify: async (email, source) => {
      if (options?.notifyError) throw options.notifyError;
      notified.push({ email, source });
    },
  };

  return { deps, inserts, notified, counts, attempts: () => attempts };
}

function readyForm(extra?: Record<string, string>): FormData {
  return form({
    email: "Reader@Example.com",
    source: "/",
    [NEWSLETTER_OPENED_FIELD]: String(NOW - NEWSLETTER_MIN_SUBMIT_MS),
    ...extra,
  });
}

test("a normal signup is saved once and the confirmation hook runs", async () => {
  const { deps, inserts, notified, counts, attempts } = harness();
  const result = await submitNewsletterSignup(readyForm(), deps);

  assert.deepEqual(result, { ok: true, message: NEWSLETTER_SUCCESS });
  assert.deepEqual(inserts, [
    { email: "reader@example.com", source: "/", ip_hash: IP },
  ]);
  assert.deepEqual(notified, [{ email: "reader@example.com", source: "/" }]);
  assert.equal(attempts(), 1);
  assert.equal(counts.length, 1);
  assert.equal(counts[0]?.ipHash, IP);
  assert.equal(Date.parse(counts[0]!.sinceIso), NOW - NEWSLETTER_IP_WINDOW_MS);
});

test("one prior signup from the same IP is still allowed", async () => {
  const { deps, inserts } = harness({ recent: NEWSLETTER_SIGNUPS_PER_IP_PER_DAY - 1 });
  const result = await submitNewsletterSignup(readyForm({ email: "second@example.com" }), deps);
  assert.equal(result.ok, true);
  assert.equal(result.message, NEWSLETTER_SUCCESS);
  assert.equal(inserts.length, 1);
});

test("a filled honeypot shows success and writes nothing", async () => {
  const { deps, inserts, notified, attempts } = harness();
  let humanChecks = 0;
  deps.verifyHuman = async () => {
    humanChecks += 1;
    return null;
  };
  const result = await submitNewsletterSignup(
    readyForm({ [HONEYPOT_FIELD]: "https://spam.example" }),
    deps
  );

  assert.deepEqual(result, { ok: true, message: NEWSLETTER_SUCCESS });
  assert.equal(inserts.length, 0);
  assert.equal(notified.length, 0);
  assert.equal(attempts(), 0);
  assert.equal(humanChecks, 0);
});

test("a submit sooner than 3 seconds shows success and writes nothing", async () => {
  const { deps, inserts, notified, attempts } = harness();
  const result = await submitNewsletterSignup(
    readyForm({ [NEWSLETTER_OPENED_FIELD]: String(NOW - (NEWSLETTER_MIN_SUBMIT_MS - 1)) }),
    deps
  );

  assert.deepEqual(result, { ok: true, message: NEWSLETTER_SUCCESS });
  assert.equal(inserts.length, 0);
  assert.equal(notified.length, 0);
  assert.equal(attempts(), 0);
});

test("a missing opened-at value is treated as too fast", async () => {
  const { deps, inserts } = harness();
  const data = readyForm();
  data.delete(NEWSLETTER_OPENED_FIELD);
  const result = await submitNewsletterSignup(data, deps);
  assert.equal(result.message, NEWSLETTER_SUCCESS);
  assert.equal(inserts.length, 0);
});

test("a third signup from the same IP in 24 hours is rejected silently", async () => {
  const { deps, inserts, notified, attempts } = harness({
    recent: NEWSLETTER_SIGNUPS_PER_IP_PER_DAY,
  });
  const result = await submitNewsletterSignup(readyForm({ email: "third@example.com" }), deps);

  assert.deepEqual(result, { ok: true, message: NEWSLETTER_SUCCESS });
  assert.equal(inserts.length, 0);
  assert.equal(notified.length, 0);
  assert.equal(attempts(), 0);
});

test("the hourly limiter also answers with success and does not insert", async () => {
  const { deps, inserts, notified } = harness({
    attempt: { ok: false, error: FORM_RATE_LIMIT_ERROR },
  });
  const result = await submitNewsletterSignup(readyForm(), deps);
  assert.deepEqual(result, { ok: true, message: NEWSLETTER_SUCCESS });
  assert.equal(inserts.length, 0);
  assert.equal(notified.length, 0);
});

test("a failed Turnstile check is a visible error and does not insert", async () => {
  const { deps, inserts, notified } = harness({
    human: { ok: false, error: "Confirm you are a person before continuing." },
  });
  const result = await submitNewsletterSignup(
    readyForm({ [NEWSLETTER_OPENED_FIELD]: String(NOW) }),
    deps
  );
  assert.deepEqual(result, {
    ok: false,
    error: "Confirm you are a person before continuing.",
  });
  assert.equal(inserts.length, 0);
  assert.equal(notified.length, 0);
});

test("an invalid email is still a visible error", async () => {
  const { deps, inserts } = harness();
  const result = await submitNewsletterSignup(readyForm({ email: "not-an-email" }), deps);
  assert.equal(result.ok, false);
  assert.match(result.error ?? "", /valid email/i);
  assert.equal(inserts.length, 0);
});

test("a duplicate address is not emailed again", async () => {
  const { deps, notified } = harness({
    insertResult: { ok: false, duplicate: true, message: "duplicate key" },
  });
  const result = await submitNewsletterSignup(readyForm(), deps);
  assert.deepEqual(result, { ok: true, message: NEWSLETTER_DUPLICATE });
  assert.equal(notified.length, 0);
});

test("a database outage while counting signups does not insert", async () => {
  const { deps, inserts } = harness({ countError: "connection refused" });
  const result = await submitNewsletterSignup(readyForm(), deps);
  assert.deepEqual(result, { ok: false, error: FORM_SAVE_ERROR });
  assert.equal(inserts.length, 0);
});

test("a missing database is a visible save error after the bot checks pass", async () => {
  const { deps, notified } = harness({ database: null });
  const result = await submitNewsletterSignup(readyForm(), deps);
  assert.deepEqual(result, { ok: false, error: FORM_SAVE_ERROR });
  assert.equal(notified.length, 0);
});

test("a saved signup still succeeds when the confirmation email throws", async () => {
  const { deps, inserts } = harness({ notifyError: new Error("resend down") });
  const result = await submitNewsletterSignup(readyForm(), deps);
  assert.equal(result.message, NEWSLETTER_SUCCESS);
  assert.equal(inserts.length, 1);
});

test("opened-at boundaries", () => {
  assert.equal(newsletterSubmitTooFast(String(NOW - NEWSLETTER_MIN_SUBMIT_MS), NOW), false);
  assert.equal(newsletterSubmitTooFast(String(NOW - (NEWSLETTER_MIN_SUBMIT_MS - 1)), NOW), true);
  assert.equal(newsletterSubmitTooFast("", NOW), true);
  assert.equal(newsletterSubmitTooFast("not-a-time", NOW), true);
  assert.equal(newsletterSubmitTooFast(String(NOW + 30_000), NOW), false);
  assert.equal(newsletterSubmitTooFast(String(NOW + 121_000), NOW), true);
});
