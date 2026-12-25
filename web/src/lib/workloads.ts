import { sha256Hex } from './crypto';
import type { WorkloadType } from './types';

export interface WorkloadMeta {
  id: WorkloadType;
  code: string;
  label: string;
  description: string;
  paramName: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
}

export const WORKLOAD_CATALOG: WorkloadMeta[] = [
  {
    id: 'monte_carlo_pi',
    code: 'W-01',
    label: 'MONTE CARLO π',
    description: 'Stochastic unit-circle dart sampling estimating π in real time.',
    paramName: 'SAMPLES',
    unit: 'PTS',
    min: 50000,
    max: 1500000,
    step: 50000,
    defaultValue: 350000,
  },
  {
    id: 'prime_sieve',
    code: 'W-02',
    label: 'PRIME SIEVE',
    description: 'Sieve of Eratosthenes enumerating all primes ≤ N.',
    paramName: 'UPPER LIMIT N',
    unit: 'INT',
    min: 10000,
    max: 500000,
    step: 10000,
    defaultValue: 120000,
  },
  {
    id: 'sha256_batch',
    code: 'W-03',
    label: 'SHA-256 BATCH',
    description: 'Real Web Crypto crypto.subtle.digest throughput benchmark.',
    paramName: 'ITERATIONS',
    unit: 'DIGESTS',
    min: 50,
    max: 1000,
    step: 50,
    defaultValue: 250,
  },
  {
    id: 'matrix_mul',
    code: 'W-04',
    label: 'MATRIX MUL (N×N)',
    description: 'Dense Float64 square matrix multiplication A × B with trace check.',
    paramName: 'DIMENSION N',
    unit: '×N',
    min: 32,
    max: 160,
    step: 16,
    defaultValue: 80,
  },
];

export interface WorkloadOutput {
  headline: string;
  details: string[];
  durationMs: number;
}

export async function executeWorkloadInBrowser(
  workload: WorkloadType,
  param: number
): Promise<WorkloadOutput> {
  const t0 = performance.now();

  if (workload === 'monte_carlo_pi') {
    const samples = Math.max(10000, Math.min(2000000, Math.floor(param)));
    let inside = 0;
    for (let i = 0; i < samples; i += 1) {
      const x = Math.random();
      const y = Math.random();
      if (x * x + y * y <= 1.0) inside += 1;
    }
    const piEst = (4.0 * inside) / samples;
    const error = Math.abs(piEst - Math.PI);
    const durationMs = performance.now() - t0;
    return {
      headline: `π ≈ ${piEst.toFixed(6)}`,
      details: [
        `INSIDE CIRCLE : ${inside.toLocaleString()} / ${samples.toLocaleString()}`,
        `ABS ERROR     : ${error.toExponential(3)}`,
        `SAMPLE RATE   : ${Math.round(samples / Math.max(durationMs / 1000, 0.001)).toLocaleString()} PTS/SEC`,
      ],
      durationMs,
    };
  }

  if (workload === 'prime_sieve') {
    const limit = Math.max(100, Math.min(1000000, Math.floor(param)));
    const isComposite = new Uint8Array(limit + 1);
    isComposite[0] = 1;
    isComposite[1] = 1;
    const root = Math.floor(Math.sqrt(limit));
    for (let i = 2; i <= root; i += 1) {
      if (isComposite[i] === 0) {
        for (let j = i * i; j <= limit; j += i) {
          isComposite[j] = 1;
        }
      }
    }
    let count = 0;
    let largest = 2;
    const tail: number[] = [];
    for (let i = 2; i <= limit; i += 1) {
      if (isComposite[i] === 0) {
        count += 1;
        largest = i;
      }
    }
    for (let i = limit; i >= 2 && tail.length < 5; i -= 1) {
      if (isComposite[i] === 0) tail.unshift(i);
    }
    const durationMs = performance.now() - t0;
    return {
      headline: `${count.toLocaleString()} PRIMES ≤ ${limit.toLocaleString()}`,
      details: [
        `LARGEST PRIME : ${largest.toLocaleString()}`,
        `LAST 5 PRIMES : ${tail.join(', ')}`,
        `PRIME DENSITY : ${((count / limit) * 100).toFixed(2)}%`,
      ],
      durationMs,
    };
  }

  if (workload === 'sha256_batch') {
    const count = Math.max(10, Math.min(2000, Math.floor(param)));
    let digest = 'meshweaver-genesis-seed-2026';
    for (let i = 0; i < count; i += 1) {
      digest = await sha256Hex(`${digest}:${i}`);
    }
    const durationMs = performance.now() - t0;
    const rate = Math.round(count / Math.max(durationMs / 1000, 0.001));
    return {
      headline: `${rate.toLocaleString()} HASH/SEC (${count}× SHA-256)`,
      details: [
        `FINAL DIGEST  : ${digest.slice(0, 32)}…`,
        `DIGEST TAIL   : …${digest.slice(-16)}`,
        `ENGINE        : WEB CRYPTO SUBTLE.DIGEST('SHA-256')`,
      ],
      durationMs,
    };
  }

  // Matrix multiplication N×N
  const n = Math.max(16, Math.min(200, Math.floor(param)));
  const a = new Float64Array(n * n);
  const b = new Float64Array(n * n);
  const c = new Float64Array(n * n);
  for (let i = 0; i < n * n; i += 1) {
    a[i] = ((i * 17) % 101) / 13.0;
    b[i] = ((i * 31) % 97) / 11.0;
  }
  for (let i = 0; i < n; i += 1) {
    const rowOff = i * n;
    for (let k = 0; k < n; k += 1) {
      const aik = a[rowOff + k];
      const bOff = k * n;
      for (let j = 0; j < n; j += 1) {
        c[rowOff + j] += aik * b[bOff + j];
      }
    }
  }
  let trace = 0;
  let checksum = 0;
  for (let i = 0; i < n; i += 1) {
    trace += c[i * n + i];
  }
  for (let i = 0; i < c.length; i += Math.max(1, Math.floor(c.length / 64))) {
    checksum += c[i];
  }
  const durationMs = performance.now() - t0;
  const flops = 2 * n * n * n;
  const mflops = flops / Math.max(durationMs / 1000, 0.001) / 1e6;
  return {
    headline: `${n}×${n} MATMUL · ${mflops.toFixed(1)} MFLOP/S`,
    details: [
      `MATRIX TRACE  : ${trace.toFixed(3)}`,
      `SAMPLE CHECK  : ${checksum.toFixed(3)}`,
      `TOTAL OPS     : ${(flops / 1e6).toFixed(2)}M FLOPS (FLOAT64)`,
    ],
    durationMs,
  };
}
