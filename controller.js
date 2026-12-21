(() => {
  const tile = 65536;
  const turn = 4096;
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  let map;
  let rules;
  let fields;
  let assignment = new Map();

  function cell(point) {
    const x = clamp(Math.floor(point.x / tile), 0, map.width - 1);
    const y = clamp(Math.floor(point.y / tile), 0, map.height - 1);
    return y * map.width + x;
  }

  function point(index) {
    return {
      x: Math.floor((index % map.width + 0.5) * tile),
      y: Math.floor((Math.floor(index / map.width) + 0.5) * tile),
    };
  }

  function buildField(objective) {
    const size = map.width * map.height;
    const steps = new Int32Array(size).fill(-1);
    const cost = new Int32Array(size).fill(1e8);
    const queues = Array.from({ length: 64 }, () => []);
    const radius = Math.max(0.55 * tile, objective.radius - 0.7 * tile);
    const center = cell(objective);
    const reach = Math.ceil(objective.radius / tile);
    let pending = 0;
    for (let y = -reach; y <= reach; y++) {
      for (let x = -reach; x <= reach; x++) {
        const nx = center % map.width + x;
        const ny = Math.floor(center / map.width) + y;
        if (nx < 0 || nx >= map.width || ny < 0 || ny >= map.height) continue;
        const index = ny * map.width + nx;
        if (rules.terrainSpeed[map.terrain[index]] <= 0 || distance(objective, point(index)) > radius) continue;
        cost[index] = 0;
        steps[index] = index;
        queues[0].push(index);
        pending++;
      }
    }
    let cursor = 0;
    while (pending > 0) {
      const queue = queues[cursor % queues.length];
      if (!queue.length) {
        cursor++;
        continue;
      }
      const current = queue.pop();
      pending--;
      if (cost[current] !== cursor) continue;
      const x = current % map.width;
      const neighbors = [
        x ? current - 1 : -1,
        x + 1 < map.width ? current + 1 : -1,
        current - map.width,
        current + map.width,
      ];
      const speed = rules.terrainSpeed[map.terrain[current]];
      const edge = clamp(Math.round(10 * tile / speed), 1, 63);
      for (const index of neighbors) {
        if (index < 0 || index >= size || rules.terrainSpeed[map.terrain[index]] <= 0) continue;
        const nextCost = cursor + edge;
        if (nextCost >= cost[index]) continue;
        cost[index] = nextCost;
        steps[index] = current;
        queues[nextCost % queues.length].push(index);
        pending++;
      }
    }
    return { steps, cost };
  }

  function assign(units, objectives, side) {
    const used = objectives.map(() => 0);
    const open = units.slice();
    assignment = new Map();
    while (open.length) {
      let best = null;
      for (let i = 0; i < open.length; i++) {
        const index = cell(open[i]);
        for (let j = 0; j < objectives.length; j++) {
          const range = fields[j].cost[index];
          const weight = objectives[j].weight;
          const held = objectives[j].owner === side;
          const score = (32 + range) * (1 + used[j] * 2) / (weight ** 0.65) + (held && used[j] ? 60 : 0);
          if (best === null || score < best.score) best = { i, j, score };
        }
      }
      if (best === null) return;
      used[best.j]++;
      assignment.set(open[best.i].id, best.j);
      open.splice(best.i, 1);
    }
  }

  function angleDelta(a, b) {
    return ((a - b + turn * 1.5) % turn) - turn / 2;
  }

  function move(unit, target) {
    const theta = Math.atan2(target.y - unit.y, target.x - unit.x) * turn / (2 * Math.PI);
    const delta = angleDelta(theta, unit.heading);
    const wheel = Math.max(1, rules.units[unit.kind].turnRate);
    return {
      steer: Math.round(clamp(delta / wheel, -1, 1) * tile),
      throttle: Math.round(clamp(1 - Math.abs(delta) / 800, 0, 1) * tile),
    };
  }

  globalThis.controller = {
    draft() {
      return ["apc", "apc", "apc", "apc"];
    },
    hello(hello) {
      map = hello.map;
      rules = hello.rules;
      fields = hello.objectives.map(buildField);
      assign(hello.units, hello.objectives, hello.side);
    },
    tick(observation) {
      const units = observation.units.filter(unit => unit.alive);
      if (observation.tick % 220 === 0 || units.length < assignment.size) {
        assign(units, observation.objectives, observation.side);
      }
      return {
        units: units.map(unit => {
          const order = { id: unit.id };
          if (!observation.canMove) return order;
          const goal = assignment.get(unit.id);
          const objective = observation.objectives[goal];
          if (objective && distance(unit, objective) > objective.radius - 0.6 * tile) {
            const index = cell(unit);
            const next = fields[goal].steps[index];
            Object.assign(order, move(unit, next >= 0 && next !== index ? point(next) : objective));
          }
          const gun = rules.units[unit.kind].gun;
          let closest = gun?.maxRange ?? 0;
          for (const contact of observation.contacts) {
            if (!contact.seenBy.includes(unit.id)) continue;
            const range = distance(unit, contact);
            if (range >= closest) continue;
            closest = range;
            order.aimAt = [contact.x, contact.y];
          }
          if (order.aimAt && unit.reload === 0 && unit.ammo !== 0) {
            const [x, y] = order.aimAt;
            const heading = Math.atan2(y - unit.y, x - unit.x) * turn / (2 * Math.PI);
            if (Math.abs(angleDelta(heading, unit.turret)) <= gun.aimTolerance) {
              order.fire = order.aimAt;
            }
          }
          return order;
        }),
      };
    },
  };
})();
