/// <reference types="vite/client" />

const _metaEnv = (import.meta as { env?: Record<string, unknown> } | undefined)?.env;
export const QA_BUILD = Boolean(_metaEnv?.DEV || _metaEnv?.VITE_HOLLOW_WOODS_QA === '1');
export const QA_SAVE_KEY = 'hollow_woods_qa_v1_savegame';
export const QA_SETTINGS_KEY = 'hollow_woods_qa_settings';
export const PILOT_SAVE_KEY = 'hollow_woods_pilot_preview_savegame';
export const PILOT_SETTINGS_KEY = 'hollow_woods_pilot_preview_settings';

/**
 * M4: Cách ly hoàn toàn chế độ Cinematic Pilot Preview (?pilot=1) khỏi dữ liệu save & settings production.
 */
export function isPilotPreviewSession(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('pilot') === '1';
  } catch {
    return false;
  }
}

export const GRAPHICS_QUALITY_KEY = QA_BUILD
  ? 'hw_qa_graphics_quality'
  : isPilotPreviewSession()
    ? 'hw_pilot_preview_graphics_quality'
    : 'hw_graphics_quality';

/**
 * HW-STAB-34: Kiểm tra cờ QA thuần compile-time (KHÔNG cho phép runtime override trong production bundle)
 */
export function isQABuild(): boolean {
  return QA_BUILD;
}

/**
 * HW-STAB-34: Hàm chọn key cấu hình thuần (pure helper) hỗ trợ kiểm thử không phụ thuộc runtime override
 */
export function resolveSettingsStorageKey(isQa: boolean = QA_BUILD): string {
  if (isQa) return QA_SETTINGS_KEY;
  return isPilotPreviewSession() ? PILOT_SETTINGS_KEY : 'hollow_woods_settings';
}

/**
 * HW-STAB-34: Hàm chọn key lưu game thuần (pure helper)
 */
export function resolveSaveStorageKey(isQa: boolean = QA_BUILD): string {
  if (isQa) return QA_SAVE_KEY;
  return isPilotPreviewSession() ? PILOT_SAVE_KEY : 'hollow_woods_v1_savegame';
}

/**
 * HW-STAB-34: Hàm chọn key chất lượng đồ họa thuần (pure helper)
 */
export function resolveGraphicsQualityKey(isQa: boolean = QA_BUILD): string {
  if (isQa) return 'hw_qa_graphics_quality';
  return isPilotPreviewSession() ? 'hw_pilot_preview_graphics_quality' : 'hw_graphics_quality';
}

let activeDevSession = false;

export function setDevSessionActive(active: boolean): void {
  activeDevSession = active;
}

export function isDevSessionActive(): boolean {
  return activeDevSession;
}

export function canReportGameplayProgress(): boolean {
  return !QA_BUILD && !activeDevSession;
}

if (typeof window !== 'undefined') {
  (window as any).__DEV_SESSION_POLICY__ = {
    isQABuild,
    resolveSettingsStorageKey,
    resolveSaveStorageKey,
    resolveGraphicsQualityKey,
    releaseMode: QA_BUILD ? 'HW_RELEASE_MODE_QA' : 'HW_RELEASE_MODE_PRODUCTION',
    QA_BUILD,
    QA_SAVE_KEY,
    QA_SETTINGS_KEY
  };
}
