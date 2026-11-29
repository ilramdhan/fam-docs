/**
 * In-memory vault session (client only). Keys live in module state as non-extractable CryptoKeys and are never
 * persisted; a full page load, lock() or 10 min without user activity drops them (SPEC §3).
 * Consequence: navigate with the Next router after unlocking — `window.location` reloads and re-locks.
 */
import type { Bytes } from "./codec";

export const IDLE_MS = 10 * 60 * 1000;

type Unlocked = { privateKey: CryptoKey; publicKey: Bytes };
let state: Unlocked | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const ACTIVITY = ["pointerdown", "keydown", "wheel", "touchstart"] as const;

const emit = () => listeners.forEach((l) => l());
const bump = () => { clearTimeout(timer); timer = setTimeout(lock, IDLE_MS); };

export function unlock(keys: Unlocked) {
  state = keys;
  bump();
  if (typeof window !== "undefined") ACTIVITY.forEach((e) => window.addEventListener(e, bump, { passive: true }));
  emit();
}

export function lock() {
  state = null; // CryptoKeys can't be zeroed; dropping the reference is all WebCrypto allows.
  clearTimeout(timer);
  if (typeof window !== "undefined") ACTIVITY.forEach((e) => window.removeEventListener(e, bump));
  emit();
}

export const getVault = () => state;
export const isUnlocked = () => state !== null;
export function subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; }
