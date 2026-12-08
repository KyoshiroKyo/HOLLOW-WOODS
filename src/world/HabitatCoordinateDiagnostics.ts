type Point = { x: number; y: number };
type Rect = Point & { width: number; height: number };
type Zone = { id: string; bounds: Rect; pending: boolean };

export function containsWorldPoint(b: Rect, p: Point): boolean {
  return p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height;
}

type HabitatObservation = {
  declaredZone: string;
  authored: Point;
  authoredSpace?: 'world' | 'zone_local';
  actual: Point;
  declared?: Zone;
  detected?: Zone;
  footprint?: Rect;
  worldBounds?: Rect;
  loadedSolidColliders?: readonly Rect[];
};

/** QA evidence only. A diagnostic projection is not a spawn position. */
export function inspectHabitatCoordinates(input: HabitatObservation) {
  const { declared, detected, actual, authored, authoredSpace, footprint, worldBounds, loadedSolidColliders } = input;
  const origin = declared ? { x: declared.bounds.x, y: declared.bounds.y } : null;
  const expectedWorld = authoredSpace === 'world' ? authored :
    authoredSpace === 'zone_local' && origin ? { x: authored.x + origin.x, y: authored.y + origin.y } : null;
  // WorldBuilder can return an active-zone fallback. Only report a geometric match.
  const detectedZone = detected && containsWorldPoint(detected.bounds, actual) ? detected : undefined;
  const insideDeclared = declared ? containsWorldPoint(declared.bounds, actual) : null;
  const intersectsCollider = footprint && loadedSolidColliders ? loadedSolidColliders.some(b =>
    footprint.x < b.x + b.width && footprint.x + footprint.width > b.x &&
    footprint.y < b.y + b.height && footprint.y + footprint.height > b.y
  ) : null;
  const footprintInsideWorld = footprint && worldBounds ?
    footprint.x >= worldBounds.x && footprint.y >= worldBounds.y &&
    footprint.x + footprint.width <= worldBounds.x + worldBounds.width &&
    footprint.y + footprint.height <= worldBounds.y + worldBounds.height : null;
  const issues: string[] = [];
  if (!Number.isFinite(actual.x) || !Number.isFinite(actual.y)) issues.push('invalid_actual_coordinate');
  if (!Number.isFinite(authored.x) || !Number.isFinite(authored.y)) issues.push('invalid_authored_coordinate');
  if (!declared || declared.id !== input.declaredZone) issues.push('unknown_or_inconsistent_declared_zone');
  if (!authoredSpace) issues.push('authored_coordinate_space_unknown');
  if (expectedWorld && (expectedWorld.x !== actual.x || expectedWorld.y !== actual.y)) issues.push('coordinate_space_mismatch');
  if (insideDeclared === false) issues.push('outside_declared_zone');
  if (!detectedZone) issues.push('no_containing_zone');
  else if (detectedZone.id !== input.declaredZone) issues.push('declared_detected_zone_mismatch');
  if (declared?.pending || detectedZone?.pending) issues.push('pending_zone');
  if (intersectsCollider) issues.push('solid_collider_intersection');
  if (footprintInsideWorld === false) issues.push('footprint_outside_world');
  return {
    declaredZone: input.declaredZone, authored, authoredSpace: authoredSpace ?? 'UNKNOWN', origin, expectedWorld,
    actual, detectedZone: detectedZone?.id ?? null, insideDeclared, intersectsCollider, footprintInsideWorld,
    declaredPending: declared?.pending ?? null, detectedPending: detectedZone?.pending ?? null, issues,
  };
}
