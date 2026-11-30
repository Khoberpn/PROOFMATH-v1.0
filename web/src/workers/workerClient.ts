import { EngineComputeOutput } from '../wasm/engineAdapter';
import { EngineInfo, NormalizedInput, OperationId, RunParameters } from '../schemas/types';
import type { WorkerRequest, WorkerResponse } from './numerical.worker';

interface PendingTask {
  resolve: (value: WorkerResponse) => void;
  reject: (reason: Error) => void;
}

export class NumericalWorkerClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingTask>();

  private ensureWorker(): Worker {
    if (this.worker) {
      return this.worker;
    }
    const worker = new Worker(new URL('./numerical.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      const task = this.pending.get(msg.id);
      if (!task) return;
      this.pending.delete(msg.id);
      if (msg.type === 'error') {
        task.reject(new Error(msg.message));
      } else {
        task.resolve(msg);
      }
    };
    worker.onerror = (event: ErrorEvent) => {
      const message = event.message || 'Web Worker crashed unexpectedly.';
      for (const [, task] of this.pending) {
        task.reject(new Error(message));
      }
      this.pending.clear();
      this.terminate();
    };
    this.worker = worker;
    return worker;
  }

  private send(request: WorkerRequest): Promise<WorkerResponse> {
    const worker = this.ensureWorker();
    return new Promise((resolve, reject) => {
      this.pending.set(request.id, { resolve, reject });
      worker.postMessage(request);
    });
  }

  async init(): Promise<EngineInfo> {
    const id = this.nextId++;
    const resp = await this.send({ id, type: 'init' });
    if (resp.type !== 'init:ok') {
      throw new Error('Unexpected worker init response.');
    }
    return resp.info;
  }

  async execute(
    operationId: OperationId,
    input: NormalizedInput,
    parameters: RunParameters
  ): Promise<{ info: EngineInfo; output: EngineComputeOutput }> {
    const id = this.nextId++;
    const resp = await this.send({
      id,
      type: 'execute',
      operationId,
      input,
      parameters,
    });
    if (resp.type !== 'execute:ok') {
      throw new Error('Unexpected worker execute response.');
    }
    return { info: resp.info, output: resp.output };
  }

  cancelAllAndReset(): void {
    for (const [, task] of this.pending) {
      task.reject(new Error('Computation cancelled by user. Worker restarted in clean state.'));
    }
    this.pending.clear();
    this.terminate();
  }

  terminate(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}
