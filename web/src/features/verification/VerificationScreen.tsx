import { ChangeEvent, useState } from 'react';
import { ShieldCheck, Upload } from 'lucide-react';
import { RunRecord } from '../../schemas/types';
import { ImportValidationResult, validateAndVerifyImportedRunRecord } from '../../schemas/runRecord';
import { isWebCryptoAvailable } from '../../schemas/jcs';
import { StatusBadge } from '../../components/StatusBadge';

interface VerificationScreenProps {
  latestRun: RunRecord | null;
  onImportRecord: (record: RunRecord) => Promise<void>;
  onOpenRun: (record: RunRecord) => void;
}

export function VerificationScreen({
  latestRun,
  onImportRecord,
  onOpenRun,
}: VerificationScreenProps) {
  const [inspectText, setInspectText] = useState('');
  const [inspection, setInspection] = useState<ImportValidationResult | null>(null);
  const webCryptoOk = isWebCryptoAvailable();

  const runIntegrityCheck = async (raw: string) => {
    const res = await validateAndVerifyImportedRunRecord(raw);
    setInspection(res);
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setInspectText(text);
    await runIntegrityCheck(text);
    e.target.value = '';
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h1 className="section-title">Verification &amp; Integrity</h1>
            <p className="muted small" style={{ margin: '4px 0 0 0' }}>
              Understanding computational checks, numerical boundaries, and RFC 8785 record checksums.
            </p>
          </div>
        </div>

        <div className="grid-2">
          <div className="panel-secondary">
            <h2 className="panel-title" style={{ marginBottom: '10px' }}>
              Verification State Glossary
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                <StatusBadge state="VERIFIED" />
                <span className="small">
                  All applicable checks (input shape, binary64 finiteness, output bounds, and residual
                  threshold for linear systems) passed. Does not constitute a formal proof.
                </span>
              </div>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                <StatusBadge state="WARNING" />
                <span className="small">
                  A numerical result is available, but a limitation requires attention (e.g. near-singular
                  pivot, residual threshold not met, or sample variance undefined for n &lt; 2).
                </span>
              </div>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                <StatusBadge state="FAILED" />
                <span className="small">
                  No acceptable numerical result was produced (e.g. singular matrix, dimension mismatch,
                  overflow) or an imported record failed checksum verification.
                </span>
              </div>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                <StatusBadge state="NOT_APPLICABLE" />
                <span className="small">
                  A specific check (such as linear residual verification for vector addition) does not
                  apply to that operation.
                </span>
              </div>
            </div>
          </div>

          <div className="panel-secondary">
            <h2 className="panel-title" style={{ marginBottom: '10px' }}>
              Scope &amp; Honest Limitations
            </h2>
            <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <li className="small">
                <strong>Not a formal theorem prover:</strong> Checks validate floating-point invariants
                and residuals in IEEE 754 binary64 arithmetic.
              </li>
              <li className="small">
                <strong>Residual vs. forward error:</strong> For ill-conditioned linear systems, a small
                residual <code className="mono">||b - Ax||∞</code> and small backward error can coexist
                with a large forward error <code className="mono">||x - x_exact||</code>.
              </li>
              <li className="small">
                <strong>Checksum vs. digital signature:</strong> The SHA-256 checksum detects accidental
                corruption or tampering relative to the stored hash, but does not prove authorship,
                identity, or whether original measurement data was accurate.
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Latest Run Summary */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Latest Run Verification Report</h2>
            <p className="muted small" style={{ margin: '4px 0 0 0' }}>
              {latestRun
                ? `${latestRun.run.name} (${latestRun.run.operationId})`
                : 'No run has been executed in the current session or saved yet.'}
            </p>
          </div>
          {latestRun && <StatusBadge state={latestRun.verification.state} />}
        </div>

        {latestRun ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Check</th>
                    <th>Outcome</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {latestRun.verification.checks.map((chk, idx) => (
                    <tr key={idx}>
                      <td style={{ fontWeight: 600 }}>{chk.name}</td>
                      <td>
                        <StatusBadge state={chk.state} />
                      </td>
                      <td>{chk.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {latestRun.verification.linearEvidence && (
              <div className="kv-grid">
                <div className="kv-box">
                  <div className="kv-label">||r||∞</div>
                  <div className="kv-value small">
                    {latestRun.verification.linearEvidence.normRInf.toExponential(6)}
                  </div>
                </div>
                <div className="kv-box">
                  <div className="kv-label">Residual Threshold</div>
                  <div className="kv-value small">
                    {latestRun.verification.linearEvidence.residualThreshold.toExponential(6)}
                  </div>
                </div>
                <div className="kv-box">
                  <div className="kv-label">Backward Error</div>
                  <div className="kv-value small">
                    {latestRun.verification.linearEvidence.backwardErrorDefined &&
                    latestRun.verification.linearEvidence.backwardError !== null
                      ? latestRun.verification.linearEvidence.backwardError.toExponential(6)
                      : 'Undefined (scale term = 0)'}
                  </div>
                </div>
                <div className="kv-box">
                  <div className="kv-label">Near-Singular Warning</div>
                  <div className="kv-value small">
                    {latestRun.verification.linearEvidence.nearSingular ? 'Yes' : 'No'}
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="muted small" style={{ margin: 0 }}>
            Execute a computation in the Workbench to inspect its live verification checks here.
          </p>
        )}
      </section>

      {/* Exported Record Integrity Verifier */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldCheck size={16} aria-hidden="true" />
              <span>Exported Record Integrity Inspector (.proofmath.json)</span>
            </h2>
            <p className="muted small" style={{ margin: '4px 0 0 0' }}>
              Recompute the RFC 8785 JCS + SHA-256 package checksum and verify schema &amp; numeric finiteness.
            </p>
          </div>
          <label
            className="btn btn-primary"
            style={!webCryptoOk ? { opacity: 0.5, pointerEvents: 'none' } : undefined}
          >
            <Upload size={15} aria-hidden="true" />
            <span>Load .proofmath.json File</span>
            <input
              type="file"
              accept=".json,.proofmath.json,application/json"
              onChange={handleFileUpload}
              disabled={!webCryptoOk}
              style={{ display: 'none' }}
            />
          </label>
        </div>

        {!webCryptoOk && (
          <div className="warning-banner" style={{ marginBottom: '12px' }}>
            <span>
              Web Crypto API is unavailable in this context. Integrity inspection requires HTTPS or localhost.
            </span>
          </div>
        )}

        <div className="field" style={{ marginBottom: '12px' }}>
          <label htmlFor="ver-json-paste" className="field-label">
            Or Paste .proofmath.json Payload
          </label>
          <textarea
            id="ver-json-paste"
            rows={5}
            className="textarea"
            value={inspectText}
            onChange={(e) => setInspectText(e.target.value)}
            placeholder="Paste exported .proofmath.json contents to verify integrity..."
          />
        </div>

        <button
          type="button"
          className="btn"
          disabled={!webCryptoOk || !inspectText.trim()}
          onClick={() => runIntegrityCheck(inspectText)}
        >
          Verify Checksum &amp; Schema
        </button>

        {inspection && (
          <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div className={inspection.integrityVerified ? 'info-banner' : 'error-banner'} role="alert">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <StatusBadge
                  state={inspection.integrityVerified ? 'VERIFIED' : 'FAILED'}
                  labelOverride={inspection.integrityVerified ? 'INTEGRITY VERIFIED' : 'INTEGRITY CHECK FAILED'}
                />
                <span>
                  {inspection.integrityVerified
                    ? 'The RFC 8785 canonical SHA-256 checksum and input fingerprint match the exported record.'
                    : inspection.error ?? 'Integrity check failed.'}
                </span>
              </div>
            </div>

            {inspection.schemaValid && (
              <div className="kv-grid">
                <div className="kv-box">
                  <div className="kv-label">Expected Payload SHA-256</div>
                  <div className="kv-value small">{inspection.expectedHash}</div>
                </div>
                <div className="kv-box">
                  <div className="kv-label">Computed Payload SHA-256</div>
                  <div className="kv-value small">{inspection.computedHash}</div>
                </div>
                <div className="kv-box">
                  <div className="kv-label">Expected Input Fingerprint</div>
                  <div className="kv-value small">{inspection.expectedInputFingerprint}</div>
                </div>
                <div className="kv-box">
                  <div className="kv-label">Computed Input Fingerprint</div>
                  <div className="kv-value small">{inspection.computedInputFingerprint}</div>
                </div>
              </div>
            )}

            {inspection.schemaValid && inspection.record && (
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {inspection.integrityVerified && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={async () => {
                      await onImportRecord(inspection.record!);
                      onOpenRun(inspection.record!);
                    }}
                  >
                    Import &amp; Open in Workbench
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
