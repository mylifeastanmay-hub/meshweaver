export type NodeStatus = 'ONLINE' | 'DEGRADED' | 'OFFLINE';

export interface MeshPeer {
  id: string; // 40-char lowercase hex (160-bit SHA-1)
  shortId: string; // first 8 hex chars
  label: string; // e.g. N-01
  ip: string;
  port: number; // UDP port (8000..8011)
  tcpPort: number; // TCP port (9000..9011)
  cpu: number; // 0..100
  ramAvailMb: number;
  ramPct: number;
  status: NodeStatus;
  missedHeartbeats: number; // 0..3
  lastHeartbeatMs: number;
  x: number; // normalized SVG coordinate (0..900)
  y: number; // normalized SVG coordinate (0..520)
  completedTasks: number;
  gossipEpoch: number;
  zone: string;
}

export interface GossipPulse {
  id: string;
  fromId: string;
  toId: string;
  kind: 'GOSSIP' | 'TASK' | 'FAILOVER';
  createdAt: number;
}

export interface LogEntry {
  id: string;
  seq: number;
  time: string;
  tag: 'DHT' | 'GOSSIP' | 'ROUTE' | 'HMAC' | 'WATCHDOG' | 'FAILOVER' | 'EXEC' | 'CHAOS';
  message: string;
}

export interface XorAnalysis {
  hexDistance: string; // 40 chars
  shortHexDistance: string;
  bucketIndex: number; // 0..159 (159 - leadingZeros)
  leadingZeroBits: number; // 0..160
  commonPrefixHex: number;
  binaryPreview: string; // first 32 bits formatted in 8-bit groups
  isIdentical: boolean;
}

export interface LookupHop {
  step: number;
  nodeId: string;
  shortId: string;
  label: string;
  port: number;
  cpu: number;
  xorToTargetHex: string;
  bucketIndex: number;
  role: 'ORIGIN' | 'RELAY' | 'SELECTED' | 'FAILED' | 'FAILOVER';
  status: NodeStatus;
}

export type WorkloadType = 'monte_carlo_pi' | 'prime_sieve' | 'sha256_batch' | 'matrix_mul';

export interface ActiveTaskState {
  taskId: string;
  workload: WorkloadType;
  workloadLabel: string;
  paramLabel: string;
  originId: string;
  assignedId: string;
  status: 'ROUTING' | 'RUNNING' | 'RE_ROUTING' | 'COMPLETED' | 'FAILED';
  hops: LookupHop[];
  signature: string;
  payloadHash: string;
  canonicalPreview: string;
  failedNodeIds: string[];
  reRouteCount: number;
  startedAt: number;
  cpuBefore: number;
  heartbeatMissed: number;
}

export interface TaskRunRecord {
  taskId: string;
  timestamp: string;
  workload: WorkloadType;
  workloadLabel: string;
  paramLabel: string;
  originId: string;
  workerId: string;
  workerLabel: string;
  workerPort: number;
  cpuBefore: number;
  cpuAfter: number;
  durationMs: number;
  hops: LookupHop[];
  signature: string;
  payloadHash: string;
  canonicalPreview: string;
  resultHeadline: string;
  resultDetails: string[];
  reRouteCount: number;
  failedNodeIds: string[];
}

export interface KBucketEntry {
  bucketIndex: number; // 0..159
  rangeLabel: string;
  peer: MeshPeer;
  distanceHex: string;
  leadingZeroBits: number;
  gossipState: 'FRESH' | 'STALE' | 'EVICTED';
}
