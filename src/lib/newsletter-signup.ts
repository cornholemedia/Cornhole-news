import {
  FORM_RATE_LIMIT_ERROR,
  FORM_SAVE_ERROR,
  HONEYPOT_FIELD,
  NEWSLETTER_IP_WINDOW_MS,
  NEWSLETTER_OPENED_FIELD,
  NEWSLETTER_SIGNUPS_PER_IP_PER_DAY,
  fieldValue,
  isHoneypotTripped,
  newsletterSubmitTooFast,
  parseNewsletterFields,
  type FormStatus,
} from "@/lib/form-fields";

export const NEWSLETTER_SUCCESS =
  "Thanks. You're subscribed. We'll send Midwest news to that inbox.";
export const NEWSLETTER_DUPLICATE =
  "You're already subscribed. We'll keep sending Midwest news to that inbox.";

const SUCCESS: FormStatus = { ok: true, message: NEWSLETTER_SUCCESS };

export type NewsletterWrite = {
  countRecent: (
    ipHash: string,
    sinceIso: string
  ) => Promise<{ ok: true; count: number } | { ok: false; message: string }>;
  insert: (row: {
    email: string;
    source: string;
    ip_hash: string | null;
  }) => Promise<{ ok: true } | { ok: false; duplicate: boolean; message: string }>;
};

export type NewsletterSignupDeps = {
  now: number;
  verifyHuman: (formData: FormData) => Promise<FormStatus | null>;
  ipHash: () => Promise<string | null>;
  database: () => Promise<NewsletterWrite | null>;
  recordAttempt: (
    ipHash: string | null
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  notify: (email: string, source: string) => Promise<void>;
};

function skip(reason: "honeypot" | "too-fast" | "rate-limit"): FormStatus {
  console.info(`Newsletter signup skipped (${reason}).`);
  return SUCCESS;
}

/**
 * Saves a footer signup after the checks that do not need a captcha key.
 * A honeypot, a too-fast submit, or too many saved signups from one IP
 * answers with the normal success message and writes nothing.
 * Turnstile, when both keys are set, still returns a visible error so a
 * person can try the check again.
 */
export async function submitNewsletterSignup(
  formData: FormData,
  deps: NewsletterSignupDeps
): Promise<FormStatus> {
  const parsed = parseNewsletterFields({
    email: fieldValue(formData.get("email")),
    source: fieldValue(formData.get("source")),
  });
  if (!parsed.ok) return parsed;

  if (isHoneypotTripped(formData.get(HONEYPOT_FIELD))) {
    return skip("honeypot");
  }

  const human = await deps.verifyHuman(formData);
  if (human) return human;

  if (newsletterSubmitTooFast(fieldValue(formData.get(NEWSLETTER_OPENED_FIELD)), deps.now)) {
    return skip("too-fast");
  }

  const db = await deps.database();
  if (!db) return { ok: false, error: FORM_SAVE_ERROR };

  const ipHash = await deps.ipHash();
  if (ipHash) {
    const since = new Date(deps.now - NEWSLETTER_IP_WINDOW_MS).toISOString();
    const recent = await db.countRecent(ipHash, since);
    if (!recent.ok) {
      console.error("Could not check newsletter signup rate:", recent.message);
      return { ok: false, error: FORM_SAVE_ERROR };
    }
    if (recent.count >= NEWSLETTER_SIGNUPS_PER_IP_PER_DAY) {
      return skip("rate-limit");
    }
  }

  const allowed = await deps.recordAttempt(ipHash);
  if (!allowed.ok) {
    if (allowed.error === FORM_RATE_LIMIT_ERROR) return skip("rate-limit");
    return allowed;
  }

  const { value } = parsed;
  const saved = await db.insert({
    email: value.email,
    source: value.source,
    ip_hash: ipHash,
  });

  if (!saved.ok) {
    if (saved.duplicate) return { ok: true, message: NEWSLETTER_DUPLICATE };
    console.error("Could not save newsletter signup:", saved.message);
    return { ok: false, error: FORM_SAVE_ERROR };
  }

  try {
    await deps.notify(value.email, value.source);
  } catch (error) {
    console.warn(
      "Newsletter signup was saved, but the email failed:",
      error instanceof Error ? error.message : "unknown error"
    );
  }

  return SUCCESS;
}
