// Browser side of web push: turning alerts on and off for this device.

/** Where this device stands. "needs-install": an iPhone/iPad in the browser; iOS only alerts apps on the Home Screen. */
export type PushState = "unsupported" | "needs-install" | "blocked" | "off" | "on";

const supported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

const standalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

const save = (sub: PushSubscription) =>
  fetch("/api/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub) });

/** This device's state. When it's on, re-sends the subscription so it belongs to whoever is signed in now. */
export async function pushState(): Promise<PushState> {
  if (!supported()) return isIos() && !standalone() ? "needs-install" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const sub = await currentSubscription();
  if (!sub) return "off";
  void save(sub);
  return "on";
}

/** The VAPID public key as push managers want it. */
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Subscribing talks to the browser's push service; give up rather than spin forever if it can't be reached. */
const SUBSCRIBE_LIMIT_MS = 20_000;

function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("The push service didn’t answer")), ms);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

/** Ask for permission and subscribe. Call from a tap: browsers only ask in response to one. */
export async function turnOnPush(publicKey: string): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "blocked" : "off";
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await within(SUBSCRIBE_LIMIT_MS, reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) })));
  const res = await save(sub);
  if (!res.ok) throw new Error(`Saving the subscription failed (${res.status})`);
  return "on";
}

/** Stop alerts on this device (also on sign-out, so a shared phone stops showing them). Never throws. */
export async function turnOffPush(): Promise<void> {
  if (!supported()) return;
  try {
    const sub = await currentSubscription();
    if (!sub) return;
    await fetch("/api/push", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
    await sub.unsubscribe();
  } catch {
    // Signing out must not fail because of this; an orphaned subscription is removed the first time it bounces.
  }
}
