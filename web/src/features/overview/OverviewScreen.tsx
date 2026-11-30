import {
  Activity,
  ArrowRight,
  Calculator,
  Cpu,
  Database,
  Grid3X3,
  Plus,
  Sigma,
  SlidersHorizontal,
} from 'lucide-react';
import {
  EngineInfo,
  OPERATIONS_CATALOG,
  OperationId,
  RunRecord,
} from '../../schemas/types';
import { StatusBadge } from '../../components/StatusBadge';

interface OverviewScreenProps {
  engineInfo: EngineInfo;
  runs: RunRecord[];
  onStartOperation: (operationId: OperationId) => void;
  onOpenRun: (run: RunRecord) => void;
  onNavigate: (tab: 'workbench' | 'experiments' | 'history' | 'verification' | 'settings') => void;
}

export function OverviewScreen({
  engineInfo,
  runs,
  onStartOperation,
  onOpenRun,
  onNavigate,
}: OverviewScreenProps) {
  const recentRuns = runs.slice(0, 6);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <section className="panel">
        <div className="panel-header" style={{ marginBottom: '12px' }}>
          <div>
            <h1 className="section-title" style={{ fontSize: '21px' }}>
              PROOFMATH Numerical Computation Workbench
            </h1>
            <p className="muted" style={{ margin: '6px 0 0 0', maxWidth: '72ch' }}>
              Compute vectors, matrices, linear systems, and dataset statistics using a verified ISO C17
              WebAssembly engine. Every run saves the exact method, tolerances, mathematical plot, and
              verification checks alongside the answer.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onStartOperation('linear.solve')}
          >
            <Plus size={16} aria-hidden="true" />
            <span>New computation</span>
          </button>
        </div>

        {/* Simple 3-step explanation */}
        <div className="workflow-strip" aria-label="How PROOFMATH works">
          <div className="workflow-step">
            <div className="workflow-step-num">Step 1 · Input</div>
            <div className="small">
              Enter vectors, edit matrix grids, or import a CSV column with instant validation.
            </div>
          </div>
          <div className="workflow-step">
            <div className="workflow-step-num">Step 2 · Compute &amp; Plot</div>
            <div className="small">
              The C17 WebAssembly engine calculates results in binary64 and renders a mathematical plot.
            </div>
          </div>
          <div className="workflow-step">
            <div className="workflow-step-num">Step 3 · Verify &amp; Export</div>
            <div className="small">
              Inspect residual checks, compare runs, or export a SHA-256 verified{' '}
              <code className="mono">.proofmath.json</code> file.
            </div>
          </div>
        </div>

        <div className="grid-4" style={{ marginTop: '16px' }}>
          <button
            type="button"
            className="panel-secondary quick-card"
            onClick={() => onStartOperation('vector.dot')}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                <Calculator size={16} aria-hidden="true" />
                <span>Vector Operations</span>
              </div>
              <p className="muted small" style={{ margin: '6px 0 0 0' }}>
                Add, subtract, compensated dot product, and Euclidean length with 2D &amp; component plots.
              </p>
            </div>
            <div className="small mono" style={{ color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span>e.g. [1,2,3] · [4,5,6] = 32</span>
              <ArrowRight size={12} aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            className="panel-secondary quick-card"
            onClick={() => onStartOperation('matrix.multiply')}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                <Grid3X3 size={16} aria-hidden="true" />
                <span>Matrix Operations</span>
              </div>
              <p className="muted small" style={{ margin: '6px 0 0 0' }}>
                Add, subtract, multiply, and transpose up to 128×128 with heatmaps &amp; 2×2 transform maps.
              </p>
            </div>
            <div className="small mono" style={{ color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span>e.g. C = A × B (up to 128×128)</span>
              <ArrowRight size={12} aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            className="panel-secondary quick-card"
            onClick={() => onStartOperation('linear.solve')}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                <SlidersHorizontal size={16} aria-hidden="true" />
                <span>Linear System Solver</span>
              </div>
              <p className="muted small" style={{ margin: '6px 0 0 0' }}>
                Solve Ax = b with partial pivoting, residual chart, and 2D line intersection plot.
              </p>
            </div>
            <div className="small mono" style={{ color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span>e.g. 2x + y = 5, x + 3y = 6</span>
              <ArrowRight size={12} aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            className="panel-secondary quick-card"
            onClick={() => onStartOperation('stats.describe')}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                <Sigma size={16} aria-hidden="true" />
                <span>Descriptive Statistics</span>
              </div>
              <p className="muted small" style={{ margin: '6px 0 0 0' }}>
                Welford mean/variance, median, histogram distribution, and CSV import up to 100k rows.
              </p>
            </div>
            <div className="small mono" style={{ color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span>e.g. mean, median, σ, s</span>
              <ArrowRight size={12} aria-hidden="true" />
            </div>
          </button>
        </div>
      </section>

      <div className="grid-2">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Cpu size={16} aria-hidden="true" />
                <span>C17 Numerical Engine Status</span>
              </h2>
              <p className="muted small" style={{ margin: '4px 0 0 0' }}>
                All numerical algorithms execute inside a dedicated Web Worker.
              </p>
            </div>
            <StatusBadge
              state={engineInfo.ready ? 'VERIFIED' : engineInfo.error ? 'FAILED' : 'WARNING'}
              labelOverride={engineInfo.ready ? 'ENGINE READY' : engineInfo.error ? 'ENGINE ERROR' : 'LOADING'}
            />
          </div>

          <div className="kv-grid">
            <div className="kv-box">
              <div className="kv-label">Engine Version</div>
              <div className="kv-value">{engineInfo.engineVersion}</div>
            </div>
            <div className="kv-box">
              <div className="kv-label">Build Identifier</div>
              <div className="kv-value">{engineInfo.engineBuildId}</div>
            </div>
            <div className="kv-box">
              <div className="kv-label">Execution Target</div>
              <div className="kv-value">{engineInfo.target}</div>
            </div>
            <div className="kv-box">
              <div className="kv-label">Binary64 Check</div>
              <div className="kv-value">
                {engineInfo.capabilities
                  ? engineInfo.capabilities.supported
                    ? `radix=${engineInfo.capabilities.radix}, ${engineInfo.capabilities.mantDig}-bit`
                    : 'Unsupported'
                  : 'Pending'}
              </div>
            </div>
          </div>

          {engineInfo.capabilities && (
            <p className="muted small mono" style={{ margin: '12px 0 0 0' }}>
              {engineInfo.capabilities.summary}
            </p>
          )}
          {engineInfo.error && (
            <div className="error-banner" style={{ marginTop: '12px' }}>
              <span>{engineInfo.error}</span>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Database size={16} aria-hidden="true" />
                <span>Local-First Privacy &amp; Storage</span>
              </h2>
            </div>
          </div>
          <p className="muted" style={{ margin: '0 0 12px 0' }}>
            Inputs, experiments, and run records stay in your browser&apos;s local IndexedDB database.
            PROOFMATH never sends computation data to any remote server.
          </p>
          <p className="muted small" style={{ margin: '0 0 12px 0' }}>
            Clearing browser site data deletes local history; export important runs as self-contained{' '}
            <code className="mono">.proofmath.json</code> records with RFC 8785 canonical SHA-256 checksums.
          </p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('verification')}>
              Verification &amp; Limits
            </button>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('settings')}>
              Manage Local Data
            </button>
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Activity size={16} aria-hidden="true" />
              <span>Recent Runs</span>
            </h2>
          </div>
          {runs.length > 0 && (
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('history')}>
              View all ({runs.length})
            </button>
          )}
        </div>

        {recentRuns.length === 0 ? (
          <div className="panel-secondary" style={{ textAlign: 'center', padding: '28px 16px' }}>
            <p style={{ margin: '0 0 6px 0', fontWeight: 600 }}>No saved computations yet</p>
            <p className="muted small" style={{ margin: '0 0 16px 0' }}>
              Run a vector, matrix, linear-system, or statistical calculation to record its inputs,
              parameters, and verification evidence.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onStartOperation('vector.dot')}
            >
              Start first computation
            </button>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Run Name</th>
                  <th>Operation</th>
                  <th>Status</th>
                  <th>Environment Timestamp (UTC)</th>
                  <th>Engine</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {recentRuns.map((rec) => (
                  <tr key={rec.run.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{rec.run.name}</div>
                      <div className="muted small mono">{rec.run.id.slice(0, 8)}</div>
                    </td>
                    <td>{OPERATIONS_CATALOG[rec.run.operationId].shortLabel}</td>
                    <td>
                      <StatusBadge state={rec.verification.state} />
                    </td>
                    <td className="mono small">{rec.run.createdAt}</td>
                    <td className="mono small">{rec.run.engineBuildId}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onOpenRun(rec)}
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
