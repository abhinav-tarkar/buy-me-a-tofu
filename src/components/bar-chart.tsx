/**
 * Tiny dependency-free SVG bar chart (no chart library = ~0 KB of client JS).
 * Accessible: includes a visually hidden data table.
 */
export function BarChart({
  data,
  formatValue,
  label,
}: {
  data: { label: string; value: number }[];
  formatValue: (v: number) => string;
  label: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const width = 600;
  const height = 200;
  const pad = { top: 16, bottom: 28, left: 8, right: 8 };
  const innerH = height - pad.top - pad.bottom;
  const slot = (width - pad.left - pad.right) / Math.max(1, data.length);
  const barW = Math.min(36, slot * 0.6);

  return (
    <figure>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="h-auto w-full" preserveAspectRatio="none">
        <line x1={pad.left} x2={width - pad.right} y1={height - pad.bottom} y2={height - pad.bottom} stroke="var(--border)" />
        {data.map((d, i) => {
          const h = (d.value / max) * innerH;
          const x = pad.left + i * slot + (slot - barW) / 2;
          const y = height - pad.bottom - h;
          return (
            <g key={d.label}>
              <rect x={x} y={y} width={barW} height={Math.max(h, d.value > 0 ? 2 : 0)} rx={6} fill="var(--primary)" opacity={i === data.length - 1 ? 1 : 0.7}>
                <title>{`${d.label}: ${formatValue(d.value)}`}</title>
              </rect>
              <text x={x + barW / 2} y={height - 10} textAnchor="middle" fontSize="11" fill="var(--muted-foreground)">
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <th scope="row">{d.label}</th>
              <td>{formatValue(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
