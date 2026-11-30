import { ChangeEvent, useMemo, useState } from 'react';
import { Copy, Download, ExternalLink, Search, Trash2, Upload } from 'lucide-react';
import {
  OPERATIONS_CATALOG,
  OperationId,
  RunRecord,
  VerificationState,
} from '../../schemas/types';
import { ImportValidationResult, validateAndVerifyImportedRunRecord } from '../../schemas/runRecord';
import { isWebCryptoAvailable } from '../../schemas/jcs';
import { StatusBadge } from '../../components/StatusBadge';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { downloadTextFile, sanitizeFilename } from '../../components/download';

interface HistoryScreenProps {
  runs: RunRecord[];
  onOpenRun: (run: RunRecord) => void;
  onDuplicateRun: (run: RunRecord) => Promise<void>;
  onDeleteRun: (runId: string) => Promise<void>;
  onImportRecord: (record: RunRecord) => Promise<void>;
}

export function HistoryScreen({
  runs,
  onOpenRun,
  onDuplicateRun,
  onDeleteRun,
  onImportRecord,
}: HistoryScreenProps) {
  const [search, setSearch] = useState('');
  const [opFilter, setOpFilter] = useState<'ALL' | OperationId>('ALL');
  const [stateFilter, setStateFilter] = useState<'ALL' | VerificationState>('ALL');
  const [dateFilter, setDateFilter] = useState<'ALL' | '24H' | '7D' | '30D'>('ALL');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [deleteTarget, setDeleteTarget] = useState<RunRecord | null>(null);
  const [importStatus, setImportStatus] = useState<ImportValidationResult | null>(null);

  const webCryptoOk = isWebCryptoAvailable();

  const filteredRuns = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();
    const cutoffMs =
      dateFilter === '24H'
        ? 86400_000
        : dateFilter === '7D'
          ? 7 * 86400_000
          : dateFilter === '30D'
            ? 30 * 86400_000
            : null;

    const list = runs.filter((r) => {
      if (opFilter !== 'ALL' && r.run.operationId !== opFilter) return false;
      if (stateFilter !== 'ALL' && r.verification.state !== stateFilter) return false;
      if (cutoffMs !== null) {
        const ts = Date.parse(r.run.createdAt);
        if (Number.isFinite(ts) && now - ts > cutoffMs) return false;
      }
      if (q) {
        const hay = `${r.run.name} ${r.run.id} ${r.run.note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) =>
      sortOrder === 'newest'
        ? b.run.createdAt.localeCompare(a.run.createdAt)
        : a.run.createdAt.localeCompare(b.run.createdAt)
    );
    return list;
  }, [runs, search, opFilter, stateFilter, dateFilter, sortOrder]);

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const result = await validateAndVerifyImportedRunRecord(text);
    setImportStatus(result);
    if (result.schemaValid && result.integrityVerified && result.record) {
      await onImportRecord(result.record);
    }
    e.target.value = '';
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h1 className="section-title">Run History</h1>
            <p className="muted small" style={{ margin: '4px 0 0 0' }}>
              Search, filter, reopen, duplicate, export, or delete locally persisted computation records.
            </p>
          </div>
          <label
            className={`btn btn-primary ${!webCryptoOk ? 'disabled' : ''}`}
            style={!webCryptoOk ? { opacity: 0.5, pointerEvents: 'none' } : undefined}
          >
            <Upload size={15} aria-hidden="true" />
            <span>Import .proofmath.json</span>
            <input
              type="file"
              accept=".json,.proofmath.json,application/json"
              onChange={handleImportFile}
              disabled={!webCryptoOk}
              style={{ display: 'none' }}
            />
          </label>
        </div>

        {!webCryptoOk && (
          <div className="warning-banner" style={{ marginBottom: '14px' }}>
            <span>
              Web Crypto API is unavailable in this non-secure context. Importing and verifying{' '}
              <code>.proofmath.json</code> checksums is disabled.
            </span>
          </div>
        )}

        {importStatus && (
          <div
            className={importStatus.integrityVerified ? 'info-banner' : 'error-banner'}
            role="alert"
            style={{ marginBottom: '14px', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <div>
              {importStatus.integrityVerified && importStatus.record ? (
                <>
                  <strong>Imported &amp; Integrity Verified:</strong> {importStatus.record.run.name} (SHA-256{' '}
                  <code className="mono small">{importStatus.computedHash.slice(0, 12)}…</code>).
                </>
              ) : (
                <>
                  <strong>Integrity check failed:</strong> {importStatus.error}
                </>
              )}
            </div>
            <button type="button" className="btn btn-sm" onClick={() => setImportStatus(null)}>
              Dismiss
            </button>
          </div>
        )}

        {/* Filters */}
        <div className="workbench-toolbar" style={{ marginBottom: '16px' }}>
          <div className="field" style={{ flex: '2 1 220px' }}>
            <label htmlFor="hist-search" className="field-label">
              Search Name / ID / Note
            </label>
            <div style={{ position: 'relative' }}>
              <Search
                size={14}
                aria-hidden="true"
                style={{ position: 'absolute', left: '10px', top: '11px', color: 'var(--text-muted)' }}
              />
              <input
                id="hist-search"
                type="text"
                className="input"
                style={{ paddingLeft: '30px' }}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter runs..."
              />
            </div>
          </div>

          <div className="field" style={{ flex: '1 1 180px' }}>
            <label htmlFor="hist-op" className="field-label">
              Operation
            </label>
            <select
              id="hist-op"
              className="select"
              value={opFilter}
              onChange={(e) => setOpFilter(e.target.value as 'ALL' | OperationId)}
            >
              <option value="ALL">All operations</option>
              {Object.values(OPERATIONS_CATALOG).map((op) => (
                <option key={op.id} value={op.id}>
                  {op.shortLabel}
                </option>
              ))}
            </select>
          </div>

          <div className="field" style={{ flex: '1 1 150px' }}>
            <label htmlFor="hist-state" className="field-label">
              Verification
            </label>
            <select
              id="hist-state"
              className="select"
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value as 'ALL' | VerificationState)}
            >
              <option value="ALL">All states</option>
              <option value="VERIFIED">VERIFIED</option>
              <option value="WARNING">WARNING</option>
              <option value="FAILED">FAILED</option>
            </select>
          </div>

          <div className="field" style={{ flex: '1 1 140px' }}>
            <label htmlFor="hist-date" className="field-label">
              Date Range
            </label>
            <select
              id="hist-date"
              className="select"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as 'ALL' | '24H' | '7D' | '30D')}
            >
              <option value="ALL">All time</option>
              <option value="24H">Last 24 hours</option>
              <option value="7D">Last 7 days</option>
              <option value="30D">Last 30 days</option>
            </select>
          </div>

          <div className="field" style={{ flex: '0 1 130px' }}>
            <label htmlFor="hist-sort" className="field-label">
              Sort
            </label>
            <select
              id="hist-sort"
              className="select"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </div>
        </div>

        {filteredRuns.length === 0 ? (
          <div className="panel-secondary" style={{ textAlign: 'center', padding: '28px' }}>
            <p style={{ margin: '0 0 4px 0', fontWeight: 600 }}>No matching runs</p>
            <p className="muted small" style={{ margin: 0 }}>
              {runs.length === 0
                ? 'Run a calculation in the Workbench to populate your local history.'
                : 'Adjust your search query or filters.'}
            </p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Run Name &amp; ID</th>
                  <th>Operation</th>
                  <th>Status</th>
                  <th>Timestamp (UTC)</th>
                  <th>Engine Build</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRuns.map((rec) => (
                  <tr key={rec.run.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{rec.run.name}</div>
                      <div className="muted small mono">{rec.run.id}</div>
                      {rec.run.note && <div className="muted small">{rec.run.note}</div>}
                    </td>
                    <td>{OPERATIONS_CATALOG[rec.run.operationId].label}</td>
                    <td>
                      <StatusBadge state={rec.verification.state} />
                    </td>
                    <td className="mono small">{rec.run.createdAt}</td>
                    <td className="mono small">
                      {rec.run.engineBuildId} ({rec.run.target})
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-sm" onClick={() => onOpenRun(rec)}>
                          <ExternalLink size={13} aria-hidden="true" />
                          <span>Open</span>
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => onDuplicateRun(rec)}>
                          <Copy size={13} aria-hidden="true" />
                          <span>Duplicate</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={!webCryptoOk}
                          onClick={() =>
                            downloadTextFile(
                              `${sanitizeFilename(rec.run.name)}.proofmath.json`,
                              JSON.stringify(rec, null, 2),
                              'application/json'
                            )
                          }
                        >
                          <Download size={13} aria-hidden="true" />
                          <span>Export</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() => setDeleteTarget(rec)}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Run Record"
        message={
          deleteTarget
            ? `Delete "${deleteTarget.run.name}" from local IndexedDB history? Previously exported .proofmath.json files on disk are not affected.`
            : ''
        }
        confirmLabel="Delete Run"
        onConfirm={async () => {
          if (deleteTarget) {
            await onDeleteRun(deleteTarget.run.id);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
