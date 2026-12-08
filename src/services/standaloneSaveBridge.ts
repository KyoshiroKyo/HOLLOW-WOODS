import { isPilotPreviewSession, PILOT_SAVE_KEY, QA_BUILD } from '../debug/DevSessionPolicy';

const PROD_SAVE_KEY = 'hollow_woods_v1_savegame';
const BACKUP_SLOT_KEY = 'hollow_woods_backup_slot_1';

let bridgeDetectPromise: Promise<boolean> | null = null;

function isStandaloneCandidate(): boolean {
  if (typeof window === 'undefined' || QA_BUILD) return false;
  const host = window.location.hostname;
  const port = window.location.port;
  return (host === '127.0.0.1' || host === 'localhost') && (port === '43127' || port === '43128' || port === '43129');
}

export async function detectStandaloneSaveBridge(): Promise<boolean> {
  if (!isStandaloneCandidate()) return false;
  if (!bridgeDetectPromise) {
    bridgeDetectPromise = fetch('/p2game.json', { method: 'HEAD', cache: 'no-store' })
      .then((res) => res.ok && res.headers.get('X-HW-Save-Bridge') === '1')
      .catch(() => false);
  }
  return bridgeDetectPromise;
}

export function resetStandaloneBridgeCacheForTest(): void {
  bridgeDetectPromise = null;
}

export async function pushStandaloneSave(rawJson: string | null): Promise<void> {
  if (!(await detectStandaloneSaveBridge())) return;
  const isPilot = isPilotPreviewSession();
  const slot = isPilot ? 'pilot' : 'prod';
  try {
    if (rawJson === null) {
      await fetch(`/__hw_local_save?slot=${slot}`, { method: 'DELETE', keepalive: true });
    } else {
      await fetch(`/__hw_local_save?slot=${slot}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: rawJson,
        keepalive: true,
      });
    }
  } catch {
    // Non-blocking best-effort mirror across deterministic localhost ports
  }
}

export async function hydrateStandaloneSaveToLocalStorage(
  validateFn: (rawObj: any) => any | null
): Promise<boolean> {
  if (!(await detectStandaloneSaveBridge())) return false;
  if (typeof localStorage === 'undefined') return false;

  const isPilot = isPilotPreviewSession();
  const slot = isPilot ? 'pilot' : 'prod';

  try {
    const res = await fetch(`/__hw_local_save?slot=${slot}`, { cache: 'no-store' });
    if (res.status === 204 || !res.ok) return false;

    const bridgeRaw = await res.text();
    if (!bridgeRaw || !bridgeRaw.trim()) return false;

    const parsedBridge = JSON.parse(bridgeRaw);
    const validatedBridge = validateFn(parsedBridge);
    if (!validatedBridge) return false;

    const primaryKey = isPilot ? PILOT_SAVE_KEY : PROD_SAVE_KEY;
    const localRaw = isPilot
      ? localStorage.getItem(PILOT_SAVE_KEY)
      : (localStorage.getItem(BACKUP_SLOT_KEY) || localStorage.getItem(PROD_SAVE_KEY));

    if (localRaw) {
      try {
        const parsedLocal = JSON.parse(localRaw);
        const localTs = typeof parsedLocal?.updatedAt === 'number'
          ? parsedLocal.updatedAt
          : (typeof parsedLocal?.timestamp === 'number' ? parsedLocal.timestamp : 0);
        const bridgeTs = typeof validatedBridge.updatedAt === 'number'
          ? validatedBridge.updatedAt
          : (typeof validatedBridge.timestamp === 'number' ? validatedBridge.timestamp : 0);
        if (localTs >= bridgeTs) {
          return false;
        }
      } catch {
        // Local copy corrupt; replace with valid bridge copy
      }
    }

    const serialized = JSON.stringify(validatedBridge);
    localStorage.setItem(primaryKey, serialized);
    if (!isPilot) {
      localStorage.setItem(BACKUP_SLOT_KEY, serialized);
    }
    return true;
  } catch {
    return false;
  }
}
