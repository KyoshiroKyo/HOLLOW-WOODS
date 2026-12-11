
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = filename => JSON.parse(fs.readFileSync(path.join(root, filename), 'utf8'));
const editor = 'reference/tiled/world-reforge';
const inventory = read(editor + '/ZONE_INVENTORY.json');
const project = read(editor + '/HOLLOW_WOODS.world');
const zones = read('src/data/zones.json').zones;
const active = new Map(read('src/data/tiledWorldMaps.json').map(map => [map.id, map]));
const resolve = (filename, relative) => path.resolve(root, path.dirname(filename), relative);

assert.equal(zones.length, 17);
assert.equal(new Set(inventory.map(entry => entry.id)).size, zones.length);
assert.equal(project.maps.length, zones.length);
assert.equal(active.size, 12);

function inside(bounds, point) {
  return point.x >= bounds.x && point.y >= bounds.y &&
    point.x < bounds.x + bounds.width && point.y < bounds.y + bounds.height;
}

let transitions = 0;
let drafts = 0;
const report = [];
for (const zone of zones) {
  const entry = inventory.find(map => map.id === zone.id);
  assert(entry, 'Missing editor map for ' + zone.id);
  const registered = project.maps.find(map => map.fileName === entry.fileName);
  assert(registered, 'Missing Tiled world registration for ' + zone.id);
  const draft = zone.status === 'pending_construction';
  assert.equal(active.has(zone.id), !draft, 'Runtime map status: ' + zone.id);
  assert.equal(entry.status, draft ? 'draft-authored-legacy-runtime' : 'active');
  if (draft) drafts++;
  const filename = path.relative(root, resolve(editor + '/HOLLOW_WOODS.world', entry.fileName));
  const map = read(filename);
  const prop = key => map.properties.find(property => property.name === key)?.value;
  assert.equal(prop('zoneId'), zone.id);
  for (const [key, property] of [['x', 'worldX'], ['y', 'worldY'], ['width', 'renderWidth'], ['height', 'renderHeight']]) {
    assert.equal(prop(property), entry[key]);
    assert.equal(registered[key], entry[key]);
  }
  assert.equal(map.width, Math.ceil(entry.width / map.tilewidth));
  assert.equal(map.height, Math.ceil(entry.height / map.tileheight));
  assert.equal(map.orientation, 'orthogonal');
  assert.equal(map.infinite, false);
  assert(inside(zone.bounds, zone.defaultSpawn), zone.id + ' default spawn is outside bounds');

  const images = new Set();
  const sets = map.tilesets.slice().sort((left, right) => right.firstgid - left.firstgid);
  for (const set of sets) {
    for (const image of [set.image, ...(set.tiles ?? []).map(tile => tile.image)].filter(Boolean)) {
      assert(fs.existsSync(resolve(filename, image)), filename + ' missing ' + image);
      images.add(image);
    }
  }
  if (!draft) {
    assert.deepEqual(new Set(active.get(zone.id).images), images, zone.id + ' runtime image manifest');
  }
  const tileLayers = map.layers.filter(layer => layer.type === 'tilelayer' && layer.visible);
  assert.equal(tileLayers[0].name, 'Ground');
  assert(tileLayers[0].data.every(Boolean), zone.id + ': visible holes in ground');
  for (const layer of tileLayers) {
    assert.equal(layer.data.length, map.width * map.height);
    for (const value of layer.data) {
      const id = value & 0x0fffffff;
      if (id === 0) continue;
      const set = sets.find(candidate => id >= candidate.firstgid);
      assert(set?.image && id < set.firstgid + set.tilecount, zone.id + ' invalid tile ' + id);
    }
  }

  if (draft) {
    assert(tileLayers.length >= 3, zone.id + ' needs separate ground and terrain layers');
    assert(map.layers.find(layer => layer.name === 'Scenery')?.objects.length > 20);
    assert(map.layers.find(layer => layer.name === 'Ground Details')?.objects.length > 20);
    const collision = map.layers.find(layer => layer.name === 'Static Collision');
    const portals = map.layers.find(layer => layer.name === 'Zone Triggers (Reference)');
    const anchors = map.layers.find(layer => layer.name === 'Gameplay Anchors (Reference)');
    assert.deepEqual(collision.objects.map(object => [object.name, object.x, object.y, object.width, object.height]),
      zone.colliders.map(spec => [spec.id, spec.x - entry.x, spec.y - entry.y, spec.width, spec.height]));
    assert.deepEqual(portals.objects.map(object => [object.name, object.x, object.y, object.width, object.height]),
      zone.transitions.map(route => [route.id, route.triggerRect.x - entry.x, route.triggerRect.y - entry.y,
        route.triggerRect.width, route.triggerRect.height]));
    assert(anchors.objects.some(object => object.name === 'Default spawn' &&
      object.x === zone.defaultSpawn.x - entry.x && object.y === zone.defaultSpawn.y - entry.y));
  }

  const issues = [];
  for (const route of zone.transitions) {
    const target = zones.find(dest => dest.id === route.toZone);
    assert(target, zone.id + ' unknown transition destination ' + route.toZone);
    assert(inside(target.bounds, route.targetSpawn), route.id + ' arrival is outside destination bounds');
    if (!inside(zone.bounds, route.returnPoint)) issues.push(route.id + ' returnPoint leaves origin bounds');
    const trigger = route.triggerRect;
    if (trigger.x < zone.bounds.x || trigger.y < zone.bounds.y ||
        trigger.x + trigger.width > zone.bounds.x + zone.bounds.width ||
        trigger.y + trigger.height > zone.bounds.y + zone.bounds.height) {
      issues.push(route.id + ' trigger touches or crosses origin bounds');
    }
    transitions++;
  }
  report.push({zone: zone.id, status: entry.status, transitions: zone.transitions.length, issues});
}
assert.equal(drafts, 5);
console.log(JSON.stringify({zones: zones.length, active: active.size, drafts, transitions, report}, null, 2));

