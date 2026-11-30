import { useMemo, useState } from 'react';
import { Copy, FolderPlus, GitCompare, Pencil, Trash2 } from 'lucide-react';
import {
  Experiment,
  OPERATIONS_CATALOG,
  OperationId,
  RunRecord,
} from '../../schemas/types';
import { StatusBadge } from '../../components/StatusBadge';
import { ConfirmDialog } from '../../components/ConfirmDialog';

interface ExperimentsScreenProps {
  experiments: Experiment[];
  runs: RunRecord[];
  onCreateExperiment: (title: string, description: string, operationId: OperationId) => Promise<void>;
  onRenameExperiment: (id: string, title: string, description: string) => Promise<void>;
  onDuplicateExperiment: (exp: Experiment) => Promise<void>;
  onDeleteExperiment: (id: string) => Promise<void>;
  onOpenRun: (run: RunRecord) => void;
}

export function ExperimentsScreen({
  experiments,
  runs,
  onCreateExperiment,
  onRenameExperiment,
  onDuplicateExperiment,
  onDeleteExperiment,
  onOpenRun,
}: ExperimentsScreenProps) {
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newOp, setNewOp] = useState<OperationId>('linear.solve');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Experiment | null>(null);

  const [runAId, setRunAId] = useState<string>(runs[0]?.run.id ?? '');
  const [runBId, setRunBId] = useState<string>(runs[1]?.run.id ?? runs[0]?.run.id ?? '');

  const runA = useMemo(() => runs.find((r) => r.run.id === runAId) ?? runs[0] ?? null, [runs, runAId]);
  const runB = useMemo(() => runs.find((r) => r.run.id === runBId) ?? runs[1] ?? runs[0] ?? null, [runs, runBId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    await onCreateExperiment(newTitle.trim(), newDesc.trim(), newOp);
    setNewTitle('');
    setNewDesc('');
  };

  const comparison = useMemo(() => {
    if (!runA || !runB) return null;
    if (runA.run.operationId !== runB.run.operationId) {
      return {
        compatible: false as const,
        reason: `Incompatible operation types: Run A is "${OPERATIONS_CATALOG[runA.run.operationId].label}" while Run B is "${OPERATIONS_CATALOG[runB.run.operationId].label}". Direct numerical output comparison is only available for runs with the same operation.`,
      };
    }

    const sameBuild =
      runA.run.engineBuildId === runB.run.engineBuildId &&
      runA.run.target === runB.run.target &&
      runA.run.engineVersion === runB.run.engineVersion;
    const sameInput = runA.integrity.inputFingerprint === runB.integrity.inputFingerprint;
    const metrics = computeOutputDiff(runA, runB);

    return {
      compatible: true as const,
      sameBuild,
      sameInput,
      metrics,
    };
  }, [runA, runB]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h1 className="section-title">Experiments</h1>
            <p className="muted small" style={{ margin: '4px 0 0 0' }}>
              Group related computations and compare two saved runs side by side without overwriting either record.
            </p>
          </div>
        </div>

        <form onSubmit={handleCreate} className="panel-secondary" style={{ marginBottom: '16px' }}>
          <div style={{ fontWeight: 600, fontSize: '13px', marginBottom: '10px' }}>
            Create Experiment
          </div>
          <div className="workbench-toolbar">
            <div className="field" style={{ flex: '1 1 200px' }}>
              <label htmlFor="exp-new-title" className="field-label">
                Title
              </label>
              <input
                id="exp-new-title"
                type="text"
                className="input"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Ill-Conditioned Matrix Sensitivity"
              />
            </div>
            <div className="field" style={{ flex: '1 1 220px' }}>
              <label htmlFor="exp-new-op" className="field-label">
                Primary Operation
              </label>
              <select
                id="exp-new-op"
                className="select"
                value={newOp}
                onChange={(e) => setNewOp(e.target.value as OperationId)}
              >
                {Object.values(OPERATIONS_CATALOG).map((op) => (
                  <option key={op.id} value={op.id}>
                    {op.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field" style={{ flex: '2 1 260px' }}>
              <label htmlFor="exp-new-desc" className="field-label">
                Description (optional)
              </label>
              <input
                id="exp-new-desc"
                type="text"
                className="input"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Purpose or hypothesis"
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={!newTitle.trim()}>
              <FolderPlus size={15} aria-hidden="true" />
              <span>Create</span>
            </button>
          </div>
        </form>

        {experiments.length === 0 ? (
          <div className="panel-secondary" style={{ textAlign: 'center', padding: '24px' }}>
            <p style={{ margin: '0 0 4px 0', fontWeight: 600 }}>No experiments created yet</p>
            <p className="muted small" style={{ margin: 0 }}>
              Create an experiment above to organize runs in the Workbench.
            </p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Operation</th>
                  <th>Runs</th>
                  <th>Updated (UTC)</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {experiments.map((exp) => {
                  const count = runs.filter((r) => r.run.experimentId === exp.id).length;
                  const isEditing = editingId === exp.id;
                  return (
                    <tr key={exp.id}>
                      <td>
                        {isEditing ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <input
                              type="text"
                              className="input"
                              aria-label="Edit experiment title"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                            />
                            <input
                              type="text"
                              className="input"
                              aria-label="Edit experiment description"
                              value={editDesc}
                              onChange={(e) => setEditDesc(e.target.value)}
                            />
                          </div>
                        ) : (
                          <>
                            <div style={{ fontWeight: 600 }}>{exp.title}</div>
                            {exp.description && <div className="muted small">{exp.description}</div>}
                          </>
                        )}
                      </td>
                      <td>{OPERATIONS_CATALOG[exp.operationId].shortLabel}</td>
                      <td className="mono">{count}</td>
                      <td className="mono small">{exp.updatedAt}</td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                onClick={async () => {
                                  if (editTitle.trim()) {
                                    await onRenameExperiment(exp.id, editTitle.trim(), editDesc.trim());
                                    setEditingId(null);
                                  }
                                }}
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => setEditingId(null)}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => {
                                  setEditingId(exp.id);
                                  setEditTitle(exp.title);
                                  setEditDesc(exp.description);
                                }}
                              >
                                <Pencil size={13} aria-hidden="true" />
                                <span>Rename</span>
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => onDuplicateExperiment(exp)}
                              >
                                <Copy size={13} aria-hidden="true" />
                                <span>Duplicate</span>
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-danger"
                                onClick={() => setDeleteTarget(exp)}
                              >
                                <Trash2 size={13} aria-hidden="true" />
                                <span>Delete</span>
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Run Comparison */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <GitCompare size={16} aria-hidden="true" />
              <span>Run Comparison</span>
            </h2>
            <p className="muted small" style={{ margin: '4px 0 0 0' }}>
              Compare inputs, engine builds, outputs (absolute &amp; relative differences), and verification states.
            </p>
          </div>
        </div>

        {runs.length < 2 ? (
          <div className="panel-secondary" style={{ padding: '20px', textAlign: 'center' }}>
            <p className="muted" style={{ margin: 0 }}>
              At least two saved runs are needed to compare results. Run computations in the Workbench first.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="cmp-run-a" className="field-label">
                  Run A (Baseline)
                </label>
                <select
                  id="cmp-run-a"
                  className="select"
                  value={runA?.run.id ?? ''}
                  onChange={(e) => setRunAId(e.target.value)}
                >
                  {runs.map((r) => (
                    <option key={r.run.id} value={r.run.id}>
                      {r.run.name} ({OPERATIONS_CATALOG[r.run.operationId].shortLabel} · {r.run.createdAt.slice(0, 19)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="cmp-run-b" className="field-label">
                  Run B (Comparison)
                </label>
                <select
                  id="cmp-run-b"
                  className="select"
                  value={runB?.run.id ?? ''}
                  onChange={(e) => setRunBId(e.target.value)}
                >
                  {runs.map((r) => (
                    <option key={r.run.id} value={r.run.id}>
                      {r.run.name} ({OPERATIONS_CATALOG[r.run.operationId].shortLabel} · {r.run.createdAt.slice(0, 19)})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {comparison && !comparison.compatible && (
              <div className="warning-banner" role="alert">
                <span>{comparison.reason}</span>
              </div>
            )}

            {comparison && comparison.compatible && runA && runB && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {!comparison.sameBuild && (
                  <div className="warning-banner">
                    <span>
                      Comparison uses different engine builds ({runA.run.engineBuildId} / {runA.run.target} vs{' '}
                      {runB.run.engineBuildId} / {runB.run.target}). Absolute and relative differences are
                      reported below rather than assuming bit-for-bit identity.
                    </span>
                  </div>
                )}

                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Dimension</th>
                        <th>Run A: {runA.run.name}</th>
                        <th>Run B: {runB.run.name}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td style={{ fontWeight: 600 }}>Verification State</td>
                        <td>
                          <StatusBadge state={runA.verification.state} />
                        </td>
                        <td>
                          <StatusBadge state={runB.verification.state} />
                        </td>
                      </tr>
                      <tr>
                        <td style={{ fontWeight: 600 }}>Algorithm</td>
                        <td className="mono small">
                          {runA.run.algorithmId} v{runA.run.algorithmVersion}
                        </td>
                        <td className="mono small">
                          {runB.run.algorithmId} v{runB.run.algorithmVersion}
                        </td>
                      </tr>
                      <tr>
                        <td style={{ fontWeight: 600 }}>Engine Build</td>
                        <td className="mono small">
                          {runA.run.engineBuildId} ({runA.run.target})
                        </td>
                        <td className="mono small">
                          {runB.run.engineBuildId} ({runB.run.target})
                        </td>
                      </tr>
                      <tr>
                        <td style={{ fontWeight: 600 }}>Input Fingerprint</td>
                        <td className="mono small">{runA.integrity.inputFingerprint.slice(0, 16)}…</td>
                        <td className="mono small">
                          {runB.integrity.inputFingerprint.slice(0, 16)}…{' '}
                          <span className="muted">
                            ({comparison.sameInput ? 'Identical inputs' : 'Inputs differ'})
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {comparison.metrics.length > 0 && (
                  <div className="table-scroll">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Output Metric / Element</th>
                          <th>Run A Value</th>
                          <th>Run B Value</th>
                          <th>Absolute Diff |A - B|</th>
                          <th>Relative Diff</th>
                        </tr>
                      </thead>
                      <tbody>
                        {comparison.metrics.map((m, idx) => (
                          <tr key={idx}>
                            <td className="mono small">{m.label}</td>
                            <td className="mono small">{m.valA}</td>
                            <td className="mono small">{m.valB}</td>
                            <td className="mono small">{m.absDiff}</td>
                            <td className="mono small">{m.relDiff}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button type="button" className="btn btn-sm" onClick={() => onOpenRun(runA)}>
                    Open Run A in Workbench
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => onOpenRun(runB)}>
                    Open Run B in Workbench
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Experiment"
        message={
          deleteTarget
            ? `Delete experiment "${deleteTarget.title}"? Saved runs assigned to this experiment will remain in Run History.`
            : ''
        }
        confirmLabel="Delete Experiment"
        onConfirm={async () => {
          if (deleteTarget) {
            await onDeleteExperiment(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

interface DiffMetricRow {
  label: string;
  valA: string;
  valB: string;
  absDiff: string;
  relDiff: string;
}

function diffPair(label: string, a: number | null, b: number | null): DiffMetricRow {
  if (a === null || b === null) {
    return {
      label,
      valA: a === null ? 'undefined' : a.toPrecision(12),
      valB: b === null ? 'undefined' : b.toPrecision(12),
      absDiff: 'N/A',
      relDiff: 'N/A',
    };
  }
  const abs = Math.abs(a - b);
  const denom = Math.max(Math.abs(a), Math.abs(b));
  const rel = denom > 0 ? (abs / denom).toExponential(4) : abs === 0 ? '0' : 'N/A';
  return {
    label,
    valA: a.toPrecision(12),
    valB: b.toPrecision(12),
    absDiff: abs.toExponential(4),
    relDiff: rel,
  };
}

function computeOutputDiff(runA: RunRecord, runB: RunRecord): DiffMetricRow[] {
  const a = runA.result;
  const b = runB.result;
  if (a.kind === 'scalar' && b.kind === 'scalar') {
    return [diffPair('Scalar output', a.value, b.value)];
  }
  if (a.kind === 'vector' && b.kind === 'vector') {
    const len = Math.min(a.values.length, b.values.length, 50);
    const rows: DiffMetricRow[] = [];
    if (a.values.length !== b.values.length) {
      rows.push({
        label: 'Vector length',
        valA: String(a.values.length),
        valB: String(b.values.length),
        absDiff: String(Math.abs(a.values.length - b.values.length)),
        relDiff: 'Length differs',
      });
    }
    for (let i = 0; i < len; i++) {
      rows.push(diffPair(`v[${i + 1}]`, a.values[i] ?? 0, b.values[i] ?? 0));
    }
    return rows;
  }
  if (a.kind === 'matrix' && b.kind === 'matrix') {
    const rows: DiffMetricRow[] = [];
    if (a.rows !== b.rows || a.cols !== b.cols) {
      rows.push({
        label: 'Dimensions',
        valA: `${a.rows}×${a.cols}`,
        valB: `${b.rows}×${b.cols}`,
        absDiff: 'Shape differs',
        relDiff: 'Shape differs',
      });
      return rows;
    }
    const maxElems = Math.min(a.values.length, 64);
    for (let i = 0; i < maxElems; i++) {
      const r = Math.floor(i / a.cols) + 1;
      const c = (i % a.cols) + 1;
      rows.push(diffPair(`M[${r},${c}]`, a.values[i] ?? 0, b.values[i] ?? 0));
    }
    return rows;
  }
  if (a.kind === 'linear-solution' && b.kind === 'linear-solution') {
    const rows: DiffMetricRow[] = [];
    if (a.x.length !== b.x.length) {
      rows.push({
        label: 'System dimension',
        valA: String(a.x.length),
        valB: String(b.x.length),
        absDiff: 'Dimension differs',
        relDiff: 'Dimension differs',
      });
      return rows;
    }
    for (let i = 0; i < Math.min(a.x.length, 50); i++) {
      rows.push(diffPair(`x[${i + 1}]`, a.x[i] ?? 0, b.x[i] ?? 0));
    }
    const rA = runA.verification.linearEvidence?.normRInf ?? null;
    const rB = runB.verification.linearEvidence?.normRInf ?? null;
    rows.push(diffPair('||r||∞', rA, rB));
    return rows;
  }
  if (a.kind === 'statistics' && b.kind === 'statistics') {
    return [
      diffPair('count', a.count, b.count),
      diffPair('min', a.min, b.min),
      diffPair('max', a.max, b.max),
      diffPair('mean', a.mean, b.mean),
      diffPair('median', a.median, b.median),
      diffPair('popVariance', a.popVariance, b.popVariance),
      diffPair('popStddev', a.popStddev, b.popStddev),
      diffPair('sampleVariance', a.sampleVariance, b.sampleVariance),
      diffPair('sampleStddev', a.sampleStddev, b.sampleStddev),
    ];
  }
  return [];
}
