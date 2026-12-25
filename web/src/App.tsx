import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DimensionHeading,
  RegistrationMarks,
  TitleBlock,
} from './components/BlueprintPrimitives';
import { KBucketAndComparisonSection } from './components/KBucketAndComparisonSection';
import { SdkReferenceSection } from './components/SdkReferenceSection';
import { TaskDispatcherSection } from './components/TaskDispatcherSection';
import { TopologyCanvas } from './components/TopologyCanvas';
import { XorCalculatorPanel } from './components/XorCalculatorPanel';
import { deriveNodeId, sha1Hex, signTaskEnvelope } from './lib/crypto';
import {
  computeRingPosition,
  computeTopologyEdges,
  MAX_NODES,
  traceKademliaLoadRoute,
} from './lib/kademlia';
import type {
  ActiveTaskState,
  GossipPulse,
  LogEntry,
  LookupHop,
  MeshPeer,
  TaskRunRecord,
  WorkloadType,
} from './lib/types';
import { executeWorkloadInBrowser, WORKLOAD_CATALOG } from './lib/workloads';

const INITIAL_SEEDS = [
  { label: 'N-01', port: 8000, cpu: 14.2, ramAvailMb: 3420, zone: 'EDGE-A' },
  { label: 'N-02', port: 8001, cpu: 62.8, ramAvailMb: 2180, zone: 'EDGE-B' },
  { label: 'N-03', port: 8002, cpu: 28.5, ramAvailMb: 3110, zone: 'EDGE-C' },
  { label: 'N-04', port: 8003, cpu: 9.4, ramAvailMb: 3790, zone: 'EDGE-D' },
  { label: 'N-05', port: 8004, cpu: 41.6, ramAvailMb: 2890, zone: 'EDGE-E' },
  { label: 'N-06', port: 8005, cpu: 22.1, ramAvailMb: 3340, zone: 'EDGE-F' },
];

// Deterministic pre-computed fallback 40-char hex IDs so initial paint is instant before SHA-1 resolves
const FALLBACK_IDS = [
  'a94a8fe5ccb19ba61c4c0873d391e987982fbbd3',
  '356a192b7913b04c54574d18c28d46e6395428ab',
  'da4b9237bacccdf19c0760cab7aec4a8359010b0',
  '77de68daecd823babbb58edb1c8e14d7106e83bb',
  '1b6453892473a467d07372d45eb05abc2031647a',
  'ac3478d69a3c81fa62e60f5c3696165a4e5e6ac4',
];

function nowTimeStr(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

function makeInitialPeers(): MeshPeer[] {
  return INITIAL_SEEDS.map((seed, idx) => {
    const pos = computeRingPosition(idx, INITIAL_SEEDS.length);
    const id = FALLBACK_IDS[idx];
    return {
      id,
      shortId: id.slice(0, 8),
      label: seed.label,
      ip: '127.0.0.1',
      port: seed.port,
      tcpPort: seed.port + 1000,
      cpu: seed.cpu,
      ramAvailMb: seed.ramAvailMb,
      ramPct: Math.round(((4096 - seed.ramAvailMb) / 4096) * 100),
      status: 'ONLINE',
      missedHeartbeats: 0,
      lastHeartbeatMs: Date.now(),
      x: pos.x,
      y: pos.y,
      completedTasks: 0,
      gossipEpoch: 1,
      zone: seed.zone,
    };
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export default function App() {
  const [peers, setPeers] = useState<MeshPeer[]>(() => makeInitialPeers());
  const [selectedId, setSelectedId] = useState<string>(FALLBACK_IDS[0]);
  const [compareId, setCompareId] = useState<string>(FALLBACK_IDS[3]);
  const [pulses, setPulses] = useState<GossipPulse[]>([]);
  const [activeTask, setActiveTask] = useState<ActiveTaskState | null>(null);
  const [history, setHistory] = useState<TaskRunRecord[]>([]);
  const [gossipRounds, setGossipRounds] = useState(1);
  const [activeSheet, setActiveSheet] = useState('01');
  const [logs, setLogs] = useState<LogEntry[]>([
    {
      id: 'init-1',
      seq: 1,
      time: nowTimeStr(),
      tag: 'DHT',
      message: 'Bootstrap complete: 6 peers joined 160-bit XOR ring (k=20).',
    },
    {
      id: 'init-2',
      seq: 2,
      time: nowTimeStr(),
      tag: 'GOSSIP',
      message: 'Anti-entropy telemetry sync active across peer neighbors.',
    },
  ]);

  const peersRef = useRef<MeshPeer[]>(peers);
  const seqRef = useRef(3);
  const pulseCleanupTimers = useRef<number[]>([]);
  const watchdogTimers = useRef<Map<string, number>>(new Map());
  const killedDuringTaskRef = useRef<Set<string>>(new Set());
  const mountedRef = useRef(true);

  useEffect(() => {
    peersRef.current = peers;
  }, [peers]);

  // Cleanup all timers on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      pulseCleanupTimers.current.forEach((t) => window.clearTimeout(t));
      pulseCleanupTimers.current = [];
      watchdogTimers.current.forEach((t) => window.clearInterval(t));
      watchdogTimers.current.clear();
    };
  }, []);

  const pushLog = useCallback((tag: LogEntry['tag'], message: string) => {
    const seq = seqRef.current++;
    setLogs((prev) => [
      { id: `log-${seq}-${Date.now()}`, seq, time: nowTimeStr(), tag, message },
      ...prev.slice(0, 39),
    ]);
  }, []);

  const emitPulses = useCallback((newPulses: Omit<GossipPulse, 'id' | 'createdAt'>[]) => {
    const createdAt = Date.now();
    const full = newPulses.map((p, idx) => ({
      ...p,
      id: `p-${createdAt}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt,
    }));
    const fullIds = new Set(full.map((p) => p.id));
    setPulses((prev) => [...prev.slice(-24), ...full]);
    const timer = window.setTimeout(() => {
      if (!mountedRef.current) return;
      setPulses((prev) => prev.filter((item) => !fullIds.has(item.id)));
      pulseCleanupTimers.current = pulseCleanupTimers.current.filter((id) => id !== timer);
    }, 1200);
    pulseCleanupTimers.current.push(timer);
  }, []);

  // Derive real SHA-1 160-bit Node IDs via Web Crypto API on initial mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (typeof crypto === 'undefined' || !crypto.subtle) return;
      const derived = await Promise.all(
        INITIAL_SEEDS.map((s) => deriveNodeId(`${s.label}:${s.port}:127.0.0.1`))
      );
      if (cancelled) return;
      setPeers((prev) =>
        prev.map((peer, idx) => {
          const newId = derived[idx];
          if (!newId) return peer;
          return { ...peer, id: newId, shortId: newId.slice(0, 8) };
        })
      );
      setSelectedId(derived[0]);
      setCompareId(derived[3]);
      pushLog('DHT', 'Derived 160-bit Node IDs via Web Crypto SHA-1 digest.');
    })();
    return () => {
      cancelled = true;
    };
  }, [pushLog]);

  // Subtle ambient CPU telemetry jitter so mesh feels alive
  useEffect(() => {
    const interval = window.setInterval(() => {
      setPeers((prev) =>
        prev.map((p) => {
          if (p.status === 'OFFLINE') return p;
          const delta = (Math.random() - 0.48) * 3.8;
          const nextCpu = Math.max(4, Math.min(97, p.cpu + delta));
          const nextRam = Math.max(640, Math.min(3920, p.ramAvailMb + (Math.random() - 0.5) * 32));
          return {
            ...p,
            cpu: Number(nextCpu.toFixed(1)),
            ramAvailMb: Math.round(nextRam),
            ramPct: Math.round(((4096 - nextRam) / 4096) * 100),
          };
        })
      );
    }, 2800);
    return () => window.clearInterval(interval);
  }, []);

  // Track visible blueprint sheet for dynamic bottom-right title block
  useEffect(() => {
    const ids = [
      { id: 'sheet-topology', num: '01' },
      { id: 'sheet-dispatcher', num: '02' },
      { id: 'sheet-kbuckets', num: '03' },
      { id: 'sheet-sdk', num: '04' },
    ];
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length > 0) {
          const match = ids.find((x) => x.id === visible[0].target.id);
          if (match) setActiveSheet(match.num);
        }
      },
      { threshold: [0.2, 0.45, 0.7] }
    );
    ids.forEach(({ id }) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  const handleSelectNode = useCallback((id: string, isShift: boolean) => {
    if (isShift) {
      setCompareId(id);
    } else {
      setSelectedId(id);
    }
  }, []);

  const handleTriggerGossip = useCallback(() => {
    const current = peersRef.current;
    const edges = computeTopologyEdges(current).filter(
      (e) => e.a.status !== 'OFFLINE' && e.b.status !== 'OFFLINE'
    );
    const chosen = edges.slice(0, 10);
    emitPulses(
      chosen.map((e) => ({
        fromId: e.a.id,
        toId: e.b.id,
        kind: 'GOSSIP' as const,
      }))
    );
    setGossipRounds((r) => r + 1);
    setPeers((prev) =>
      prev.map((p) =>
        p.status === 'OFFLINE'
          ? p
          : { ...p, gossipEpoch: p.gossipEpoch + 1, lastHeartbeatMs: Date.now() }
      )
    );
    pushLog(
      'GOSSIP',
      `Anti-entropy round propagated telemetry across ${chosen.length} active peer links.`
    );
  }, [emitPulses, pushLog]);

  const handleAddNode = useCallback(async () => {
    const current = peersRef.current;
    if (current.length >= MAX_NODES) return;
    const nextIdx = current.length;
    const port = 8000 + nextIdx;
    const label = `N-${String(nextIdx + 1).padStart(2, '0')}`;
    const newId = await deriveNodeId(`${label}:${port}:127.0.0.1:${Date.now()}`);
    const cpu = Number((12 + Math.random() * 40).toFixed(1));
    const ramAvailMb = Math.round(2400 + Math.random() * 1400);

    setPeers((prev) => {
      const total = prev.length + 1;
      const updated = prev.map((p, idx) => {
        const pos = computeRingPosition(idx, total);
        return { ...p, x: pos.x, y: pos.y };
      });
      const newPos = computeRingPosition(prev.length, total);
      const newPeer: MeshPeer = {
        id: newId,
        shortId: newId.slice(0, 8),
        label,
        ip: '127.0.0.1',
        port,
        tcpPort: port + 1000,
        cpu,
        ramAvailMb,
        ramPct: Math.round(((4096 - ramAvailMb) / 4096) * 100),
        status: 'ONLINE',
        missedHeartbeats: 0,
        lastHeartbeatMs: Date.now(),
        x: newPos.x,
        y: newPos.y,
        completedTasks: 0,
        gossipEpoch: gossipRounds,
        zone: `EDGE-${String.fromCharCode(65 + nextIdx)}`,
      };
      return [...updated, newPeer];
    });
    setSelectedId(newId);
    pushLog('DHT', `Joined ${label} (0x${newId.slice(0, 8)}:${port}) into K-buckets.`);
  }, [gossipRounds, pushLog]);

  const handleSpikeCpu = useCallback(() => {
    const target = peersRef.current.find((p) => p.id === selectedId);
    if (!target || target.status === 'OFFLINE') return;
    const spiked = Number((88 + Math.random() * 9).toFixed(1));
    setPeers((prev) => prev.map((p) => (p.id === target.id ? { ...p, cpu: spiked } : p)));
    pushLog('CHAOS', `CPU spike injected on ${target.label} → ${spiked.toFixed(1)}%.`);
    handleTriggerGossip();
  }, [handleTriggerGossip, pushLog, selectedId]);

  const handleKillNode = useCallback(
    (explicitId?: string) => {
      const targetId = explicitId ?? selectedId;
      const target = peersRef.current.find((p) => p.id === targetId);
      if (!target || target.status === 'OFFLINE') return;

      // Clear any previous watchdog for this node
      const prevTimer = watchdogTimers.current.get(targetId);
      if (prevTimer) window.clearInterval(prevTimer);

      killedDuringTaskRef.current.add(targetId);
      let missed = 1;
      setPeers((prev) =>
        prev.map((p) =>
          p.id === targetId ? { ...p, status: 'DEGRADED', missedHeartbeats: missed } : p
        )
      );
      pushLog('WATCHDOG', `${target.label} heartbeat missed (1/3) — monitoring (<3.0s).`);

      const timer = window.setInterval(() => {
        if (!mountedRef.current) {
          window.clearInterval(timer);
          return;
        }
        missed += 1;
        if (missed < 3) {
          setPeers((prev) =>
            prev.map((p) =>
              p.id === targetId ? { ...p, status: 'DEGRADED', missedHeartbeats: missed } : p
            )
          );
          pushLog('WATCHDOG', `${target.label} heartbeat missed (${missed}/3).`);
        } else {
          window.clearInterval(timer);
          watchdogTimers.current.delete(targetId);
          setPeers((prev) =>
            prev.map((p) =>
              p.id === targetId ? { ...p, status: 'OFFLINE', missedHeartbeats: 3 } : p
            )
          );
          pushLog(
            'FAILOVER',
            `Node ${target.label} declared OFFLINE in 2.25s — evicted from active load map.`
          );
        }
      }, 750);

      watchdogTimers.current.set(targetId, timer);
    },
    [pushLog, selectedId]
  );

  const handleRestoreNode = useCallback(() => {
    const target = peersRef.current.find((p) => p.id === selectedId);
    if (!target) return;
    const prevTimer = watchdogTimers.current.get(target.id);
    if (prevTimer) {
      window.clearInterval(prevTimer);
      watchdogTimers.current.delete(target.id);
    }
    killedDuringTaskRef.current.delete(target.id);
    const recoveredCpu = Number((10 + Math.random() * 18).toFixed(1));
    setPeers((prev) =>
      prev.map((p) =>
        p.id === target.id
          ? {
              ...p,
              status: 'ONLINE',
              missedHeartbeats: 0,
              cpu: recoveredCpu,
              lastHeartbeatMs: Date.now(),
            }
          : p
      )
    );
    pushLog('DHT', `${target.label} restored & rejoined ring (CPU ${recoveredCpu}%).`);
    handleTriggerGossip();
  }, [handleTriggerGossip, pushLog, selectedId]);

  const handleDispatchTask = useCallback(
    async (workload: WorkloadType, param: number, simulateDrop: boolean) => {
      const meta = WORKLOAD_CATALOG.find((w) => w.id === workload) ?? WORKLOAD_CATALOG[0];
      const currentPeers = peersRef.current;
      const origin = currentPeers.find((p) => p.id === selectedId) ?? currentPeers[0];
      const taskId = await sha1Hex(`${workload}:${param}:${Date.now()}:${Math.random()}`);
      const payloadJson = JSON.stringify({ task_id: taskId, workload, param, origin: origin.id });

      const signed = await signTaskEnvelope({
        msgType: 'TASK_SUBMIT',
        senderId: origin.id,
        msgId: taskId,
        payloadJson,
      });

      pushLog(
        'HMAC',
        `Signed TASK_SUBMIT ${taskId.slice(0, 8)} via HMAC-SHA256 (${signed.signature.slice(0, 12)}…).`
      );

      let excludedIds: string[] = [];
      let allHops: LookupHop[] = [];
      let reRouteCount = 0;

      // Retry loop mirroring meshweaver/task/monitor.py execute_task_with_failover
      while (mountedRef.current) {
        const snapshot = peersRef.current;
        const { hops, selectedWorker } = traceKademliaLoadRoute(
          snapshot,
          origin,
          taskId,
          excludedIds,
          reRouteCount
        );

        if (!selectedWorker) {
          pushLog('FAILOVER', 'No healthy workers remaining to execute task.');
          setActiveTask(null);
          return;
        }

        const cpuBefore = selectedWorker.cpu;
        allHops = reRouteCount === 0 ? hops : [...allHops, ...hops.slice(1)];

        setActiveTask({
          taskId,
          workload,
          workloadLabel: meta.label,
          paramLabel: `${param.toLocaleString()} ${meta.unit}`,
          originId: origin.id,
          assignedId: selectedWorker.id,
          status: reRouteCount > 0 ? 'RE_ROUTING' : 'ROUTING',
          hops: allHops,
          signature: signed.signature,
          payloadHash: signed.payloadHash,
          canonicalPreview: signed.canonicalPreview,
          failedNodeIds: excludedIds,
          reRouteCount,
          startedAt: Date.now(),
          cpuBefore,
          heartbeatMissed: 0,
        });

        pushLog(
          'ROUTE',
          `${reRouteCount > 0 ? 'Re-routing' : 'Routing'} ${meta.label} (${hops.length} hops) → ${selectedWorker.label} (CPU ${cpuBefore.toFixed(1)}%).`
        );

        // Emit animated hop pulses
        for (let i = 0; i < hops.length - 1; i += 1) {
          emitPulses([
            {
              fromId: hops[i].nodeId,
              toId: hops[i + 1].nodeId,
              kind: reRouteCount > 0 ? 'FAILOVER' : 'TASK',
            },
          ]);
        }

        await sleep(320);
        if (!mountedRef.current) return;

        setActiveTask((prev) =>
          prev ? { ...prev, status: 'RUNNING', heartbeatMissed: 0 } : prev
        );

        // Optional injected mid-flight dropout so user sees watchdog <3s detection + automatic re-route
        const shouldFail =
          (simulateDrop && reRouteCount === 0) ||
          killedDuringTaskRef.current.has(selectedWorker.id);

        if (shouldFail) {
          if (!killedDuringTaskRef.current.has(selectedWorker.id)) {
            handleKillNode(selectedWorker.id);
          }

          // Animate watchdog catching 3 missed heartbeats in ~2.25s
          for (let miss = 1; miss <= 3; miss += 1) {
            await sleep(760);
            if (!mountedRef.current) return;
            setActiveTask((prev) =>
              prev ? { ...prev, status: 'RE_ROUTING', heartbeatMissed: miss } : prev
            );
          }

          pushLog(
            'FAILOVER',
            `Watchdog detected ${selectedWorker.label} crash — re-routing task ${taskId.slice(0, 8)}!`
          );
          excludedIds = [...excludedIds, selectedWorker.id];
          allHops = allHops.map((h) =>
            h.nodeId === selectedWorker.id ? { ...h, role: 'FAILED' as const } : h
          );
          reRouteCount += 1;
          continue;
        }

        // Execute REAL workload in browser!
        const output = await executeWorkloadInBrowser(workload, param);
        if (!mountedRef.current) return;
        const cpuAfter = Number(Math.min(96, cpuBefore + 4.5 + Math.random() * 6).toFixed(1));

        setPeers((prev) =>
          prev.map((p) =>
            p.id === selectedWorker.id
              ? { ...p, cpu: cpuAfter, completedTasks: p.completedTasks + 1 }
              : p
          )
        );

        const record: TaskRunRecord = {
          taskId,
          timestamp: nowTimeStr(),
          workload,
          workloadLabel: meta.label,
          paramLabel: `${param.toLocaleString()} ${meta.unit}`,
          originId: origin.id,
          workerId: selectedWorker.id,
          workerLabel: selectedWorker.label,
          workerPort: selectedWorker.port,
          cpuBefore,
          cpuAfter,
          durationMs: output.durationMs,
          hops: allHops,
          signature: signed.signature,
          payloadHash: signed.payloadHash,
          canonicalPreview: signed.canonicalPreview,
          resultHeadline: output.headline,
          resultDetails: output.details,
          reRouteCount,
          failedNodeIds: excludedIds,
        };

        setHistory((prev) => [record, ...prev.slice(0, 14)]);
        setActiveTask((prev) => (prev ? { ...prev, status: 'COMPLETED' } : prev));
        pushLog(
          'EXEC',
          `${selectedWorker.label} completed ${meta.label} in ${output.durationMs.toFixed(1)}ms (${output.headline}).`
        );
        break;
      }
    },
    [emitPulses, handleKillNode, pushLog, selectedId]
  );

  const onlinePeers = peers.filter((p) => p.status !== 'OFFLINE');
  const avgCpu =
    onlinePeers.length > 0
      ? onlinePeers.reduce((acc, p) => acc + p.cpu, 0) / onlinePeers.length
      : 0;

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <RegistrationMarks />

      {/* Top Engineering Navigation Strip */}
      <header className="sticky top-0 z-30 border-b border-[#9FC6FF] bg-[#173A66]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <a href="#sheet-topology" className="flex items-center gap-2.5">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" className="text-[#EAF3FF]">
              <polygon points="12,2 22,7 22,17 12,22 2,17 2,7" stroke="currentColor" strokeWidth="1.2" />
              <line x1="12" y1="2" x2="12" y2="22" stroke="currentColor" strokeWidth="0.9" strokeDasharray="2 2" />
              <line x1="2" y1="7" x2="22" y2="17" stroke="currentColor" strokeWidth="0.9" />
              <line x1="22" y1="7" x2="2" y2="17" stroke="currentColor" strokeWidth="0.9" />
              <rect x="9.5" y="9.5" width="5" height="5" fill="#EAF3FF" />
            </svg>
            <div className="leading-tight">
              <div className="font-display font-bold uppercase tracking-[0.16em] text-sm text-[#EAF3FF]">
                MESHWEAVER
              </div>
              <div className="font-mono text-[9px] uppercase tracking-[0.12em] text-[#9FC6FF]">
                KADEMLIA-160 · REV 2.0
              </div>
            </div>
          </a>

          <nav className="flex flex-wrap items-center gap-1.5 sm:gap-2" aria-label="Blueprint sheets">
            {[
              { href: '#sheet-topology', num: '01', label: 'TOPOLOGY' },
              { href: '#sheet-dispatcher', num: '02', label: 'DISPATCH' },
              { href: '#sheet-kbuckets', num: '03', label: 'K-BUCKETS' },
              { href: '#sheet-sdk', num: '04', label: 'SDK & CLI' },
            ].map((item) => (
              <a
                key={item.num}
                href={item.href}
                className={`bp-btn py-1.5 px-2.5 text-[10px] ${
                  activeSheet === item.num ? '' : 'border-[rgba(159,198,255,0.55)]'
                }`}
                data-active={activeSheet === item.num ? 'true' : undefined}
              >
                <span>{item.num}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </a>
            ))}
          </nav>
        </div>
      </header>

      {/* Main Drafting Blueprint Canvas */}
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-7 pb-10 lg:pb-24">
        {/* Sheet 01: Hero + Interactive Topology + XOR Calculator */}
        <section id="sheet-topology" className="scroll-mt-24">
          <DimensionHeading
            sheetNo="01"
            title="DECENTRALIZED 160-BIT KADEMLIA DHT & P2P EDGE COMPUTE WORKBENCH"
            measurement="0 MB CENTRAL BROKER · ZERO SPOF · ASYNCIO + GOSSIP + HMAC-SHA256"
            as="h1"
          />

          {/* Compact Telemetry Specification Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 bp-frame mb-5">
            {[
              { k: 'ACTIVE PEERS', v: `${onlinePeers.length} / ${peers.length}` },
              { k: 'MEAN CPU LOAD', v: `${avgCpu.toFixed(1)}%` },
              { k: 'GOSSIP EPOCHS', v: String(gossipRounds).padStart(3, '0') },
              { k: 'TASKS EXECUTED', v: String(history.length).padStart(3, '0') },
              { k: 'BROKER RAM', v: '0 MB (P2P)' },
            ].map((stat, idx) => (
              <div
                key={stat.k}
                className={`px-3 py-2.5 ${
                  idx < 4 ? 'border-b lg:border-b-0 border-r border-[rgba(159,198,255,0.45)]' : ''
                } ${idx === 4 ? 'col-span-2 sm:col-span-1' : ''}`}
              >
                <div className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#9FC6FF]">
                  {stat.k}
                </div>
                <div className="font-display font-bold text-lg text-[#EAF3FF] tracking-[0.06em] mt-0.5">
                  {stat.v}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-8">
              <TopologyCanvas
                peers={peers}
                selectedId={selectedId}
                compareId={compareId}
                pulses={pulses}
                activeTask={activeTask}
                onSelectNode={handleSelectNode}
              />
            </div>
            <div className="xl:col-span-4">
              <XorCalculatorPanel
                peers={peers}
                selectedId={selectedId}
                compareId={compareId}
                activeTask={activeTask}
                logs={logs}
                onSelectA={setSelectedId}
                onSelectB={setCompareId}
                onAddNode={() => void handleAddNode()}
                onSpikeCpu={handleSpikeCpu}
                onKillNode={() => handleKillNode()}
                onRestoreNode={handleRestoreNode}
                onTriggerGossip={handleTriggerGossip}
              />
            </div>
          </div>
        </section>

        {/* Sheet 02: Real Browser Compute Task Dispatcher */}
        <TaskDispatcherSection
          peers={peers}
          selectedId={selectedId}
          activeTask={activeTask}
          history={history}
          onDispatchTask={handleDispatchTask}
        />

        {/* Sheet 03: K-Bucket Inspector & Broker Comparison */}
        <KBucketAndComparisonSection
          peers={peers}
          selectedId={selectedId}
          onSelectNode={(id) => setSelectedId(id)}
        />

        {/* Sheet 04: Pure-Python SDK & CLI Reference */}
        <SdkReferenceSection />
      </main>

      {/* Bottom-right ruled engineering title block */}
      <TitleBlock activeSheet={activeSheet} />
    </div>
  );
}
