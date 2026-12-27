/** 单个维度的折线小图。只有一个系列，标题就是名字，不需要图例 */
export function Trend({ name, points }: { name: string; points: { seq: number; score: number }[] }) {
  const W = 220, H = 84, L = 16, R = 10, T = 10, B = 10
  const x = (i: number) => points.length === 1 ? (L + W - R) / 2 : L + (i / (points.length - 1)) * (W - L - R)
  const y = (v: number) => T + ((5 - v) / 4) * (H - T - B)
  const last = points[points.length - 1]
  return <figure className="trend">
    <figcaption>{name}<b>{last.score.toFixed(1)}</b></figcaption>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${name}：${points.map(p => `第 ${p.seq} 次 ${p.score.toFixed(1)} 分`).join('，')}`}>
      {[1, 3, 5].map(v => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="axis" /><text x={L - 5} y={y(v) + 3.5} textAnchor="end">{v}</text></g>)}
      <polyline points={points.map((p, i) => `${x(i)},${y(p.score)}`).join(' ')} />
      <circle cx={x(points.length - 1)} cy={y(last.score)} r="4" className="end" />
      {points.map((p, i) => <g key={p.seq} className="hit"><circle cx={x(i)} cy={y(p.score)} r="4" /><circle cx={x(i)} cy={y(p.score)} r="12" className="area"><title>{`第 ${p.seq} 次：${p.score.toFixed(1)} 分`}</title></circle></g>)}
    </svg>
  </figure>
}
