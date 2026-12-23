/** For each part of `a`, where it stayed in `b`, or -1. */
export function kept<T>(a: T[], b: T[], same: (x: T, y: T) => boolean = (x, y) => x === y): number[] {
  const most = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) most[i]![j] = same(a[i]!, b[j]!) ? most[i + 1]![j + 1]! + 1 : Math.max(most[i + 1]![j]!, most[i]![j + 1]!);
  const found = new Array<number>(a.length).fill(-1);
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (same(a[i]!, b[j]!)) found[i++] = j++;
    else if (most[i + 1]![j]! >= most[i]![j + 1]!) i++; else j++;
  }
  return found;
}
