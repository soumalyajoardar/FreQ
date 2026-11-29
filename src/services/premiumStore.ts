// FreQ Premium entitlement store (offline admin 12-character redemption verification).

const STORAGE_KEY = 'freq_premium_v1';
export const PREMIUM_EVENT = 'freq-premium-change';

// SHA-256 of the admin-issued 12-character alphanumeric redemption code.
const VALID_ADMIN_HASHES = new Set<string>([
  'd8c703e1def5fbb2c824409d7a8efc366da7f21355f5663869080f5d43923ec2',
]);

export interface PremiumState {
  active: boolean;
  activatedAt?: number;
  codeHint?: string;
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }
  throw new Error('WebCrypto unavailable');
}

export function normalizeRedemptionCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function formatRedemptionCode(raw: string): string {
  const clean = normalizeRedemptionCode(raw).slice(0, 12);
  return clean.match(/.{1,4}/g)?.join('-') ?? clean;
}

export function getPremiumState(): PremiumState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { active: false };
    const parsed = JSON.parse(raw);
    if (parsed && parsed.active === true) {
      return {
        active: true,
        activatedAt: typeof parsed.activatedAt === 'number' ? parsed.activatedAt : undefined,
        codeHint: typeof parsed.codeHint === 'string' ? parsed.codeHint : undefined,
      };
    }
  } catch {}
  return { active: false };
}

export function isPremiumActive(): boolean {
  return getPremiumState().active;
}

function savePremiumState(state: PremiumState): void {
  try {
    if (state.active) localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {}
  window.dispatchEvent(new CustomEvent(PREMIUM_EVENT, { detail: state }));
}

export async function redeemAdminCode(
  rawInput: string
): Promise<{ ok: true; state: PremiumState } | { ok: false; error: string }> {
  const normalized = normalizeRedemptionCode(rawInput);
  if (normalized.length !== 12) {
    return { ok: false, error: 'Code must be exactly 12 alphanumeric characters.' };
  }
  try {
    const hash = await sha256Hex(normalized);
    if (!VALID_ADMIN_HASHES.has(hash)) {
      return { ok: false, error: 'Invalid admin redemption code.' };
    }
    const next: PremiumState = {
      active: true,
      activatedAt: Date.now(),
      codeHint: `${normalized.slice(0, 4)}-****-${normalized.slice(8, 12)}`,
    };
    savePremiumState(next);
    return { ok: true, state: next };
  } catch {
    return { ok: false, error: 'Unable to verify redemption code in this runtime.' };
  }
}

export function revokePremium(): void {
  savePremiumState({ active: false });
}
