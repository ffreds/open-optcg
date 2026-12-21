export interface GpuBuffer {
  destroy(): void;
  mapAsync(mode: number): Promise<void>;
  getMappedRange(): ArrayBuffer;
  unmap(): void;
}
export interface GpuPipeline {
  getBindGroupLayout(index: number): unknown;
}
export interface GpuPass {
  setPipeline(pipeline: GpuPipeline): void;
  setBindGroup(index: number, group: unknown): void;
  dispatchWorkgroups(x: number, y?: number): void;
  end(): void;
}
export interface GpuCommandEncoder {
  beginComputePass(): GpuPass;
  copyBufferToBuffer(
    source: GpuBuffer,
    sourceOffset: number,
    target: GpuBuffer,
    targetOffset: number,
    size: number,
  ): void;
  finish(): unknown;
}
export interface GpuDevice {
  createBuffer(descriptor: {
    size: number;
    usage: number;
    mappedAtCreation?: boolean;
  }): GpuBuffer;
  createShaderModule(descriptor: { code: string }): unknown;
  createComputePipeline(descriptor: {
    layout: "auto";
    compute: { module: unknown; entryPoint: string };
  }): GpuPipeline;
  createBindGroup(descriptor: {
    layout: unknown;
    entries: Array<{ binding: number; resource: { buffer: GpuBuffer } }>;
  }): unknown;
  createCommandEncoder(): GpuCommandEncoder;
  queue: {
    writeBuffer(buffer: GpuBuffer, offset: number, data: ArrayBufferView): void;
    submit(commands: unknown[]): void;
  };
}

const MAP_READ = 0x1;

interface GpuAdapter {
  readonly info?: { readonly isFallbackAdapter?: boolean };
  readonly isFallbackAdapter?: boolean;
  requestDevice(): Promise<GpuDevice>;
}
interface Gpu {
  requestAdapter(options?: {
    powerPreference?: "low-power" | "high-performance";
  }): Promise<GpuAdapter | null>;
}

// Empty queue.submit([]) loop forces Firefox to poll and settle mapAsync immediately instead of waiting ~100ms per readback.
export async function mapRead(
  device: GpuDevice,
  buffer: GpuBuffer,
): Promise<void> {
  let pending = true;
  const nudge = () => {
    if (!pending) return;
    device.queue.submit([]);
    setTimeout(nudge, 1);
  };
  setTimeout(nudge, 1);
  try {
    await buffer.mapAsync(MAP_READ);
  } finally {
    pending = false;
  }
}

// Reject software fallback adapters (e.g. SwiftShader); CPU shader emulation across workers is slower than CompactModel.score.
export async function requestGpuDevice(): Promise<GpuDevice | null> {
  const gpu = (globalThis.navigator as { gpu?: Gpu } | undefined)?.gpu;
  if (!gpu) return null;
  try {
    const adapter = await gpu.requestAdapter({
      powerPreference: "high-performance",
    });
    if (!adapter || isFallback(adapter)) return null;
    return await adapter.requestDevice();
  } catch {
    return null;
  }
}

function isFallback(adapter: GpuAdapter): boolean {
  return (
    (adapter.info?.isFallbackAdapter ?? adapter.isFallbackAdapter) === true
  );
}
