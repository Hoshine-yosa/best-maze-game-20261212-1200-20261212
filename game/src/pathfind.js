// Breadth-first search over the cell graph. The maze decides which edges
// are open (walls, the locked gate, one-way doors); this file only walks
// the graph it is handed, so the same code serves generation, the warden's
// hunting, click-to-walk and the compass.

/** Distances from `start` to every reachable cell; -1 where unreachable. */
export function bfsDistances(cellCount, neighborsOf, start) {
  const dist = new Int32Array(cellCount).fill(-1);
  const queue = [start];
  dist[start] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    for (const next of neighborsOf(cell)) {
      if (dist[next] === -1) {
        dist[next] = dist[cell] + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

/** Shortest cell path from `start` to `goal` inclusive, or null. */
export function findPath(cellCount, neighborsOf, start, goal) {
  if (start === goal) return [start];
  const cameFrom = new Int32Array(cellCount).fill(-2);
  cameFrom[start] = -1;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    for (const next of neighborsOf(cell)) {
      if (cameFrom[next] !== -2) continue;
      cameFrom[next] = cell;
      if (next === goal) {
        const path = [goal];
        let at = goal;
        while (cameFrom[at] !== -1) {
          at = cameFrom[at];
          path.push(at);
        }
        return path.reverse();
      }
      queue.push(next);
    }
  }
  return null;
}

/** The reachable cell with the greatest distance (ties keep the first). */
export function farthestCell(distances) {
  let best = 0;
  for (let i = 1; i < distances.length; i++) {
    if (distances[i] > distances[best]) best = i;
  }
  return best;
}
