import React from 'react';

// Small hand-built SVG charts: one series each, thin marks, a hover tooltip,
// and a table fallback is provided by the pages that use them.

const INK = '#1f3b4d';
const MUTE = '#6b7f8c';
const GRID = '#e3ebf0';
const SERIES = '#13897a';

function niceRange(min, max) {
  if (min === max) return [min - 1, max + 1];
  const pad = (max - min) * 0.12;
  return [min - pad, max + pad];
}

function Tooltip({ tip }) {
  if (!tip) return null;
  return (
    <div className="chart-tip" style={{ left: `${tip.xPct}%`, top: tip.y }}>
      <div className="chart-tip-title">{tip.title}</div>
      {tip.lines.map((l) => <div key={l}>{l}</div>)}
    </div>
  );
}

// Line chart of [{ x: 'YYYY-MM-DD', y }] with an optional dashed reference line
export function LineChart({ points, refValue, refLabel, unit, height = 220, label }) {
  const [tip, setTip] = React.useState(null);
  const W = 640, H = height, L = 44, R = 16, T = 14, B = 28;
  if (!points.length) return <p className="text-muted">No data yet.</p>;

  const ys = points.map((p) => p.y).concat(refValue != null ? [refValue] : []);
  const [y0, y1] = niceRange(Math.min(...ys), Math.max(...ys));
  const xs = points.map((p) => new Date(p.x + 'T12:00:00').getTime());
  const x0 = Math.min(...xs), x1 = Math.max(...xs) || x0 + 1;
  const sx = (t) => L + ((t - x0) / (x1 - x0 || 1)) * (W - L - R);
  const sy = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const ticks = [0, 1, 2, 3].map((i) => y0 + ((y1 - y0) * i) / 3);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${sx(xs[i]).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
  const last = points[points.length - 1];

  function onMove(e) {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    xs.forEach((t, i) => { if (Math.abs(sx(t) - px) < Math.abs(sx(xs[best]) - px)) best = i; });
    const p = points[best];
    setTip({
      i: best,
      xPct: (sx(xs[best]) / W) * 100,
      y: (sy(p.y) / H) * box.height - 8,
      title: new Date(p.x + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      lines: [`${p.y} ${unit}`].concat(refValue != null ? [`${refLabel}: ${refValue} ${unit}`] : []),
    });
  }

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={label}
        onMouseMove={onMove} onMouseLeave={() => setTip(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={sy(t)} y2={sy(t)} stroke={GRID} />
            <text x={L - 6} y={sy(t) + 4} textAnchor="end" fontSize="11" fill={MUTE}>{t.toFixed(t < 10 ? 1 : 0)}</text>
          </g>
        ))}
        {[0, Math.floor(points.length / 2), points.length - 1].map((i) => (
          <text key={i} x={sx(xs[i])} y={H - 8} textAnchor="middle" fontSize="11" fill={MUTE}>
            {new Date(points[i].x + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
          </text>
        ))}
        {refValue != null && (
          <g>
            <line x1={L} x2={W - R} y1={sy(refValue)} y2={sy(refValue)} stroke={MUTE} strokeDasharray="5 4" />
            <text x={W - R} y={sy(refValue) - 6} textAnchor="end" fontSize="11" fontWeight="700" fill={INK} stroke="white" strokeWidth="4" paintOrder="stroke">{refLabel} {refValue}</text>
          </g>
        )}
        <path d={path} fill="none" stroke={SERIES} strokeWidth="2" strokeLinejoin="round" />
        <circle cx={sx(xs[xs.length - 1])} cy={sy(last.y)} r="4.5" fill={SERIES} stroke="white" strokeWidth="2" />
        {tip && (
          <g>
            <line x1={sx(xs[tip.i])} x2={sx(xs[tip.i])} y1={T} y2={H - B} stroke={MUTE} strokeWidth="1" />
            <circle cx={sx(xs[tip.i])} cy={sy(points[tip.i].y)} r="5" fill={SERIES} stroke="white" strokeWidth="2" />
          </g>
        )}
      </svg>
      <Tooltip tip={tip} />
    </div>
  );
}

// Vertical bars of [{ label, value, title? }] with an optional dashed goal line
export function BarChart({ bars, goal, goalLabel, unit, height = 200, label, labelEvery = 1 }) {
  const [tip, setTip] = React.useState(null);
  const W = 640, H = height, L = 44, R = 16, T = 14, B = 28;
  if (!bars.length) return <p className="text-muted">No data yet.</p>;
  const max = Math.max(...bars.map((b) => b.value), goal || 0) * 1.1 || 1;
  const sy = (v) => T + (1 - v / max) * (H - T - B);
  const slot = (W - L - R) / bars.length;
  const bw = Math.max(3, slot - 2);
  const ticks = [0, 1, 2, 3].map((i) => (max * i) / 3);

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={label} onMouseLeave={() => setTip(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={sy(t)} y2={sy(t)} stroke={GRID} />
            <text x={L - 6} y={sy(t) + 4} textAnchor="end" fontSize="11" fill={MUTE}>{Math.round(t)}</text>
          </g>
        ))}
        {bars.map((b, i) => {
          const x = L + i * slot + (slot - bw) / 2;
          const y = sy(b.value);
          const h = H - B - y;
          const r = Math.min(4, bw / 2, h);
          return (
            <g key={b.label + i}>
              <path
                d={`M${x},${H - B} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${H - B} Z`}
                fill={tip?.i === i ? '#0d6659' : SERIES} />
              <rect x={L + i * slot} y={T} width={slot} height={H - T - B} fill="transparent"
                onMouseEnter={(e) => {
                  const box = e.currentTarget.ownerSVGElement.getBoundingClientRect();
                  setTip({ i, xPct: ((x + bw / 2) / W) * 100, y: (y / H) * box.height - 8,
                    title: b.title || b.label, lines: [`${Math.round(b.value)} ${unit}`].concat(goal ? [`${goalLabel}: ${goal}`] : []) });
                }} />
              {i % labelEvery === 0 && (
                <text x={x + bw / 2} y={H - 8} textAnchor="middle" fontSize="11" fill={MUTE}>{b.label}</text>
              )}
            </g>
          );
        })}
        {goal ? (
          <g pointerEvents="none">
            <line x1={L} x2={W - R} y1={sy(goal)} y2={sy(goal)} stroke={INK} strokeDasharray="5 4" />
            <text x={W - R} y={sy(goal) - 6} textAnchor="end" fontSize="11" fontWeight="700" fill={INK} stroke="white" strokeWidth="4" paintOrder="stroke">{goalLabel} {goal}</text>
          </g>
        ) : null}
      </svg>
      <Tooltip tip={tip} />
    </div>
  );
}

// Horizontal bars for a ranked category breakdown
export function HBarChart({ rows, unit, label }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div role="img" aria-label={label}>
      {rows.map((r) => (
        <div key={r.label} className="hbar-row" title={`${r.label}: ${r.value} ${unit}`}>
          <span className="hbar-label">{r.label}</span>
          <span className="hbar-track">
            <span className="hbar-fill" style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
          <span className="hbar-value">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

// Progress meter: value vs goal
export function Meter({ value, goal, unit, good = 'under' }) {
  if (value == null || !goal) return <span className="text-muted">—</span>;
  const pct = Math.min(130, (value / goal) * 100);
  const over = value > goal * 1.1;
  const under = value < goal * 0.9;
  const bad = good === 'under' ? over : under;
  return (
    <div className="meter" title={`${value} of ${goal} ${unit}`}>
      <div className="meter-track">
        <div className={`meter-fill ${bad ? 'meter-warn' : ''}`} style={{ width: `${(pct / 130) * 100}%` }} />
        <div className="meter-goal" style={{ left: `${(100 / 130) * 100}%` }} />
      </div>
      <small>{Math.round(value)} / {goal} {unit}</small>
    </div>
  );
}
