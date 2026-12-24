// Accept only snapshots already batched by the server.
export function publicProgress(snapshot: { ready: number; total: number }) {
  const { ready, total } = snapshot;
  if (
    !Number.isInteger(total) ||
    total < 1 ||
    total > 12 ||
    !Number.isInteger(ready) ||
    ready < 0 ||
    ready > total
  )
    throw new RangeError("Invalid room progress");
  return { ready, total };
}
