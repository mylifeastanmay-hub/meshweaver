import type { KBucketEntry, LookupHop, MeshPeer, XorAnalysis } from './types';

export const ID_BIT_LENGTH = 160;
export const K_BUCKET_CAPACITY = 20;
export const MAX_NODES = 12;

export function xorHexIds(hexA: string, hexB: string): bigint {
  const a = BigInt(`0x${hexA}`);
  const b = BigInt(`0x${hexB}`);
  return a ^ b;
}

export function computeXorAnalysis(hexA: string, hexB: string): XorAnalysis {
  const dist = xorHexIds(hexA, hexB);
  const hexDistance = dist.toString(16).padStart(40, '0');
  const fullBin = dist.toString(2).padStart(ID_BIT_LENGTH, '0');

  let leadingZeroBits = 0;
  for (let i = 0; i < ID_BIT_LENGTH; i += 1) {
    if (fullBin[i] === '0') {
      leadingZeroBits += 1;
    } else {
      break;
    }
  }

  const isIdentical = dist === 0n;
  const bucketIndex = isIdentical ? -1 : ID_BIT_LENGTH - 1 - leadingZeroBits;
  const commonPrefixHex = Math.floor(leadingZeroBits / 4);
  const binaryPreview = `${fullBin.slice(0, 8)} ${fullBin.slice(8, 16)} ${fullBin.slice(16, 24)} ${fullBin.slice(24, 32)}`;

  return {
    hexDistance,
    shortHexDistance: `${hexDistance.slice(0, 8)}…${hexDistance.slice(-4)}`,
    bucketIndex,
    leadingZeroBits,
    commonPrefixHex,
    binaryPreview,
    isIdentical,
  };
}

export function formatBucketRange(bucketIndex: number): string {
  if (bucketIndex < 0) return 'SELF [0]';
  return `[2^${bucketIndex}, 2^${bucketIndex + 1})`;
}

export function buildKBucketTable(ownPeer: MeshPeer, peers: MeshPeer[]): KBucketEntry[] {
  const entries: KBucketEntry[] = peers
    .filter((p) => p.id !== ownPeer.id)
    .map((peer) => {
      const analysis = computeXorAnalysis(ownPeer.id, peer.id);
      const gossipState: KBucketEntry['gossipState'] =
        peer.status === 'OFFLINE'
          ? 'EVICTED'
          : peer.status === 'DEGRADED'
            ? 'STALE'
            : 'FRESH';
      return {
        bucketIndex: analysis.bucketIndex,
        rangeLabel: formatBucketRange(analysis.bucketIndex),
        peer,
        distanceHex: analysis.hexDistance,
        leadingZeroBits: analysis.leadingZeroBits,
        gossipState,
      };
    });

  entries.sort((a, b) => {
    const da = xorHexIds(ownPeer.id, a.peer.id);
    const db = xorHexIds(ownPeer.id, b.peer.id);
    if (da < db) return -1;
    if (da > db) return 1;
    return 0;
  });

  return entries;
}

/**
 * Compute radial Drafting Room layout positions for up to 12 peers
 * inside the 900x520 blueprint canvas.
 */
export function computeRingPosition(index: number, total: number): { x: number; y: number } {
  const cx = 450;
  const cy = 260;
  const rx = total > 8 ? 318 : 285;
  const ry = total > 8 ? 192 : 178;
  const angle = -Math.PI / 2 + (index / Math.max(total, 1)) * Math.PI * 2;
  return {
    x: Math.round(cx + Math.cos(angle) * rx),
    y: Math.round(cy + Math.sin(angle) * ry),
  };
}

/**
 * Build sparse Kademlia-style peer mesh edges so topology stays legible and mirrors
 * neighbor gossip + XOR bucket shortcuts.
 */
export function computeTopologyEdges(peers: MeshPeer[]): Array<{ a: MeshPeer; b: MeshPeer; isShortcut: boolean }> {
  const edgeMap = new Map<string, { a: MeshPeer; b: MeshPeer; isShortcut: boolean }>();
  const addEdge = (a: MeshPeer, b: MeshPeer, isShortcut: boolean) => {
    if (a.id === b.id) return;
    const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
    if (!edgeMap.has(key)) {
      edgeMap.set(key, { a, b, isShortcut });
    }
  };

  const n = peers.length;
  for (let i = 0; i < n; i += 1) {
    // Immediate ring neighbors
    addEdge(peers[i], peers[(i + 1) % n], false);
    if (n >= 5) {
      // Closest XOR neighbor shortcut
      let best: MeshPeer | null = null;
      let bestDist = (1n << 160n) - 1n;
      for (let j = 0; j < n; j += 1) {
        if (i === j) continue;
        const d = xorHexIds(peers[i].id, peers[j].id);
        if (d < bestDist) {
          bestDist = d;
          best = peers[j];
        }
      }
      if (best) addEdge(peers[i], best, true);
    }
  }

  return Array.from(edgeMap.values());
}

/**
 * Iterative O(log N) Kademlia alpha-lookup + lowest-CPU healthy worker selection.
 */
export function traceKademliaLoadRoute(
  peers: MeshPeer[],
  origin: MeshPeer,
  targetKeyHex: string,
  excludedIds: string[] = [],
  failoverAttempt = 0
): { hops: LookupHop[]; selectedWorker: MeshPeer | null } {
  const excludedSet = new Set(excludedIds);
  const candidates = peers.filter((p) => p.status !== 'OFFLINE' && !excludedSet.has(p.id));

  if (candidates.length === 0) {
    return { hops: [], selectedWorker: null };
  }

  // Pick lowest-CPU healthy peer (matching meshweaver/gossip/engine.py:get_lowest_cpu_node)
  const sortedByCpu = [...candidates].sort((a, b) => a.cpu - b.cpu);
  const selectedWorker = sortedByCpu[0];

  // Build iterative XOR-converging hop trace from origin toward targetKeyHex, ending at selectedWorker
  const hops: LookupHop[] = [];
  const visited = new Set<string>([origin.id]);

  const originAnalysis = computeXorAnalysis(origin.id, targetKeyHex);
  hops.push({
    step: 0,
    nodeId: origin.id,
    shortId: origin.shortId,
    label: origin.label,
    port: origin.port,
    cpu: origin.cpu,
    xorToTargetHex: originAnalysis.hexDistance,
    bucketIndex: originAnalysis.bucketIndex,
    role: 'ORIGIN',
    status: origin.status,
  });

  // Compute max ~ceil(log2(N)) relay hops converging in XOR distance toward target key
  const maxRelays = Math.max(1, Math.min(3, Math.ceil(Math.log2(Math.max(peers.length, 2))) - 1));
  let currentDist = xorHexIds(origin.id, targetKeyHex);

  const sortedByDist = peers
    .filter((p) => p.id !== origin.id && p.id !== selectedWorker.id && !excludedSet.has(p.id) && p.status !== 'OFFLINE')
    .map((p) => ({ peer: p, dist: xorHexIds(p.id, targetKeyHex) }))
    .sort((a, b) => (a.dist < b.dist ? -1 : a.dist > b.dist ? 1 : 0));

  for (const item of sortedByDist) {
    if (hops.length - 1 >= maxRelays) break;
    if (visited.has(item.peer.id)) continue;
    // Prefer strictly closer nodes when available, otherwise pick closest distinct relay
    if (item.dist < currentDist || hops.length === 1) {
      const analysis = computeXorAnalysis(item.peer.id, targetKeyHex);
      hops.push({
        step: hops.length,
        nodeId: item.peer.id,
        shortId: item.peer.shortId,
        label: item.peer.label,
        port: item.peer.port,
        cpu: item.peer.cpu,
        xorToTargetHex: analysis.hexDistance,
        bucketIndex: analysis.bucketIndex,
        role: 'RELAY',
        status: item.peer.status,
      });
      visited.add(item.peer.id);
      currentDist = item.dist;
    }
  }

  if (selectedWorker.id !== origin.id) {
    const targetAnalysis = computeXorAnalysis(selectedWorker.id, targetKeyHex);
    hops.push({
      step: hops.length,
      nodeId: selectedWorker.id,
      shortId: selectedWorker.shortId,
      label: selectedWorker.label,
      port: selectedWorker.port,
      cpu: selectedWorker.cpu,
      xorToTargetHex: targetAnalysis.hexDistance,
      bucketIndex: targetAnalysis.bucketIndex,
      role: failoverAttempt > 0 ? 'FAILOVER' : 'SELECTED',
      status: selectedWorker.status,
    });
  } else {
    hops[0].role = failoverAttempt > 0 ? 'FAILOVER' : 'SELECTED';
  }

  return { hops, selectedWorker };
}
