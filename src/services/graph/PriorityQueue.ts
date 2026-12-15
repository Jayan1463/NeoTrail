/**
 * TRAILGUARD Android: Binary Min-Heap Priority Queue
 *
 * Implements priority queue for A* and Dijkstra graph traversal.
 */

export interface PriorityQueueItem<T> {
  element: T;
  priority: number;
}

export class PriorityQueue<T> {
  private heap: PriorityQueueItem<T>[] = [];
  public operationCount: number = 0;

  public enqueue(element: T, priority: number): void {
    this.operationCount++;
    this.heap.push({ element, priority });
    this.bubbleUp(this.heap.length - 1);
  }

  public dequeue(): T | undefined {
    this.operationCount++;
    if (this.isEmpty()) return undefined;

    const min = this.heap[0].element;
    const end = this.heap.pop()!;

    if (this.heap.length > 0) {
      this.heap[0] = end;
      this.sinkDown(0);
    }

    return min;
  }

  public isEmpty(): boolean {
    return this.heap.length === 0;
  }

  public size(): number {
    return this.heap.length;
  }

  private bubbleUp(index: number): void {
    const item = this.heap[index];
    while (index > 0) {
      const parentIndex = Math.floor((index - 1) / 2);
      const parent = this.heap[parentIndex];
      if (item.priority >= parent.priority) break;
      this.heap[index] = parent;
      this.heap[parentIndex] = item;
      index = parentIndex;
    }
  }

  private sinkDown(index: number): void {
    const length = this.heap.length;
    const item = this.heap[index];

    while (true) {
      const leftChildIdx = 2 * index + 1;
      const rightChildIdx = 2 * index + 2;
      let swapIdx: number | null = null;

      if (leftChildIdx < length) {
        if (this.heap[leftChildIdx].priority < item.priority) {
          swapIdx = leftChildIdx;
        }
      }

      if (rightChildIdx < length) {
        if (
          (swapIdx === null &&
            this.heap[rightChildIdx].priority < item.priority) ||
          (swapIdx !== null &&
            this.heap[rightChildIdx].priority <
              this.heap[leftChildIdx].priority)
        ) {
          swapIdx = rightChildIdx;
        }
      }

      if (swapIdx === null) break;

      this.heap[index] = this.heap[swapIdx];
      this.heap[swapIdx] = item;
      index = swapIdx;
    }
  }
}
