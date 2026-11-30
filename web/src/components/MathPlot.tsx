import { useMemo } from 'react';
import { RunRecord } from '../schemas/types';

interface MathPlotProps {
  run: RunRecord;
}

function niceTicks(minVal: number, maxVal: number, count = 5): number[] {
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) return [0];
  if (minVal === maxVal) {
    const pad = minVal === 0 ? 1 : Math.abs(minVal) * 0.5;
    return [minVal - pad, minVal, minVal + pad];
  }
  const span = maxVal - minVal;
  const rawStep = span / Math.max(2, count - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  const step = niceNorm * mag;
  const start = Math.floor(minVal / step) * step;
  const end = Math.ceil(maxVal / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step * 0.25 && ticks.length < 12; v += step) {
    ticks.push(Math.abs(v) < step * 1e-10 ? 0 : Number(v.toPrecision(6)));
  }
  return ticks;
}

function formatTick(v: number): string {
  if (v === 0) return '0';
  const abs = Math.abs(v);
  if (abs >= 1e4 || abs < 1e-3) return v.toExponential(1);
  return Number(v.toPrecision(4)).toString();
}

export function MathPlot({ run }: MathPlotProps) {
  const op = run.run.operationId;
  const inp = run.input;
  const res = run.result;

  if (run.verification.state === 'FAILED') {
    if (op === 'linear.solve' && inp.kind === 'linear-system' && inp.n === 2) {
      return (
        <Linear2DPlot
          a={inp.a}
          b={inp.b}
          solution={null}
          caption="2×2 system geometry: lines do not intersect at a unique point (singular matrix)."
        />
      );
    }
    return null;
  }

  if (
    (op === 'vector.add' || op === 'vector.subtract' || op === 'vector.dot') &&
    inp.kind === 'vector-pair'
  ) {
    if (inp.a.length === 2 && inp.b.length === 2) {
      const vecRes = res.kind === 'vector' ? res.values : null;
      const scalarRes = res.kind === 'scalar' ? res.value : null;
      return (
        <Vector2DPlot
          op={op}
          a={[inp.a[0] ?? 0, inp.a[1] ?? 0]}
          b={[inp.b[0] ?? 0, inp.b[1] ?? 0]}
          resultVec={vecRes ? [vecRes[0] ?? 0, vecRes[1] ?? 0] : null}
          dotScalar={scalarRes}
        />
      );
    }
    return (
      <VectorStemPlot
        a={inp.a}
        b={inp.b}
        out={res.kind === 'vector' ? res.values : null}
        title={
          op === 'vector.dot'
            ? `Vector Components (A · B = ${res.kind === 'scalar' ? res.value.toPrecision(6) : ''})`
            : 'Vector Component Comparison'
        }
      />
    );
  }

  if (op === 'vector.norm' && inp.kind === 'vector-single') {
    const normVal = res.kind === 'scalar' ? res.value : 0;
    if (inp.a.length === 2) {
      return (
        <Vector2DPlot
          op="vector.norm"
          a={[inp.a[0] ?? 0, inp.a[1] ?? 0]}
          b={null}
          resultVec={null}
          normRadius={normVal}
        />
      );
    }
    return (
      <VectorStemPlot
        a={inp.a}
        b={null}
        out={null}
        title={`Vector Component Magnitudes (||A||₂ = ${normVal.toPrecision(6)})`}
      />
    );
  }

  if (
    (op === 'matrix.add' || op === 'matrix.subtract' || op === 'matrix.multiply') &&
    inp.kind === 'matrix-pair' &&
    res.kind === 'matrix'
  ) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {inp.aRows === 2 && inp.aCols === 2 && op === 'matrix.multiply' && (
          <MatrixTransform2DPlot a={inp.a} b={inp.b} out={res.values} />
        )}
        <MatrixHeatmapGrid
          title={`Result Matrix (${res.rows}×${res.cols})`}
          rows={res.rows}
          cols={res.cols}
          values={res.values}
        />
      </div>
    );
  }

  if (op === 'matrix.transpose' && inp.kind === 'matrix-single' && res.kind === 'matrix') {
    return (
      <div className="grid-2">
        <MatrixHeatmapGrid
          title={`Input A (${inp.rows}×${inp.cols})`}
          rows={inp.rows}
          cols={inp.cols}
          values={inp.a}
        />
        <MatrixHeatmapGrid
          title={`Transpose Aᵀ (${res.rows}×${res.cols})`}
          rows={res.rows}
          cols={res.cols}
          values={res.values}
        />
      </div>
    );
  }

  if (op === 'linear.solve' && inp.kind === 'linear-system' && res.kind === 'linear-solution') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {inp.n === 2 && (
          <Linear2DPlot
            a={inp.a}
            b={inp.b}
            solution={[res.x[0] ?? 0, res.x[1] ?? 0]}
            caption="Geometric intersection of row equations a₁₁x₁ + a₁₂x₂ = b₁ and a₂₁x₁ + a₂₂x₂ = b₂."
          />
        )}
        <LinearResidualPlot
          residual={res.residual}
          threshold={run.verification.linearEvidence?.residualThreshold ?? 1e-12}
        />
      </div>
    );
  }

  if (op === 'stats.describe' && inp.kind === 'statistics' && res.kind === 'statistics') {
    return (
      <StatisticsHistogramPlot
        values={inp.values}
        min={res.min}
        max={res.max}
        mean={res.mean}
        median={res.median}
        popStddev={res.popStddev}
      />
    );
  }

  return null;
}

/* --------------------------------------------------------------------------
 * 1. 2D Vector Plane Plot
 * -------------------------------------------------------------------------- */
function Vector2DPlot({
  op,
  a,
  b,
  resultVec,
  dotScalar,
  normRadius,
}: {
  op: 'vector.add' | 'vector.subtract' | 'vector.dot' | 'vector.norm';
  a: [number, number];
  b: [number, number] | null;
  resultVec: [number, number] | null;
  dotScalar?: number | null;
  normRadius?: number;
}) {
  const width = 520;
  const height = 320;
  const pad = 42;

  const xs = [0, a[0]];
  const ys = [0, a[1]];
  if (b) {
    xs.push(b[0]);
    ys.push(b[1]);
  }
  if (resultVec) {
    xs.push(resultVec[0]);
    ys.push(resultVec[1]);
  }
  if (normRadius && normRadius > 0) {
    xs.push(-normRadius, normRadius);
    ys.push(-normRadius, normRadius);
  }

  const rawMinX = Math.min(...xs);
  const rawMaxX = Math.max(...xs);
  const rawMinY = Math.min(...ys);
  const rawMaxY = Math.max(...ys);
  const span = Math.max(rawMaxX - rawMinX, rawMaxY - rawMinY, 2);
  const cx = (rawMinX + rawMaxX) / 2;
  const cy = (rawMinY + rawMaxY) / 2;
  const half = span * 0.65;
  const minX = cx - half;
  const maxX = cx + half;
  const minY = cy - half;
  const maxY = cy + half;

  const plotSize = Math.min(width - pad * 2, height - pad * 2);
  const ox = (width - plotSize) / 2;
  const oy = (height - plotSize) / 2;

  const mapX = (x: number) => ox + ((x - minX) / (maxX - minX)) * plotSize;
  const mapY = (y: number) => oy + plotSize - ((y - minY) / (maxY - minY)) * plotSize;

  const x0 = mapX(0);
  const y0 = mapY(0);
  const ticksX = niceTicks(minX, maxX, 5);
  const ticksY = niceTicks(minY, maxY, 5);

  // Orthogonal projection of A onto B for dot product
  let proj: [number, number] | null = null;
  if (op === 'vector.dot' && b) {
    const bSq = b[0] * b[0] + b[1] * b[1];
    if (bSq > 0) {
      const k = (a[0] * b[0] + a[1] * b[1]) / bSq;
      proj = [k * b[0], k * b[1]];
    }
  }

  return (
    <figure className="math-plot-card">
      <div className="math-plot-header">
        <span className="math-plot-title">2D Cartesian Vector Geometry</span>
        <span className="muted small mono">
          {op === 'vector.dot' && dotScalar !== null && dotScalar !== undefined
            ? `A · B = ${dotScalar.toPrecision(6)}`
            : op === 'vector.norm' && normRadius !== undefined
              ? `||A||₂ = ${normRadius.toPrecision(6)}`
              : op === 'vector.add'
                ? 'C = A + B'
                : 'C = A - B'}
        </span>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="math-svg" role="img" aria-label="2D vector plot">
        <defs>
          <marker id="arrow-a" markerWidth="8" markerHeight="8" refX="7" refY="3.5" orient="auto">
            <polygon points="0 0, 8 3.5, 0 7" fill="var(--accent)" />
          </marker>
          <marker id="arrow-b" markerWidth="8" markerHeight="8" refX="7" refY="3.5" orient="auto">
            <polygon points="0 0, 8 3.5, 0 7" fill="var(--warning)" />
          </marker>
          <marker id="arrow-res" markerWidth="8" markerHeight="8" refX="7" refY="3.5" orient="auto">
            <polygon points="0 0, 8 3.5, 0 7" fill="var(--success)" />
          </marker>
        </defs>

        <rect x={ox} y={oy} width={plotSize} height={plotSize} fill="var(--bg-surface)" stroke="var(--border-color)" />

        {ticksX.map((t, i) => {
          const px = mapX(t);
          if (px < ox || px > ox + plotSize) return null;
          return (
            <g key={`vx-${i}`}>
              <line x1={px} y1={oy} x2={px} y2={oy + plotSize} stroke="var(--border-color)" strokeDasharray="2 3" />
              <text x={px} y={oy + plotSize + 14} textAnchor="middle" className="svg-tick">
                {formatTick(t)}
              </text>
            </g>
          );
        })}

        {ticksY.map((t, i) => {
          const py = mapY(t);
          if (py < oy || py > oy + plotSize) return null;
          return (
            <g key={`vy-${i}`}>
              <line x1={ox} y1={py} x2={ox + plotSize} y2={py} stroke="var(--border-color)" strokeDasharray="2 3" />
              <text x={ox - 6} y={py + 3} textAnchor="end" className="svg-tick">
                {formatTick(t)}
              </text>
            </g>
          );
        })}

        {/* Principal Axes */}
        {x0 >= ox && x0 <= ox + plotSize && (
          <line x1={x0} y1={oy} x2={x0} y2={oy + plotSize} stroke="var(--border-strong)" strokeWidth="1.2" />
        )}
        {y0 >= oy && y0 <= oy + plotSize && (
          <line x1={ox} y1={y0} x2={ox + plotSize} y2={y0} stroke="var(--border-strong)" strokeWidth="1.2" />
        )}

        {/* Norm Circle */}
        {op === 'vector.norm' && normRadius !== undefined && normRadius > 0 && (
          <circle
            cx={x0}
            cy={y0}
            r={(normRadius / (maxX - minX)) * plotSize}
            fill="none"
            stroke="var(--success)"
            strokeDasharray="4 3"
            strokeWidth="1.5"
          />
        )}

        {/* Tip-to-tail guide for vector add */}
        {op === 'vector.add' && b && resultVec && (
          <line
            x1={mapX(a[0])}
            y1={mapY(a[1])}
            x2={mapX(resultVec[0])}
            y2={mapY(resultVec[1])}
            stroke="var(--warning)"
            strokeDasharray="4 3"
            strokeWidth="1.3"
          />
        )}

        {/* Orthogonal projection line for dot product */}
        {proj && (
          <line
            x1={mapX(a[0])}
            y1={mapY(a[1])}
            x2={mapX(proj[0])}
            y2={mapY(proj[1])}
            stroke="var(--text-muted)"
            strokeDasharray="3 3"
            strokeWidth="1.2"
          />
        )}

        {/* Vector A */}
        <line
          x1={x0}
          y1={y0}
          x2={mapX(a[0])}
          y2={mapY(a[1])}
          stroke="var(--accent)"
          strokeWidth="2.2"
          markerEnd="url(#arrow-a)"
        />
        <text x={mapX(a[0]) + 6} y={mapY(a[1]) - 6} className="svg-label" fill="var(--accent)">
          A
        </text>

        {/* Vector B */}
        {b && (
          <>
            <line
              x1={x0}
              y1={y0}
              x2={mapX(b[0])}
              y2={mapY(b[1])}
              stroke="var(--warning)"
              strokeWidth="2.2"
              markerEnd="url(#arrow-b)"
            />
            <text x={mapX(b[0]) + 6} y={mapY(b[1]) - 6} className="svg-label" fill="var(--warning)">
              B
            </text>
          </>
        )}

        {/* Result Vector */}
        {resultVec && (
          <>
            <line
              x1={x0}
              y1={y0}
              x2={mapX(resultVec[0])}
              y2={mapY(resultVec[1])}
              stroke="var(--success)"
              strokeWidth="2.5"
              markerEnd="url(#arrow-res)"
            />
            <text
              x={mapX(resultVec[0]) + 6}
              y={mapY(resultVec[1]) + 12}
              className="svg-label"
              fill="var(--success)"
            >
              Result
            </text>
          </>
        )}
      </svg>

      <div className="math-plot-legend">
        <span><i className="legend-swatch" style={{ background: 'var(--accent)' }} />Vector A</span>
        {b && <span><i className="legend-swatch" style={{ background: 'var(--warning)' }} />Vector B</span>}
        {resultVec && <span><i className="legend-swatch" style={{ background: 'var(--success)' }} />Output Vector</span>}
        {op === 'vector.norm' && <span><i className="legend-swatch" style={{ background: 'var(--success)' }} />Radius ||A||₂</span>}
      </div>
    </figure>
  );
}

/* --------------------------------------------------------------------------
 * 2. N-Dimensional Vector Component Stem Plot
 * -------------------------------------------------------------------------- */
function VectorStemPlot({
  a,
  b,
  out,
  title,
}: {
  a: number[];
  b: number[] | null;
  out: number[] | null;
  title: string;
}) {
  const maxShow = Math.min(a.length, 48);
  const aSlice = a.slice(0, maxShow);
  const bSlice = b ? b.slice(0, maxShow) : null;
  const oSlice = out ? out.slice(0, maxShow) : null;

  const width = 540;
  const height = 220;
  const padL = 48;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const allVals = [0, ...aSlice, ...(bSlice ?? []), ...(oSlice ?? [])];
  const minY = Math.min(...allVals);
  const maxY = Math.max(...allVals);
  const spanY = maxY - minY || 1;
  const yPad = spanY * 0.1;
  const lo = minY - yPad;
  const hi = maxY + yPad;

  const mapX = (i: number) => padL + ((i + 0.5) / maxShow) * plotW;
  const mapY = (v: number) => padT + plotH - ((v - lo) / (hi - lo)) * plotH;
  const zeroY = mapY(0);
  const ticksY = niceTicks(lo, hi, 4);

  return (
    <figure className="math-plot-card">
      <div className="math-plot-header">
        <span className="math-plot-title">{title}</span>
        <span className="muted small mono">
          {a.length > maxShow ? `Showing first ${maxShow} of ${a.length} components` : `${a.length} components`}
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="math-svg" role="img" aria-label={title}>
        <rect x={padL} y={padT} width={plotW} height={plotH} fill="var(--bg-surface)" stroke="var(--border-color)" />
        {ticksY.map((t, idx) => {
          const py = mapY(t);
          if (py < padT || py > padT + plotH) return null;
          return (
            <g key={idx}>
              <line x1={padL} y1={py} x2={padL + plotW} y2={py} stroke="var(--border-color)" strokeDasharray="2 3" />
              <text x={padL - 6} y={py + 3} textAnchor="end" className="svg-tick">
                {formatTick(t)}
              </text>
            </g>
          );
        })}
        <line x1={padL} y1={zeroY} x2={padL + plotW} y2={zeroY} stroke="var(--border-strong)" strokeWidth="1.2" />
        {aSlice.map((v, i) => {
          const px = mapX(i);
          const py = mapY(v);
          return (
            <g key={`a-${i}`}>
              <line x1={px - 3} y1={zeroY} x2={px - 3} y2={py} stroke="var(--accent)" strokeWidth="2" />
              <circle cx={px - 3} cy={py} r="2.8" fill="var(--accent)" />
              {bSlice && (
                <>
                  <line x1={px} y1={zeroY} x2={px} y2={mapY(bSlice[i] ?? 0)} stroke="var(--warning)" strokeWidth="2" />
                  <circle cx={px} cy={mapY(bSlice[i] ?? 0)} r="2.8" fill="var(--warning)" />
                </>
              )}
              {oSlice && (
                <>
                  <line x1={px + 3} y1={zeroY} x2={px + 3} y2={mapY(oSlice[i] ?? 0)} stroke="var(--success)" strokeWidth="2" />
                  <circle cx={px + 3} cy={mapY(oSlice[i] ?? 0)} r="3" fill="var(--success)" />
                </>
              )}
            </g>
          );
        })}
        <text x={padL + plotW / 2} y={height - 6} textAnchor="middle" className="svg-tick">
          Component Index (1 .. {maxShow})
        </text>
      </svg>
      <div className="math-plot-legend">
        <span><i className="legend-swatch" style={{ background: 'var(--accent)' }} />Vector A</span>
        {bSlice && <span><i className="legend-swatch" style={{ background: 'var(--warning)' }} />Vector B</span>}
        {oSlice && <span><i className="legend-swatch" style={{ background: 'var(--success)' }} />Result</span>}
      </div>
    </figure>
  );
}

/* --------------------------------------------------------------------------
 * 3. Matrix Signed Heatmap + 2x2 Linear Map Unit Square
 * -------------------------------------------------------------------------- */
function MatrixHeatmapGrid({
  title,
  rows,
  cols,
  values,
}: {
  title: string;
  rows: number;
  cols: number;
  values: number[];
}) {
  const showR = Math.min(rows, 24);
  const showC = Math.min(cols, 24);
  const maxAbs = useMemo(() => {
    let m = 0;
    for (let i = 0; i < values.length; i++) {
      const av = Math.abs(values[i] ?? 0);
      if (av > m) m = av;
    }
    return m || 1;
  }, [values]);

  const cellSize = showR <= 6 && showC <= 6 ? 34 : showR <= 12 && showC <= 12 ? 22 : 13;
  const padL = 24;
  const padT = 18;
  const width = padL + showC * cellSize + 10;
  const height = padT + showR * cellSize + 10;

  return (
    <figure className="math-plot-card">
      <div className="math-plot-header">
        <span className="math-plot-title">{title}</span>
        <span className="muted small mono">max |entry| = {maxAbs.toPrecision(4)}</span>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', maxWidth: `${Math.max(260, width)}px`, height: 'auto', display: 'block' }} role="img" aria-label={title}>
          {Array.from({ length: showR }, (_, r) =>
            Array.from({ length: showC }, (_, c) => {
              const val = values[r * cols + c] ?? 0;
              const norm = Math.min(1, Math.abs(val) / maxAbs);
              const fill =
                val === 0
                  ? 'var(--bg-surface)'
                  : val > 0
                    ? `rgba(20, 125, 134, ${(0.12 + 0.72 * norm).toFixed(2)})`
                    : `rgba(184, 58, 58, ${(0.12 + 0.72 * norm).toFixed(2)})`;
              const x = padL + c * cellSize;
              const y = padT + r * cellSize;
              return (
                <g key={`${r}-${c}`}>
                  <rect
                    x={x}
                    y={y}
                    width={cellSize - 1}
                    height={cellSize - 1}
                    rx="2"
                    fill={fill}
                    stroke="var(--border-color)"
                  />
                  {cellSize >= 28 && (
                    <text
                      x={x + cellSize / 2}
                      y={y + cellSize / 2 + 3}
                      textAnchor="middle"
                      className="svg-tick"
                      fill="var(--text-primary)"
                    >
                      {formatTick(val)}
                    </text>
                  )}
                </g>
              );
            })
          )}
        </svg>
      </div>
      <div className="math-plot-legend">
        <span><i className="legend-swatch" style={{ background: 'rgba(20, 125, 134, 0.75)' }} />Positive</span>
        <span><i className="legend-swatch" style={{ background: 'rgba(184, 58, 58, 0.75)' }} />Negative</span>
        <span><i className="legend-swatch" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)' }} />Zero</span>
      </div>
    </figure>
  );
}

function MatrixTransform2DPlot({ a, b, out }: { a: number[]; b: number[]; out: number[] }) {
  // Show how matrix A transforms unit square [0,1]^2 (and A*B unit square)
  const width = 520;
  const height = 270;
  const pad = 36;
  const aCol1: [number, number] = [a[0] ?? 0, a[2] ?? 0];
  const aCol2: [number, number] = [a[1] ?? 0, a[3] ?? 0];
  const cCol1: [number, number] = [out[0] ?? 0, out[2] ?? 0];
  const cCol2: [number, number] = [out[1] ?? 0, out[3] ?? 0];
  void b;

  const pts: Array<[number, number]> = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
    aCol1,
    aCol2,
    [aCol1[0] + aCol2[0], aCol1[1] + aCol2[1]],
    cCol1,
    cCol2,
    [cCol1[0] + cCol2[0], cCol1[1] + cCol2[1]],
  ];
  const minX = Math.min(...pts.map((p) => p[0]));
  const maxX = Math.max(...pts.map((p) => p[0]));
  const minY = Math.min(...pts.map((p) => p[1]));
  const maxY = Math.max(...pts.map((p) => p[1]));
  const span = Math.max(maxX - minX, maxY - minY, 2) * 1.2;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const loX = cx - span / 2;
  const hiX = cx + span / 2;
  const loY = cy - span / 2;
  const hiY = cy + span / 2;

  const plotSize = Math.min(width - pad * 2, height - pad * 2);
  const ox = (width - plotSize) / 2;
  const oy = (height - plotSize) / 2;
  const mapX = (x: number) => ox + ((x - loX) / (hiX - loX)) * plotSize;
  const mapY = (y: number) => oy + plotSize - ((y - loY) / (hiY - loY)) * plotSize;
  const poly = (p1: [number, number], p2: [number, number]) =>
    `${mapX(0)},${mapY(0)} ${mapX(p1[0])},${mapY(p1[1])} ${mapX(p1[0] + p2[0])},${mapY(p1[1] + p2[1])} ${mapX(p2[0])},${mapY(p2[1])}`;

  return (
    <figure className="math-plot-card">
      <div className="math-plot-header">
        <span className="math-plot-title">2×2 Linear Map of the Unit Square</span>
        <span className="muted small mono">Unit Square → A(Unit Square) → (A×B)(Unit Square)</span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="math-svg" role="img" aria-label="2x2 matrix linear transformation">
        <rect x={ox} y={oy} width={plotSize} height={plotSize} fill="var(--bg-surface)" stroke="var(--border-color)" />
        <line x1={mapX(0)} y1={oy} x2={mapX(0)} y2={oy + plotSize} stroke="var(--border-strong)" />
        <line x1={ox} y1={mapY(0)} x2={ox + plotSize} y2={mapY(0)} stroke="var(--border-strong)" />
        <polygon points={poly([1, 0], [0, 1])} fill="rgba(100,116,139,0.12)" stroke="var(--text-muted)" strokeDasharray="3 2" />
        <polygon points={poly(aCol1, aCol2)} fill="rgba(20,125,134,0.16)" stroke="var(--accent)" strokeWidth="1.6" />
        <polygon points={poly(cCol1, cCol2)} fill="rgba(22,128,93,0.16)" stroke="var(--success)" strokeWidth="1.8" />
      </svg>
      <div className="math-plot-legend">
        <span><i className="legend-swatch" style={{ background: 'var(--text-muted)' }} />Unit Square</span>
        <span><i className="legend-swatch" style={{ background: 'var(--accent)' }} />Image under A</span>
        <span><i className="legend-swatch" style={{ background: 'var(--success)' }} />Image under A×B</span>
      </div>
    </figure>
  );
}

/* --------------------------------------------------------------------------
 * 4. 2x2 Linear System Line Intersection & Residual Profile
 * -------------------------------------------------------------------------- */
function Linear2DPlot({
  a,
  b,
  solution,
  caption,
}: {
  a: number[];
  b: number[];
  solution: [number, number] | null;
  caption: string;
}) {
  const width = 520;
  const height = 290;
  const pad = 42;
  const sx = solution ? solution[0] : 0;
  const sy = solution ? solution[1] : 0;
  const radius = Math.max(4, Math.abs(sx) * 1.4, Math.abs(sy) * 1.4);
  const minX = sx - radius;
  const maxX = sx + radius;
  const minY = sy - radius;
  const maxY = sy + radius;

  const plotW = width - pad * 2;
  const plotH = height - pad * 2;
  const mapX = (x: number) => pad + ((x - minX) / (maxX - minX)) * plotW;
  const mapY = (y: number) => pad + plotH - ((y - minY) / (maxY - minY)) * plotH;

  const lineSegment = (a1: number, a2: number, rhs: number) => {
    // a1 * x + a2 * y = rhs clipped roughly to plot bounds
    const pts: Array<[number, number]> = [];
    if (Math.abs(a2) > 1e-12) {
      const yAtMin = (rhs - a1 * minX) / a2;
      const yAtMax = (rhs - a1 * maxX) / a2;
      pts.push([minX, yAtMin], [maxX, yAtMax]);
    } else if (Math.abs(a1) > 1e-12) {
      const xConst = rhs / a1;
      pts.push([xConst, minY], [xConst, maxY]);
    }
    return pts;
  };

  const l1 = lineSegment(a[0] ?? 0, a[1] ?? 0, b[0] ?? 0);
  const l2 = lineSegment(a[2] ?? 0, a[3] ?? 0, b[1] ?? 0);
  const ticksX = niceTicks(minX, maxX, 5);
  const ticksY = niceTicks(minY, maxY, 5);

  return (
    <figure className="math-plot-card">
      <div className="math-plot-header">
        <span className="math-plot-title">2×2 Linear Equation Intersection</span>
        <span className="muted small mono">
          {solution ? `x* = (${solution[0].toPrecision(5)}, ${solution[1].toPrecision(5)})` : 'No unique solution'}
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="math-svg" role="img" aria-label="2x2 linear equations plot">
        <defs>
          <clipPath id="lin-clip">
            <rect x={pad} y={pad} width={plotW} height={plotH} />
          </clipPath>
        </defs>
        <rect x={pad} y={pad} width={plotW} height={plotH} fill="var(--bg-surface)" stroke="var(--border-color)" />
        {ticksX.map((t, idx) => {
          const px = mapX(t);
          if (px < pad || px > pad + plotW) return null;
          return (
            <g key={`lx-${idx}`}>
              <line x1={px} y1={pad} x2={px} y2={pad + plotH} stroke="var(--border-color)" strokeDasharray="2 3" />
              <text x={px} y={pad + plotH + 14} textAnchor="middle" className="svg-tick">
                {formatTick(t)}
              </text>
            </g>
          );
        })}
        {ticksY.map((t, idx) => {
          const py = mapY(t);
          if (py < pad || py > pad + plotH) return null;
          return (
            <g key={`ly-${idx}`}>
              <line x1={pad} y1={py} x2={pad + plotW} y2={py} stroke="var(--border-color)" strokeDasharray="2 3" />
              <text x={pad - 6} y={py + 3} textAnchor="end" className="svg-tick">
                {formatTick(t)}
              </text>
            </g>
          );
        })}
        <g clipPath="url(#lin-clip)">
          {l1.length === 2 && (
            <line
              x1={mapX(l1[0]![0])}
              y1={mapY(l1[0]![1])}
              x2={mapX(l1[1]![0])}
              y2={mapY(l1[1]![1])}
              stroke="var(--accent)"
              strokeWidth="2.2"
            />
          )}
          {l2.length === 2 && (
            <line
              x1={mapX(l2[0]![0])}
              y1={mapY(l2[0]![1])}
              x2={mapX(l2[1]![0])}
              y2={mapY(l2[1]![1])}
              stroke="var(--warning)"
              strokeWidth="2.2"
            />
          )}
          {solution && (
            <circle
              cx={mapX(solution[0])}
              cy={mapY(solution[1])}
              r="5"
              fill="var(--success)"
              stroke="var(--bg-surface)"
              strokeWidth="1.8"
            />
          )}
        </g>
      </svg>
      <div className="math-plot-legend">
        <span><i className="legend-swatch" style={{ background: 'var(--accent)' }} />Equation 1</span>
        <span><i className="legend-swatch" style={{ background: 'var(--warning)' }} />Equation 2</span>
        {solution && <span><i className="legend-swatch" style={{ background: 'var(--success)' }} />Computed Solution x*</span>}
      </div>
      <div className="muted small" style={{ marginTop: '4px' }}>{caption}</div>
    </figure>
  );
}

function LinearResidualPlot({ residual, threshold }: { residual: number[]; threshold: number }) {
  const maxShow = Math.min(residual.length, 48);
  const mags = residual.slice(0, maxShow).map((v) => Math.abs(v));
  const width = 520;
  const height = 185;
  const padL = 62;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  // Log10 scale clipped to [-17, maxLog]
  const toLog = (v: number) => (v <= 0 ? -17 : Math.max(-17, Math.log10(v)));
  const threshLog = toLog(threshold);
  const maxLog = Math.max(-6, threshLog + 1, ...mags.map(toLog));
  const minLog = -17;

  const mapX = (i: number) => padL + ((i + 0.5) / maxShow) * plotW;
  const mapY = (lg: number) => padT + plotH - ((lg - minLog) / (maxLog - minLog)) * plotH;
  const threshY = mapY(threshLog);

  return (
    <figure className="math-plot-card">
      <div className="math-plot-header">
        <span className="math-plot-title">Equation-by-Equation Residual |r[i]| (log₁₀ scale)</span>
        <span className="muted small mono">Threshold: {threshold.toExponential(2)}</span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="math-svg" role="img" aria-label="Residual log plot">
        <rect x={padL} y={padT} width={plotW} height={plotH} fill="var(--bg-surface)" stroke="var(--border-color)" />
        {[-16, -12, -8, -4, 0].map((exp) => {
          if (exp < minLog || exp > maxLog) return null;
          const py = mapY(exp);
          return (
            <g key={exp}>
              <line x1={padL} y1={py} x2={padL + plotW} y2={py} stroke="var(--border-color)" strokeDasharray="2 3" />
              <text x={padL - 6} y={py + 3} textAnchor="end" className="svg-tick">
                1e{exp}
              </text>
            </g>
          );
        })}
        <line x1={padL} y1={threshY} x2={padL + plotW} y2={threshY} stroke="var(--warning)" strokeDasharray="5 3" strokeWidth="1.6" />
        {mags.map((m, i) => {
          const px = mapX(i);
          const py = mapY(toLog(m));
          const barW = Math.max(4, Math.min(18, (plotW / maxShow) * 0.55));
          return (
            <rect
              key={i}
              x={px - barW / 2}
              y={py}
              width={barW}
              height={Math.max(2, padT + plotH - py)}
              fill={m <= threshold ? 'var(--success)' : 'var(--danger)'}
              rx="2"
            />
          );
        })}
        <text x={padL + plotW / 2} y={height - 6} textAnchor="middle" className="svg-tick">
          Row Equation i (1 .. {maxShow})
        </text>
      </svg>
      <div className="math-plot-legend">
        <span><i className="legend-swatch" style={{ background: 'var(--success)' }} />Within threshold</span>
        <span><i className="legend-swatch" style={{ background: 'var(--warning)' }} />Residual threshold</span>
      </div>
    </figure>
  );
}

/* --------------------------------------------------------------------------
 * 5. Statistics Histogram + Summary Marker Plot
 * -------------------------------------------------------------------------- */
function StatisticsHistogramPlot({
  values,
  min,
  max,
  mean,
  median,
  popStddev,
}: {
  values: number[];
  min: number;
  max: number;
  mean: number;
  median: number;
  popStddev: number;
}) {
  const width = 520;
  const height = 225;
  const padL = 42;
  const padR = 18;
  const padT = 26;
  const padB = 32;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const binCount = max === min ? 1 : Math.min(18, Math.max(5, Math.ceil(Math.sqrt(values.length))));
  const bins = Array.from({ length: binCount }, () => 0);
  const span = max - min || 1;

  for (let i = 0; i < values.length; i++) {
    const v = values[i]!;
    if (max === min) {
      bins[0] = (bins[0] ?? 0) + 1;
    } else {
      const idx = Math.min(binCount - 1, Math.floor(((v - min) / span) * binCount));
      bins[idx] = (bins[idx] ?? 0) + 1;
    }
  }

  const maxCount = Math.max(1, ...bins);
  const loX = max === min ? min - 1 : min - span * 0.05;
  const hiX = max === min ? max + 1 : max + span * 0.05;
  const mapX = (x: number) => padL + ((x - loX) / (hiX - loX)) * plotW;
  const mapY = (c: number) => padT + plotH - (c / maxCount) * plotH;
  const ticksX = niceTicks(loX, hiX, 5);

  return (
    <figure className="math-plot-card">
      <div className="math-plot-header">
        <span className="math-plot-title">Distribution Histogram &amp; Summary Markers</span>
        <span className="muted small mono">
          μ = {mean.toPrecision(5)} · med = {median.toPrecision(5)} · σ = {popStddev.toPrecision(4)}
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="math-svg" role="img" aria-label="Statistics histogram">
        <rect x={padL} y={padT} width={plotW} height={plotH} fill="var(--bg-surface)" stroke="var(--border-color)" />
        {ticksX.map((t, idx) => {
          const px = mapX(t);
          if (px < padL || px > padL + plotW) return null;
          return (
            <g key={idx}>
              <line x1={px} y1={padT} x2={px} y2={padT + plotH} stroke="var(--border-color)" strokeDasharray="2 3" />
              <text x={px} y={padT + plotH + 14} textAnchor="middle" className="svg-tick">
                {formatTick(t)}
              </text>
            </g>
          );
        })}

        {/* +/- 1 sigma band */}
        {popStddev > 0 && (
          <rect
            x={Math.max(padL, mapX(mean - popStddev))}
            y={padT}
            width={Math.max(2, Math.min(padL + plotW, mapX(mean + popStddev)) - Math.max(padL, mapX(mean - popStddev)))}
            height={plotH}
            fill="rgba(20, 125, 134, 0.08)"
          />
        )}

        {/* Histogram bars */}
        {bins.map((count, i) => {
          const bStart = max === min ? min - 0.35 : min + (i / binCount) * span;
          const bEnd = max === min ? max + 0.35 : min + ((i + 1) / binCount) * span;
          const x1 = mapX(bStart);
          const x2 = mapX(bEnd);
          const py = mapY(count);
          return (
            <rect
              key={i}
              x={x1 + 1}
              y={py}
              width={Math.max(2, x2 - x1 - 2)}
              height={Math.max(0, padT + plotH - py)}
              fill="rgba(20, 125, 134, 0.35)"
              stroke="var(--accent)"
              strokeWidth="1"
              rx="2"
            />
          );
        })}

        {/* Mean & Median lines */}
        <line x1={mapX(mean)} y1={padT} x2={mapX(mean)} y2={padT + plotH} stroke="var(--danger)" strokeWidth="2" />
        <line
          x1={mapX(median)}
          y1={padT}
          x2={mapX(median)}
          y2={padT + plotH}
          stroke="var(--warning)"
          strokeWidth="2"
          strokeDasharray="4 3"
        />
        <text x={padL - 6} y={padT + 8} textAnchor="end" className="svg-tick">
          {maxCount}
        </text>
        <text x={padL - 6} y={padT + plotH} textAnchor="end" className="svg-tick">
          0
        </text>
      </svg>
      <div className="math-plot-legend">
        <span><i className="legend-swatch" style={{ background: 'var(--accent)' }} />Frequency bins</span>
        <span><i className="legend-swatch" style={{ background: 'var(--danger)' }} />Mean (μ)</span>
        <span><i className="legend-swatch" style={{ background: 'var(--warning)' }} />Median</span>
        {popStddev > 0 && <span><i className="legend-swatch" style={{ background: 'rgba(20,125,134,0.22)' }} />μ ± 1σ band</span>}
      </div>
    </figure>
  );
}
