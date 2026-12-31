// A small line without axes. Straight lines from value to value, from zero at the bottom; no package.
export function Trend({ values, dot, className }: { values: number[]; dot?: boolean; className: string }) {
  if (values.length < 2) return <span className={className} aria-hidden="true" />;
  const max = Math.max(...values) || 1;
  const points = values.map((v, i) => [2 + (i * 96) / (values.length - 1), 22 - (v / max) * 20]);
  const [x, y] = points[points.length - 1];
  return (
    <svg className={className} viewBox="0 0 100 24" preserveAspectRatio="none" fill="none" stroke="var(--chart-1)" aria-hidden="true">
      <path d={"M" + points.map((p) => p.map((n) => Math.round(n * 10) / 10).join(" ")).join("L")} strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {/* a line of no length with round ends stays a circle when the picture is stretched */}
      {dot && <path d={`M${x} ${y}h0`} strokeWidth="5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}
