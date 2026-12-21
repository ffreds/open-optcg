export interface Tensor {
  data: Float32Array;
  shape: number[];
}

export interface MatmulBackend {
  matmul(
    a: Float32Array,
    m: number,
    key: string,
    w: Tensor,
    bias?: Float32Array,
  ): Float32Array | Promise<Float32Array>;
}

export class CpuMatmul implements MatmulBackend {
  matmul(
    a: Float32Array,
    m: number,
    _key: string,
    w: Tensor,
    bias?: Float32Array,
  ): Float32Array {
    const [k, n] = w.shape as [number, number];
    const b = w.data;
    const out = new Float32Array(m * n);
    for (let i = 0; i < m; i += 1) {
      const row = i * n;
      if (bias) out.set(bias, row);
      const ao = i * k;
      for (let p = 0; p < k; p += 1) {
        const av = a[ao + p]!;
        if (av === 0) continue;
        const bo = p * n;
        for (let j = 0; j < n; j += 1) out[row + j]! += av * b[bo + j]!;
      }
    }
    return out;
  }
}
