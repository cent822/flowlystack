const STEPS: [limit: number, size: number, name: string][] = [
  [3600, 60, "minute"], [86400, 3600, "hour"], [2592000, 86400, "day"], [31536000, 2592000, "month"], [Infinity, 31536000, "year"],
];
/** "just now", "3 days ago". `ts` is in seconds, as the server sends it. */
export function ago(ts: number) {
  const s = Math.max(0, Date.now() / 1000 - ts);
  if (s < 60) return "just now";
  const [, size, name] = STEPS.find(([limit]) => s < limit)!, n = Math.floor(s / size);
  return `${n} ${name}${n === 1 ? "" : "s"} ago`;
}
