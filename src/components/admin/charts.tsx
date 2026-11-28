import { formatINR } from '@/lib/money';
import { formatDate } from '@/lib/dates';

// Series colours validated for dark surface (lightness band, CVD separation): see docs/TESTING.md.
export const SERIES = { enquiries: '#5A7BD6', registrations: '#7FA82A', revenue: '#7FA82A' };

interface Day { date: string; enquiries: number; registrations: number; revenuePaise: number }

/** Grouped daily bars, one y-axis, hover tooltip per bar via SVG <title>. */
export function DailyBars({ series }: { series: Day[] }) {
  const max = Math.max(1, ...series.map((d) => Math.max(d.enquiries, d.registrations)));
  const W = 720, H = 200, pad = 28;
  const slot = (W - pad) / series.length;
  const bw = Math.max(2, Math.min(10, slot / 2 - 2));
  const y = (v: number) => H - (v / max) * (H - 16);
  const ticks = [0, Math.ceil(max / 2), max];
  return (
    <figure className="flex flex-col gap-3">
      <div className="flex gap-4 text-[13px] text-fog-300">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES.enquiries }} />Enquiries</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES.registrations }} />Registrations</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H + 22}`} className="h-auto w-full" role="img" aria-label="Daily enquiries and registrations">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad} x2={W} y1={y(t)} y2={y(t)} stroke="#2A2E33" strokeWidth="1" />
            <text x={pad - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill="#8A9098">{t}</text>
          </g>
        ))}
        {series.map((d, i) => {
          const x = pad + i * slot + slot / 2;
          return (
            <g key={d.date}>
              <rect x={x - slot / 2} y={0} width={slot} height={H} fill="transparent"><title>{`${formatDate(d.date)} — ${d.enquiries} enquiries, ${d.registrations} registrations`}</title></rect>
              {d.enquiries > 0 && <rect x={x - bw - 1} y={y(d.enquiries)} width={bw} height={H - y(d.enquiries)} rx="2" fill={SERIES.enquiries} pointerEvents="none" />}
              {d.registrations > 0 && <rect x={x + 1} y={y(d.registrations)} width={bw} height={H - y(d.registrations)} rx="2" fill={SERIES.registrations} pointerEvents="none" />}
            </g>
          );
        })}
        <line x1={pad} x2={W} y1={H} y2={H} stroke="#3A3F45" />
        {[0, Math.floor(series.length / 2), series.length - 1].map((i) => series[i] && (
          <text key={i} x={i === 0 ? pad : i === series.length - 1 ? W : pad + i * slot + slot / 2} y={H + 16} textAnchor={i === 0 ? 'start' : i === series.length - 1 ? 'end' : 'middle'} fontSize="10" fill="#8A9098">{formatDate(series[i].date).slice(0, 6)}</text>
        ))}
      </svg>
      <details className="text-sm text-fog-400">
        <summary className="cursor-pointer select-none text-fog-500">View as table</summary>
        <div className="mt-2 max-h-56 overflow-y-auto">
          <table className="w-full text-left"><thead><tr className="text-fog-500"><th className="py-1">Date</th><th>Enquiries</th><th>Registrations</th></tr></thead>
            <tbody>{series.map((d) => <tr key={d.date} className="border-t border-ink-750"><td className="py-1">{formatDate(d.date)}</td><td>{d.enquiries}</td><td>{d.registrations}</td></tr>)}</tbody></table>
        </div>
      </details>
    </figure>
  );
}

export function RevenueBars({ series }: { series: Day[] }) {
  const max = Math.max(1, ...series.map((d) => d.revenuePaise));
  const W = 720, H = 140;
  const slot = W / series.length;
  const total = series.reduce((a, d) => a + d.revenuePaise, 0);
  return (
    <figure className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${W} ${H + 4}`} className="h-auto w-full" role="img" aria-label={`Verified revenue per day, total ${formatINR(total)}`}>
        <line x1={0} x2={W} y1={H} y2={H} stroke="#3A3F45" />
        {series.map((d, i) => {
          const h = (d.revenuePaise / max) * (H - 10);
          return (
            <g key={d.date}>
              <rect x={i * slot} y={0} width={slot} height={H} fill="transparent"><title>{`${formatDate(d.date)} — ${formatINR(d.revenuePaise)} verified`}</title></rect>
              {d.revenuePaise > 0 && <rect x={i * slot + 1} y={H - h} width={Math.max(2, slot - 2)} height={h} rx="2" fill={SERIES.revenue} pointerEvents="none" />}
            </g>
          );
        })}
      </svg>
      <figcaption className="text-xs text-fog-500">Hover a bar for the day’s verified amount. Only staff-verified payments count.</figcaption>
    </figure>
  );
}

export function HBar({ rows }: { rows: { name: string; count: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="flex flex-col gap-3.5">
      {rows.map((r) => (
        <div key={r.name} className="flex flex-col gap-1.5" title={`${r.name}: ${r.count} registrations`}>
          <div className="flex justify-between text-sm"><span>{r.name}</span><span className="text-fog-300">{r.count}</span></div>
          <div className="h-2.5 overflow-hidden rounded-[5px] bg-ink-750"><div className="h-full rounded-[5px]" style={{ width: `${(r.count / max) * 100}%`, background: SERIES.registrations }} /></div>
        </div>
      ))}
    </div>
  );
}
