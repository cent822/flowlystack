import { timeFormat } from "d3";

const day = timeFormat("%b %-d, "), time = timeFormat("%H:%M");
/** "today 09:15", "Dec 5, 09:15", as the released app writes a moment. `ts` is in seconds. */
export function when(ts: number) {
  const d = new Date(ts * 1000);
  return (d.toDateString() === new Date().toDateString() ? "today " : day(d)) + time(d);
}
