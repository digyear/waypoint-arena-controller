const FP = 65536;
const TURN = 4096;
let map, rules, objectives, routes, roles;

function buildRoute(point) {
  const {width, height, terrain} = map;
  const distance = new Int16Array(width * height).fill(-1);
  const queue = new Int32Array(distance.length);
  const x0 = point.x / FP, y0 = point.y / FP;
  let head = 0, tail = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (rules.terrainSpeed[terrain[i]] > 0 && Math.hypot(x + 0.5 - x0, y + 0.5 - y0) < Math.max(0.8, point.radius / FP * 0.62)) {
        distance[i] = 0;
        queue[tail++] = i;
      }
    }
  }
  while (head < tail) {
    const i = queue[head++];
    const x = i % width;
    const y = i / width | 0;
    for (const [a,b] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]) {
      const j = b*width+a;
      if (a < 0 || b < 0 || a >= width || b >= height || distance[j] !== -1 || !(rules.terrainSpeed[terrain[j]] > 0)) continue;
      distance[j] = distance[i]+1;
      queue[tail++] = j;
    }
  }
  return distance;
}

function waypoint(unit, targetIndex) {
  const target = objectives[targetIndex];
  if (unit.kind === 'drone') return target;
  const x = Math.floor(unit.x / FP), y = Math.floor(unit.y / FP);
  const {width, height} = map;
  const route = routes[targetIndex];
  const base = route[y*width+x];
  if (base === 0) return null;
  let best = Infinity, destination = null;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const a = x + dx, b = y + dy;
    if (a < 0 || b < 0 || a >= width || b >= height) continue;
    if (dx && dy && !(rules.terrainSpeed[map.terrain[y*width+a]] > 0 && rules.terrainSpeed[map.terrain[b*width+x]] > 0)) continue;
    const i = b*width+a, value = route[i];
    if (value < 0 || (base >= 0 && value >= base)) continue;
    const score = value + (dx && dy ? 0.2 : 0) - rules.terrainSpeed[map.terrain[i]] / FP * 0.12;
    if (score < best) {
      best = score;
      destination = {x:(a+0.5)*FP,y:(b+0.5)*FP};
    }
  }
  return destination;
}

function ordersFor(unit, targetIndex, observation) {
  const target = objectives[targetIndex];
  const order = {id:unit.id};
  if (target && observation.canMove) {
    const distance = Math.hypot(unit.x-target.x, unit.y-target.y);
    const destination = distance < target.radius * 0.58 ? null : waypoint(unit, targetIndex);
    if (destination) {
      const angle = Math.atan2(destination.y-unit.y, destination.x-unit.x) * TURN / (2*Math.PI);
      const error = ((angle-unit.heading+TURN*2.5)%TURN)-TURN/2;
      order.steer = Math.round(Math.max(-1, Math.min(1, error / rules.units[unit.kind].turnRate))*FP);
      order.throttle = Math.abs(error) < 210 ? FP : (Math.abs(error) < 520 ? FP/3 | 0 : 0);
    }
  }
  const gun = rules.units[unit.kind].gun;
  let candidate = null, rank = Infinity;
  if (gun.mode === 'direct') for (const enemy of observation.contacts) {
    if (!gun.antiAir && rules.units[enemy.kind]?.air) continue;
    if (!enemy.seenBy.includes(unit.id)) continue;
    const distance = Math.hypot(enemy.x - unit.x, enemy.y - unit.y);
    if (distance > gun.maxRange || distance < gun.minRange) continue;
    const priority = distance / FP + enemy.hpFrac / FP * 7 + (enemy.kind === 'drone' ? 3 : 0);
    if (priority < rank) { rank = priority; candidate = enemy; }
  }
  if (candidate) {
    const time = Math.hypot(candidate.x-unit.x, candidate.y-unit.y)/gun.shellSpeed;
    const angle = candidate.heading * (2*Math.PI) / TURN;
    const point = [Math.round(candidate.x+Math.cos(angle)*candidate.speed*time), Math.round(candidate.y+Math.sin(angle)*candidate.speed*time)];
    order.aimAt = point;
    if (unit.reload === 0 && unit.ammo !== 0) order.fire = point;
  }
  return order;
}

globalThis.controller = {
  draft(h) {
    const units = ['apc', 'apc', 'mbt', 'drone'];
    if (units.every(kind => h.draft.roster.includes(kind)) && units.reduce((sum, kind) => sum+h.draft.costs[kind],0) <= h.draft.budget) return units;
    return h.draft.default;
  },
  hello(h) {
    ({map, rules, objectives} = h);
    routes = objectives.map(buildRoute);
    const spawn = h.map.spawns[h.side];
    const sorted = objectives.map((point, i) => ({i, distance: Math.hypot(point.x/FP-spawn[0],point.y/FP-spawn[1]), weight: point.weight})).sort((a,b) => a.distance-b.distance);
    roles = new Map();
    let carriers = 0;
    for (const unit of h.units) {
      let pick = 0;
      if (unit.kind === 'apc') pick = carriers++ ? sorted.length-1 : 0;
      if (unit.kind === 'drone') pick = sorted.length === 3 ? 1 : sorted.length-1;
      if (unit.kind === 'mbt') pick = sorted.length === 3 ? 1 : 0;
      roles.set(unit.id, sorted[pick]?.i);
    }
  },
  tick(o) {
    return {units:o.units.filter(unit=>unit.alive).map(unit=>ordersFor(unit,roles.get(unit.id),o))};
  }
};
