// Recognize both serialized shapes so the cloud projection's own fields never
// end up as opaque extensions when SaveManager normalizes the projection again.
const knownSaveKeys = new Set([
  'saveVersion', 'saveSchemaVersion', 'version', 'timestamp', 'checkpointName', 'zoneId',
  'playerPos', 'stats', 'inventory', 'flags', 'questFlags', 'currentQuestId', 'quests',
  'unlockedLoreIds', 'visitedZones', 'unlockedZones', 'herbPlots', 'dayCount', 'timeOfDay',
  'equippedSlots', 'storageChest', 'storageChestInventory', 'campfireLevel', 'campfireFuel',
  'observedCreatures', 'unlockedBestiary', 'memoryAwakeningStage', 'villageTrustScore',
  'storyFlags', 'activeWeapon', 'legacyExtraData', 'updatedAt', 'player', 'exploredZones',
  'unlockedShortcuts',
]);
const unsafeExtensionKeys = new Set(['__proto__', 'constructor', 'prototype']);

export function isSaveRecord(value: unknown): value is Record<string, any> {
  if (value === null || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isJsonValue(value: unknown, ancestors: Set<object>): boolean {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (!(Array.isArray(value) || isSaveRecord(value)) || ancestors.has(value)) return false;

  ancestors.add(value);
  const values = Array.isArray(value) ? Array.from(value) : Object.values(value);
  const valid = values.every(entry => isJsonValue(entry, ancestors));
  ancestors.delete(value);
  return valid;
}

export function collectLegacyExtraData(
  raw: Record<string, unknown>,
  route: 'sync' | 'async',
): Record<string, unknown> {
  const extras: Record<string, unknown> = {};
  if (isSaveRecord(raw.legacyExtraData)) {
    for (const [key, value] of Object.entries(raw.legacyExtraData)) {
      if (!unsafeExtensionKeys.has(key) && isJsonValue(value, new Set())) extras[key] = value;
    }
  }

  for (const [key, value] of Object.entries(raw)) {
    if (knownSaveKeys.has(key) || unsafeExtensionKeys.has(key)) continue;
    // Keep each route's existing behavior for collisions pending an Owner ruling.
    if (route === 'async' && Object.hasOwn(extras, key)) continue;
    if (isJsonValue(value, new Set())) extras[key] = value;
  }
  return extras;
}
