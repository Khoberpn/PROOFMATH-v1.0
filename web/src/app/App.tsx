import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Calculator,
  FlaskConical,
  History,
  LayoutDashboard,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import {
  DEFAULT_DISPLAY_SETTINGS,
  DisplaySettings,
  EngineInfo,
  Experiment,
  NormalizedInput,
  OPERATIONS_CATALOG,
  OperationId,
  RunParameters,
  RunRecord,
} from '../schemas/types';
import { buildRunRecord, generateUuid, recomputeRecordHashes } from '../schemas/runRecord';
import { isWebCryptoAvailable } from '../schemas/jcs';
import {
  clearAllExperiments,
  clearAllRuns,
  deleteExperiment,
  deleteRun,
  listExperiments,
  listRuns,
  loadSettings,
  saveExperiment,
  saveRun,
  saveSettings,
} from '../storage/indexedDb';
import { NumericalWorkerClient } from '../workers/workerClient';
import { EngineComputeOutput } from '../wasm/engineAdapter';
import { StatusBadge } from '../components/StatusBadge';
import { OverviewScreen } from '../features/overview/OverviewScreen';
import {
  WorkbenchDraft,
  WorkbenchScreen,
  createInitialDraft,
  draftFromRunRecord,
} from '../features/workbench/WorkbenchScreen';
import { ExperimentsScreen } from '../features/experiments/ExperimentsScreen';
import { HistoryScreen } from '../features/history/HistoryScreen';
import { VerificationScreen } from '../features/verification/VerificationScreen';
import { SettingsScreen } from '../features/settings/SettingsScreen';

export type NavTab =
  | 'overview'
  | 'workbench'
  | 'experiments'
  | 'history'
  | 'verification'
  | 'settings';

export interface EngineRunner {
  init: () => Promise<EngineInfo>;
  execute: (
    operationId: OperationId,
    input: NormalizedInput,
    parameters: RunParameters
  ) => Promise<{ info: EngineInfo; output: EngineComputeOutput }>;
  cancelAllAndReset: () => void;
  terminate: () => void;
}

interface AppProps {
  runnerFactory?: () => EngineRunner;
}

function resolveTheme(theme: DisplaySettings['theme']): 'light' | 'dark' {
  if (theme === 'light' || theme === 'dark') return theme;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function App({ runnerFactory }: AppProps) {
  const [navTab, setNavTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [engineInfo, setEngineInfo] = useState<EngineInfo>({
    ready: false,
    error: null,
    engineVersion: '1.0.0',
    engineBuildId: 'loading',
    target: 'wasm',
    capabilities: null,
  });

  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [settings, setSettings] = useState<DisplaySettings>(DEFAULT_DISPLAY_SETTINGS);
  const [draft, setDraft] = useState<WorkbenchDraft>(() =>
    createInitialDraft(
      'linear.solve',
      DEFAULT_DISPLAY_SETTINGS.defaultTolerances,
      DEFAULT_DISPLAY_SETTINGS.defaultCsvHasHeader
    )
  );
  const [activeRun, setActiveRun] = useState<RunRecord | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [workerError, setWorkerError] = useState<string | null>(null);

  const runnerRef = useRef<EngineRunner | null>(null);
  if (!runnerRef.current) {
    runnerRef.current = runnerFactory ? runnerFactory() : new NumericalWorkerClient();
  }

  // Apply theme attribute
  const effectiveTheme = useMemo(() => resolveTheme(settings.theme), [settings.theme]);
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', effectiveTheme);
  }, [effectiveTheme]);

  // Initial load: IndexedDB + non-blocking WASM worker initialization
  useEffect(() => {
    let mounted = true;
    const runner = runnerRef.current!;

    Promise.all([listRuns(), listExperiments(), loadSettings()])
      .then(([loadedRuns, loadedExps, loadedSettings]) => {
        if (!mounted) return;
        setRuns(loadedRuns);
        setExperiments(loadedExps);
        setSettings(loadedSettings);
        setDraft((prev) => ({
          ...prev,
          csvHasHeader: loadedSettings.defaultCsvHasHeader,
          tolerancesText: {
            absPivotTol: String(loadedSettings.defaultTolerances.absPivotTol),
            relPivotTol: String(loadedSettings.defaultTolerances.relPivotTol),
            absResTol: String(loadedSettings.defaultTolerances.absResTol),
            relResTol: String(loadedSettings.defaultTolerances.relResTol),
          },
        }));
      })
      .catch(() => {
        // IndexedDB may be unavailable in restricted contexts; app stays usable in memory
      });

    runner
      .init()
      .then((info) => {
        if (!mounted) return;
        setEngineInfo(info);
      })
      .catch((err) => {
        if (!mounted) return;
        setEngineInfo((prev) => ({
          ...prev,
          ready: false,
          error: err instanceof Error ? err.message : 'Failed to initialize WASM numerical engine.',
        }));
      });

    return () => {
      mounted = false;
    };
  }, []);

  const handleSaveSettings = useCallback(async (next: DisplaySettings) => {
    setSettings(next);
    try {
      await saveSettings(next);
    } catch {
      // ignore storage failure in memory mode
    }
  }, []);

  const handleCycleTheme = () => {
    const nextTheme: DisplaySettings['theme'] = effectiveTheme === 'light' ? 'dark' : 'light';
    void handleSaveSettings({ ...settings, theme: nextTheme });
  };

  const handleStartOperation = (opId: OperationId) => {
    setDraft(
      createInitialDraft(opId, settings.defaultTolerances, settings.defaultCsvHasHeader)
    );
    setActiveRun(null);
    setWorkerError(null);
    setNavTab('workbench');
    setMobileMenuOpen(false);
  };

  const handleOpenRun = (rec: RunRecord) => {
    setDraft(
      draftFromRunRecord(rec, settings.defaultTolerances, settings.defaultCsvHasHeader)
    );
    setActiveRun(rec);
    setWorkerError(null);
    setNavTab('workbench');
    setMobileMenuOpen(false);
  };

  const handleExecute = async (payload: {
    operationId: OperationId;
    runName: string;
    experimentId?: string;
    label?: string;
    unit?: string;
    input: NormalizedInput;
    parameters: RunParameters;
  }) => {
    setIsRunning(true);
    setWorkerError(null);
    try {
      const { info, output } = await runnerRef.current!.execute(
        payload.operationId,
        payload.input,
        payload.parameters
      );
      setEngineInfo(info);

      const fallbackResult =
        output.result ??
        (payload.operationId === 'vector.dot' || payload.operationId === 'vector.norm'
          ? { kind: 'scalar' as const, value: 0 }
          : payload.operationId.startsWith('vector.')
            ? { kind: 'vector' as const, values: [] }
            : payload.operationId.startsWith('matrix.')
              ? { kind: 'matrix' as const, rows: 0, cols: 0, values: [] }
              : payload.operationId === 'linear.solve'
                ? { kind: 'linear-solution' as const, x: [], residual: [] }
                : {
                    kind: 'statistics' as const,
                    count: 0,
                    min: 0,
                    max: 0,
                    mean: 0,
                    median: 0,
                    popVariance: 0,
                    popStddev: 0,
                    sampleVariance: null,
                    sampleStddev: null,
                    sampleDefined: false,
                  });

      const runtimeInfo = typeof navigator !== 'undefined' ? navigator.userAgent : 'browser';
      const record = await buildRunRecord({
        name: payload.runName,
        experimentId: payload.experimentId,
        engineVersion: info.engineVersion,
        engineBuildId: info.engineBuildId,
        target: info.target,
        runtimeInfo,
        operationId: payload.operationId,
        label: payload.label,
        unit: payload.unit,
        input: payload.input,
        parameters: payload.parameters,
        result: fallbackResult,
        verification: output.verification,
      });

      setActiveRun(record);
      setRuns((prev) => [record, ...prev]);
      try {
        await saveRun(record);
      } catch {
        // Non-fatal if IndexedDB unavailable
      }
    } catch (err) {
      setWorkerError(err instanceof Error ? err.message : 'Worker execution failed.');
    } finally {
      setIsRunning(false);
    }
  };

  const handleCancelRun = () => {
    runnerRef.current?.cancelAllAndReset();
    setIsRunning(false);
    setWorkerError('Computation cancelled by user. Reinitializing numerical worker...');
    runnerRef.current
      ?.init()
      .then((info) => {
        setEngineInfo(info);
        setWorkerError(null);
      })
      .catch((err) => {
        setWorkerError(err instanceof Error ? err.message : 'Failed to restart worker.');
      });
  };

  const handleUpdateRunNote = async (runId: string, note: string, name: string) => {
    const target = runs.find((r) => r.run.id === runId);
    if (!target) return;
    let updated: RunRecord = {
      ...target,
      run: {
        ...target.run,
        note,
        name: name.trim() || target.run.name,
      },
    };
    if (isWebCryptoAvailable()) {
      updated = await recomputeRecordHashes(updated);
    }
    setRuns((prev) => prev.map((r) => (r.run.id === runId ? updated : r)));
    if (activeRun?.run.id === runId) {
      setActiveRun(updated);
    }
    try {
      await saveRun(updated);
    } catch {
      // ignore
    }
  };

  const handleDuplicateRun = async (rec: RunRecord) => {
    let copy: RunRecord = {
      ...rec,
      run: {
        ...rec.run,
        id: generateUuid(),
        name: `${rec.run.name} (Copy)`,
        createdAt: new Date().toISOString(),
      },
    };
    if (isWebCryptoAvailable()) {
      copy = await recomputeRecordHashes(copy);
    }
    setRuns((prev) => [copy, ...prev]);
    try {
      await saveRun(copy);
    } catch {
      // ignore
    }
  };

  const handleDeleteRun = async (runId: string) => {
    setRuns((prev) => prev.filter((r) => r.run.id !== runId));
    if (activeRun?.run.id === runId) {
      setActiveRun(null);
    }
    try {
      await deleteRun(runId);
    } catch {
      // ignore
    }
  };

  const handleImportRecord = async (record: RunRecord) => {
    const existing = runs.some((r) => r.run.id === record.run.id);
    const toStore: RunRecord = existing
      ? {
          ...record,
          run: { ...record.run, id: generateUuid(), name: `${record.run.name} (Imported)` },
        }
      : record;
    const finalized = existing && isWebCryptoAvailable() ? await recomputeRecordHashes(toStore) : toStore;
    setRuns((prev) => [finalized, ...prev]);
    try {
      await saveRun(finalized);
    } catch {
      // ignore
    }
  };

  const handleCreateExperiment = async (
    title: string,
    description: string,
    operationId: OperationId
  ) => {
    const now = new Date().toISOString();
    const exp: Experiment = {
      id: generateUuid(),
      title,
      description,
      operationId,
      createdAt: now,
      updatedAt: now,
    };
    setExperiments((prev) => [exp, ...prev]);
    try {
      await saveExperiment(exp);
    } catch {
      // ignore
    }
  };

  const handleRenameExperiment = async (id: string, title: string, description: string) => {
    const existing = experiments.find((e) => e.id === id);
    if (!existing) return;
    const updated: Experiment = {
      ...existing,
      title,
      description,
      updatedAt: new Date().toISOString(),
    };
    setExperiments((prev) => prev.map((e) => (e.id === id ? updated : e)));
    try {
      await saveExperiment(updated);
    } catch {
      // ignore
    }
  };

  const handleDuplicateExperiment = async (exp: Experiment) => {
    const now = new Date().toISOString();
    const copy: Experiment = {
      ...exp,
      id: generateUuid(),
      title: `${exp.title} (Copy)`,
      createdAt: now,
      updatedAt: now,
    };
    setExperiments((prev) => [copy, ...prev]);
    try {
      await saveExperiment(copy);
    } catch {
      // ignore
    }
  };

  const handleDeleteExperiment = async (id: string) => {
    setExperiments((prev) => prev.filter((e) => e.id !== id));
    try {
      await deleteExperiment(id);
    } catch {
      // ignore
    }
  };

  const handleClearAllLocalData = async () => {
    setRuns([]);
    setExperiments([]);
    setActiveRun(null);
    try {
      await Promise.all([clearAllRuns(), clearAllExperiments()]);
    } catch {
      // ignore
    }
  };

  const navItems: Array<{ id: NavTab; label: string; icon: JSX.Element }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={16} aria-hidden="true" /> },
    { id: 'workbench', label: 'Workbench', icon: <Calculator size={16} aria-hidden="true" /> },
    { id: 'experiments', label: 'Experiments', icon: <FlaskConical size={16} aria-hidden="true" /> },
    { id: 'history', label: 'Run History', icon: <History size={16} aria-hidden="true" /> },
    { id: 'verification', label: 'Verification', icon: <ShieldCheck size={16} aria-hidden="true" /> },
    { id: 'settings', label: 'Settings', icon: <Settings size={16} aria-hidden="true" /> },
  ];

  const contextLabel =
    navTab === 'workbench'
      ? activeRun
        ? `Workbench / ${activeRun.run.name}`
        : `Workbench / ${OPERATIONS_CATALOG[draft.operationId].shortLabel}`
      : `Workspace / ${navItems.find((n) => n.id === navTab)?.label ?? 'Overview'}`;

  return (
    <div className="app-shell">
      {/* Top Bar */}
      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="btn btn-sm mobile-menu-btn"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((o) => !o)}
          >
            {mobileMenuOpen ? <X size={16} aria-hidden="true" /> : <Menu size={16} aria-hidden="true" />}
          </button>

          <div className="brand-mark">
            <span className="brand-icon" aria-hidden="true">
              <Activity size={16} />
            </span>
            <span>PROOFMATH</span>
          </div>

          <span className="topbar-divider" aria-hidden="true" />
          <span className="topbar-context">{contextLabel}</span>
        </div>

        <div className="topbar-right">
          <StatusBadge
            state={engineInfo.ready ? 'VERIFIED' : engineInfo.error ? 'FAILED' : 'WARNING'}
            labelOverride={
              engineInfo.ready ? 'Engine Ready' : engineInfo.error ? 'Engine Error' : 'Loading Engine'
            }
          />
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleCycleTheme}
            aria-label={`Switch to ${effectiveTheme === 'light' ? 'dark' : 'light'} theme`}
          >
            {effectiveTheme === 'light' ? (
              <Moon size={14} aria-hidden="true" />
            ) : (
              <Sun size={14} aria-hidden="true" />
            )}
            <span className="theme-label">{effectiveTheme === 'light' ? 'Dark' : 'Light'}</span>
          </button>
        </div>
      </header>

      <div className="shell-body">
        {/* Sidebar */}
        <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`} aria-label="Primary Navigation">
          <nav className="nav-list">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${navTab === item.id ? 'active' : ''}`}
                aria-current={navTab === item.id ? 'page' : undefined}
                onClick={() => {
                  setNavTab(item.id);
                  setMobileMenuOpen(false);
                }}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="sidebar-footer">
            <div className="mono">Engine v{engineInfo.engineVersion}</div>
            <div className="mono">{engineInfo.target} · binary64</div>
            <div>Local-first IndexedDB</div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="main-area">
          <div className="main-container">
            {navTab === 'overview' && (
              <OverviewScreen
                engineInfo={engineInfo}
                runs={runs}
                onStartOperation={handleStartOperation}
                onOpenRun={handleOpenRun}
                onNavigate={(tab) => setNavTab(tab)}
              />
            )}

            {navTab === 'workbench' && (
              <WorkbenchScreen
                draft={draft}
                onChangeDraft={setDraft}
                activeRun={activeRun}
                engineInfo={engineInfo}
                isRunning={isRunning}
                workerError={workerError}
                experiments={experiments}
                settings={settings}
                onUpdateSettings={handleSaveSettings}
                onExecute={handleExecute}
                onCancelRun={handleCancelRun}
                onUpdateRunNote={handleUpdateRunNote}
              />
            )}

            {navTab === 'experiments' && (
              <ExperimentsScreen
                experiments={experiments}
                runs={runs}
                onCreateExperiment={handleCreateExperiment}
                onRenameExperiment={handleRenameExperiment}
                onDuplicateExperiment={handleDuplicateExperiment}
                onDeleteExperiment={handleDeleteExperiment}
                onOpenRun={handleOpenRun}
              />
            )}

            {navTab === 'history' && (
              <HistoryScreen
                runs={runs}
                onOpenRun={handleOpenRun}
                onDuplicateRun={handleDuplicateRun}
                onDeleteRun={handleDeleteRun}
                onImportRecord={handleImportRecord}
              />
            )}

            {navTab === 'verification' && (
              <VerificationScreen
                latestRun={activeRun ?? runs[0] ?? null}
                onImportRecord={handleImportRecord}
                onOpenRun={handleOpenRun}
              />
            )}

            {navTab === 'settings' && (
              <SettingsScreen
                settings={settings}
                engineInfo={engineInfo}
                runs={runs}
                onSaveSettings={handleSaveSettings}
                onClearAllLocalData={handleClearAllLocalData}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
