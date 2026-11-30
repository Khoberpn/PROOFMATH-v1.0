import { WasmEngineAdapter, EngineComputeOutput } from '../wasm/engineAdapter';
import { EngineInfo, NormalizedInput, OperationId, RunParameters } from '../schemas/types';

export type WorkerRequest =
  | { id: number; type: 'init' }
  | {
      id: number;
      type: 'execute';
      operationId: OperationId;
      input: NormalizedInput;
      parameters: RunParameters;
    };

export type WorkerResponse =
  | { id: number; type: 'init:ok'; info: EngineInfo }
  | { id: number; type: 'execute:ok'; info: EngineInfo; output: EngineComputeOutput }
  | { id: number; type: 'error'; message: string };

const adapter = new WasmEngineAdapter();

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  try {
    if (req.type === 'init') {
      const info = await adapter.init();
      const resp: WorkerResponse = { id: req.id, type: 'init:ok', info };
      self.postMessage(resp);
      return;
    }

    if (req.type === 'execute') {
      const info = await adapter.init();
      const output = adapter.execute(req.operationId, req.input, req.parameters);
      const resp: WorkerResponse = { id: req.id, type: 'execute:ok', info, output };
      self.postMessage(resp);
    }
  } catch (err) {
    const resp: WorkerResponse = {
      id: req.id,
      type: 'error',
      message: err instanceof Error ? err.message : 'Unexpected Web Worker execution error.',
    };
    self.postMessage(resp);
  }
};
