import "server-only";
import { z } from "zod";

/** Unset and empty both mean "not configured". */
const optional = (s: z.ZodString) => s.optional().or(z.literal("").transform(() => undefined));

const schema = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  /** Signs session cookies and keys the IP hash. 32+ random characters. */
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
  /** Optional: if set, read-only viewers need ?k=<VIEW_KEY> once. */
  VIEW_KEY: z.string().min(8).optional().or(z.literal("").transform(() => undefined)),
  /** Optional, all three or none: phone/desktop alerts (web push). See README, "Notifications". */
  VAPID_PUBLIC_KEY: optional(z.string().regex(/^[A-Za-z0-9_-]{80,100}$/, "VAPID_PUBLIC_KEY must be a URL-safe base64 key")),
  VAPID_PRIVATE_KEY: optional(z.string().regex(/^[A-Za-z0-9_-]{40,50}$/, "VAPID_PRIVATE_KEY must be a URL-safe base64 key")),
  /** Who push services contact about problems: mailto: or https: URL. */
  VAPID_SUBJECT: optional(z.string().regex(/^(mailto:|https:\/\/)/, "VAPID_SUBJECT must start with mailto: or https://")),
}).refine((e) => [e.VAPID_PUBLIC_KEY, e.VAPID_PRIVATE_KEY, e.VAPID_SUBJECT].every((v) => v === undefined) || [e.VAPID_PUBLIC_KEY, e.VAPID_PRIVATE_KEY, e.VAPID_SUBJECT].every((v) => v !== undefined), {
  message: "Set all three of VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT, or none",
  path: ["VAPID_PUBLIC_KEY"],
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

/** Validated server environment. Throws with a readable message if misconfigured. */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid server environment: ${issues}`);
  }
  cached = parsed.data;
  return cached;
}

export type PushKeys = { publicKey: string; privateKey: string; subject: string };

/** The web push keys, or null when alerts aren't set up (the app then offers none). */
export function pushKeys(): PushKeys | null {
  const e = env();
  return e.VAPID_PUBLIC_KEY && e.VAPID_PRIVATE_KEY && e.VAPID_SUBJECT
    ? { publicKey: e.VAPID_PUBLIC_KEY, privateKey: e.VAPID_PRIVATE_KEY, subject: e.VAPID_SUBJECT }
    : null;
}
