import { useState } from 'react';
import { Download, RotateCcw, Trash2 } from 'lucide-react';
import {
  APP_VERSION,
  DEFAULT_DISPLAY_SETTINGS,
  DEFAULT_LINEAR_TOLERANCES,
  DisplaySettings,
  EngineInfo,
  NumberFormatMode,
  RunRecord,
} from '../../schemas/types';
import { parseStrictFiniteNumber } from '../../schemas/csvParser';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { downloadTextFile } from '../../components/download';

interface SettingsScreenProps {
  settings: DisplaySettings;
  engineInfo: EngineInfo;
  runs: RunRecord[];
  onSaveSettings: (next: DisplaySettings) => Promise<void>;
  onClearAllLocalData: () => Promise<void>;
}

export function SettingsScreen({
  settings,
  engineInfo,
  runs,
  onSaveSettings,
  onClearAllLocalData,
}: SettingsScreenProps) {
  const [absPivot, setAbsPivot] = useState(String(settings.defaultTolerances.absPivotTol));
  const [relPivot, setRelPivot] = useState(String(settings.defaultTolerances.relPivotTol));
  const [absRes, setAbsRes] = useState(String(settings.defaultTolerances.absResTol));
  const [relRes, setRelRes] = useState(String(settings.defaultTolerances.relResTol));
  const [tolError, setTolError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const handleSaveTolerances = async () => {
    const entries: Array<[string, string]> = [
      ['Absolute pivot tolerance', absPivot],
      ['Relative pivot threshold', relPivot],
      ['Absolute residual tolerance', absRes],
      ['Relative residual tolerance', relRes],
    ];
    const values: number[] = [];
    for (const [label, raw] of entries) {
      const parsed = parseStrictFiniteNumber(raw);
      if (!parsed.ok) {
        setTolError(`${label}: ${parsed.reason}.`);
        return;
      }
      if (parsed.value < 0) {
        setTolError(`${label} must be >= 0.`);
        return;
      }
      values.push(parsed.value);
    }
    setTolError(null);
    await onSaveSettings({
      ...settings,
      defaultTolerances: {
        absPivotTol: values[0]!,
        relPivotTol: values[1]!,
        absResTol: values[2]!,
        relResTol: values[3]!,
      },
    });
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 1800);
  };

  const handleRestoreToleranceDefaults = async () => {
    setAbsPivot(String(DEFAULT_LINEAR_TOLERANCES.absPivotTol));
    setRelPivot(String(DEFAULT_LINEAR_TOLERANCES.relPivotTol));
    setAbsRes(String(DEFAULT_LINEAR_TOLERANCES.absResTol));
    setRelRes(String(DEFAULT_LINEAR_TOLERANCES.relResTol));
    setTolError(null);
    await onSaveSettings({
      ...settings,
      defaultTolerances: { ...DEFAULT_LINEAR_TOLERANCES },
    });
  };

  const handleExportAllRuns = () => {
    const payload = {
      format: 'proofmath-local-archive',
      schemaVersion: '1.0',
      exportedAt: new Date().toISOString(),
      runCount: runs.length,
      runs,
    };
    downloadTextFile(
      `proofmath-all-runs-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h1 className="section-title">Settings</h1>
            <p className="muted small" style={{ margin: '4px 0 0 0' }}>
              Configure appearance, presentation-only number formatting, default tolerances, and local storage.
            </p>
          </div>
        </div>

        <div className="grid-2">
          <div className="panel-secondary" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <h2 className="panel-title">Appearance &amp; Display</h2>

            <div className="field">
              <label htmlFor="set-theme" className="field-label">
                Theme
              </label>
              <select
                id="set-theme"
                className="select"
                value={settings.theme}
                onChange={(e) =>
                  onSaveSettings({
                    ...settings,
                    theme: e.target.value as DisplaySettings['theme'],
                  })
                }
              >
                <option value="system">System preference</option>
                <option value="light">Light (Scientific Paper)</option>
                <option value="dark">Dark (Instrument Console)</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="set-num-mode" className="field-label">
                Number Formatting Mode (presentation only)
              </label>
              <select
                id="set-num-mode"
                className="select"
                value={settings.numberMode}
                onChange={(e) =>
                  onSaveSettings({
                    ...settings,
                    numberMode: e.target.value as NumberFormatMode,
                  })
                }
              >
                <option value="significant">Significant digits</option>
                <option value="decimal">Fixed decimal places</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="set-precision" className="field-label">
                Display Precision ({settings.precision})
              </label>
              <input
                id="set-precision"
                type="range"
                min={1}
                max={17}
                value={settings.precision}
                onChange={(e) =>
                  onSaveSettings({
                    ...settings,
                    precision: Number(e.target.value),
                  })
                }
              />
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={settings.scientificNotation}
                onChange={(e) =>
                  onSaveSettings({ ...settings, scientificNotation: e.target.checked })
                }
              />
              <span className="small">Use scientific notation</span>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={settings.defaultCsvHasHeader}
                onChange={(e) =>
                  onSaveSettings({ ...settings, defaultCsvHasHeader: e.target.checked })
                }
              />
              <span className="small">CSV imports have a header row by default</span>
            </label>
          </div>

          <div className="panel-secondary" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 className="panel-title">Default Linear Solver Tolerances</h2>
              <button type="button" className="btn btn-sm" onClick={handleRestoreToleranceDefaults}>
                <RotateCcw size={13} aria-hidden="true" />
                <span>Restore defaults</span>
              </button>
            </div>
            <p className="muted small" style={{ margin: 0 }}>
              Configurable numerical settings used for new linear-system computations.
            </p>

            <div className="grid-2">
              <div className="field">
                <label htmlFor="set-abs-piv" className="field-label">
                  Absolute pivot tolerance
                </label>
                <input
                  id="set-abs-piv"
                  type="text"
                  className="input mono"
                  value={absPivot}
                  onChange={(e) => setAbsPivot(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="set-rel-piv" className="field-label">
                  Relative pivot threshold
                </label>
                <input
                  id="set-rel-piv"
                  type="text"
                  className="input mono"
                  value={relPivot}
                  onChange={(e) => setRelPivot(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="set-abs-res" className="field-label">
                  Absolute residual tolerance
                </label>
                <input
                  id="set-abs-res"
                  type="text"
                  className="input mono"
                  value={absRes}
                  onChange={(e) => setAbsRes(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="set-rel-res" className="field-label">
                  Relative residual tolerance
                </label>
                <input
                  id="set-rel-res"
                  type="text"
                  className="input mono"
                  value={relRes}
                  onChange={(e) => setRelRes(e.target.value)}
                />
              </div>
            </div>

            {tolError && (
              <div className="error-banner" role="alert">
                <span>{tolError}</span>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveTolerances}>
                Save Default Tolerances
              </button>
              {savedBanner && <span className="small muted">Saved.</span>}
            </div>
          </div>
        </div>
      </section>

      <div className="grid-2">
        <section className="panel">
          <h2 className="panel-title" style={{ marginBottom: '8px' }}>
            Local Data Management
          </h2>
          <p className="muted small" style={{ margin: '0 0 14px 0' }}>
            Currently storing <strong className="mono">{runs.length}</strong> run record(s) in browser
            IndexedDB. Export a backup before clearing local browser storage.
          </p>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn"
              disabled={runs.length === 0}
              onClick={handleExportAllRuns}
            >
              <Download size={15} aria-hidden="true" />
              <span>Export All Local Runs</span>
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => setConfirmClearOpen(true)}
            >
              <Trash2 size={15} aria-hidden="true" />
              <span>Clear Local History</span>
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => onSaveSettings({ ...DEFAULT_DISPLAY_SETTINGS })}
            >
              Reset All Display Settings
            </button>
          </div>
        </section>

        <section className="panel">
          <h2 className="panel-title" style={{ marginBottom: '10px' }}>
            About PROOFMATH
          </h2>
          <div className="kv-grid">
            <div className="kv-box">
              <div className="kv-label">Application Version</div>
              <div className="kv-value">{APP_VERSION}</div>
            </div>
            <div className="kv-box">
              <div className="kv-label">C17 Engine Version</div>
              <div className="kv-value">{engineInfo.engineVersion}</div>
            </div>
            <div className="kv-box">
              <div className="kv-label">Engine Build ID</div>
              <div className="kv-value small">{engineInfo.engineBuildId}</div>
            </div>
            <div className="kv-box">
              <div className="kv-label">License</div>
              <div className="kv-value">MIT</div>
            </div>
          </div>
          <p className="muted small" style={{ margin: '12px 0 0 0' }}>
            Core numerical engine: ISO C17 compiled to WebAssembly via Emscripten without unsafe
            fast-math transformations. Frontend stack: React 18, TypeScript, Vite, Web Workers,
            IndexedDB, and Web Crypto SHA-256.
          </p>
        </section>
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear All Local History"
        message="Remove all saved runs and experiments from this browser's IndexedDB? Exported .proofmath.json files on your filesystem will not be removed."
        confirmLabel="Clear Local Data"
        onConfirm={async () => {
          await onClearAllLocalData();
          setConfirmClearOpen(false);
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
}
