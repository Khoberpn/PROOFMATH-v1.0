import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
// @ts-expect-error node:fs available in Vitest
import fs from 'node:fs';
// @ts-expect-error node:path available in Vitest
import path from 'node:path';
// @ts-expect-error node:url available in Vitest
import { fileURLToPath } from 'node:url';
import { App, EngineRunner } from '../../src/app/App';
import { WasmEngineAdapter } from '../../src/wasm/engineAdapter';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const wasmPath = path.resolve(__dirname, '../../src/wasm/generated/proofmath_engine.wasm');
const wasmModuleArg = {
  locateFile: (p: string) => (p.endsWith('.wasm') ? wasmPath : p),
};

function createTestRunner(): EngineRunner {
  const adapter = new WasmEngineAdapter();
  return {
    init: () => adapter.init(wasmModuleArg),
    execute: async (operationId, input, parameters) => {
      const info = await adapter.init(wasmModuleArg);
      const output = adapter.execute(operationId, input, parameters);
      return { info, output };
    },
    cancelAllAndReset: () => {},
    terminate: () => {},
  };
}

describe('PROOFMATH End-to-End Frontend Flows', () => {
  it('renders empty Overview, runs linear solve in Workbench, saves to History, and switches theme', async () => {
    const user = userEvent.setup();
    render(<App runnerFactory={createTestRunner} />);

    await waitFor(() => {
      expect(screen.getByText('Engine Ready')).toBeInTheDocument();
    });

    expect(screen.getByText('No saved computations yet')).toBeInTheDocument();

    // Navigate to Workbench via Start first computation
    await user.click(screen.getByRole('button', { name: /Start first computation/i }));
    expect(screen.getByLabelText('Operation')).toBeInTheDocument();

    // Switch to linear solve and run default [2,1;1,3] x = [5,6]
    await user.selectOptions(screen.getByLabelText('Operation'), 'linear.solve');
    await user.type(screen.getByLabelText('Run Name'), 'E2E Linear Check');
    await user.click(screen.getByRole('button', { name: /Save & Run/i }));

    await waitFor(() => {
      expect(screen.getByText('E2E Linear Check')).toBeInTheDocument();
    });
    expect(screen.getByText('1.8')).toBeInTheDocument();
    expect(screen.getByText('1.4')).toBeInTheDocument();
    expect(screen.getByText('2×2 Linear Equation Intersection')).toBeInTheDocument();
    expect(screen.getByText(/Equation-by-Equation Residual/i)).toBeInTheDocument();

    // Inspect Verification tab for linear solve
    await user.click(screen.getByRole('tab', { name: 'Verification' }));
    expect(screen.getByText(/Linear-System Residual & Backward-Error Evidence/i)).toBeInTheDocument();

    // Switch back to Result tab, run Statistics, and confirm Histogram plot renders
    await user.click(screen.getByRole('tab', { name: 'Result' }));
    await user.selectOptions(screen.getByLabelText('Operation'), 'stats.describe');
    await user.clear(screen.getByLabelText('Run Name'));
    await user.type(screen.getByLabelText('Run Name'), 'E2E Stats Check');
    await user.click(screen.getByRole('button', { name: /Save & Run/i }));
    await waitFor(() => {
      expect(screen.getByText('Distribution Histogram & Summary Markers')).toBeInTheDocument();
    });

    // Verify Run History contains both saved runs
    await user.click(screen.getByRole('button', { name: /Run History/i }));
    expect(screen.getByText('E2E Linear Check')).toBeInTheDocument();
    expect(screen.getByText('E2E Stats Check')).toBeInTheDocument();

    // Toggle theme
    await user.click(screen.getByRole('button', { name: /Switch to dark theme/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });
});
