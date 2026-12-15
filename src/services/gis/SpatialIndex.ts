/** Immutable bounding-volume tree. Queries visit overlapping branches only. */
export interface Bounds {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
}
type Entry<T> = Bounds & { value: T };
type Node<T> = Bounds & {
  entries?: Entry<T>[];
  left?: Node<T>;
  right?: Node<T>;
};
export class SpatialIndex<T> {
  private root?: Node<T>;
  lastVisitedEntries = 0;
  constructor(entries: Entry<T>[]) {
    if (entries.length) this.root = this.build(entries);
  }
  private build(entries: Entry<T>[]): Node<T> {
    const bounds = entries.reduce(
      (b, e) => ({
        minLat: Math.min(b.minLat, e.minLat),
        maxLat: Math.max(b.maxLat, e.maxLat),
        minLon: Math.min(b.minLon, e.minLon),
        maxLon: Math.max(b.maxLon, e.maxLon),
      }),
      {
        minLat: Infinity,
        maxLat: -Infinity,
        minLon: Infinity,
        maxLon: -Infinity,
      },
    );
    if (entries.length <= 8) return { ...bounds, entries };
    const lat = bounds.maxLat - bounds.minLat > bounds.maxLon - bounds.minLon;
    const sorted = [...entries].sort((a, b) =>
      lat
        ? a.minLat + a.maxLat - (b.minLat + b.maxLat)
        : a.minLon + a.maxLon - (b.minLon + b.maxLon),
    );
    const mid = Math.floor(sorted.length / 2);
    return {
      ...bounds,
      left: this.build(sorted.slice(0, mid)),
      right: this.build(sorted.slice(mid)),
    };
  }
  query(bounds: Bounds): T[] {
    const result: T[] = [];
    this.lastVisitedEntries = 0;
    const overlaps = (b: Bounds) =>
      b.minLat <= bounds.maxLat &&
      b.maxLat >= bounds.minLat &&
      b.minLon <= bounds.maxLon &&
      b.maxLon >= bounds.minLon;
    const visit = (node?: Node<T>) => {
      if (!node || !overlaps(node)) return;
      if (node.entries)
        for (const e of node.entries) {
          this.lastVisitedEntries++;
          if (overlaps(e)) result.push(e.value);
        }
      else {
        visit(node.left);
        visit(node.right);
      }
    };
    visit(this.root);
    return result;
  }
  near(latitude: number, longitude: number, meters: number): T[] {
    const dy = meters / 110000;
    const dx =
      dy /
      Math.max(0.001, Math.cos(((Math.abs(latitude) + dy) * Math.PI) / 180));
    return this.query({
      minLat: latitude - dy,
      maxLat: latitude + dy,
      minLon: longitude - dx,
      maxLon: longitude + dx,
    });
  }
}
