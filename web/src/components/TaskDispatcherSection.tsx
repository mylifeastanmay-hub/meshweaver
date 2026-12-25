import React, { useState } from 'react';
import { WORKLOAD_CATALOG } from '../lib/workloads';
import type { ActiveTaskState, MeshPeer, TaskRunRecord, WorkloadType } from '../lib/types';
import { DimensionHeading } from './BlueprintPrimitives';

interface TaskDispatcherSectionProps {
  peers: MeshPeer[];
  selectedId: string;
  activeTask: ActiveTaskState | null;
  history: TaskRunRecord[];
  onDispatchTask: (workload: WorkloadType, param: number, simulateDrop: boolean) => Promise<void>;
}

export const TaskDispatcherSection: React.FC<TaskDispatcherSectionProps> = ({
  peers,
  selectedId,
  activeTask,
  history,
  onDispatchTask,
}) => {
  const [workloadId, setWorkloadId] = useState<WorkloadType>('monte_carlo_pi');
  const [paramValues, setParamValues] = useState<Record<WorkloadType, number>>({
    monte_carlo_pi: 350000,
    prime_sieve: 120000,
    sha256_batch: 250,
    matrix_mul: 80,
  });
  const [simulateDrop, setSimulateDrop] = useState(false);

  const meta = WORKLOAD_CATALOG.find((w) => w.id === workloadId) ?? WORKLOAD_CATALOG[0];
  const currentParam = paramValues[workloadId];
  const isBusy =
    activeTask !== null &&
    (activeTask.status === 'ROUTING' ||
      activeTask.status === 'RUNNING' ||
      activeTask.status === 'RE_ROUTING');

  const onlinePeers = peers.filter((p) => p.status !== 'OFFLINE');
  const lowestPeer =
    onlinePeers.length > 0
      ? [...onlinePeers].sort((a, b) => a.cpu - b.cpu)[0]
      : null;
  const originPeer = peers.find((p) => p.id === selectedId) ?? peers[0];
  const latestRun = history[0] ?? null;

  return (
    <section id="sheet-dispatcher" className="scroll-mt-24 pt-12 md:pt-16">
      <DimensionHeading
        sheetNo="02"
        title="LIVE DISTRIBUTED COMPUTE TASK DISPATCHER"
        measurement="WEB CRYPTO HMAC-SHA256 · O(LOG N) HOP TRACE · REAL EXECUTION"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Workload Selector & Controls */}
        <div className="lg:col-span-5 bp-frame flex flex-col">
          <div className="flex items-center justify-between border-b border-[#9FC6FF] px-3 py-2 font-mono text-[11px]">
            <span className="font-semibold uppercase tracking-[0.12em]">
              WORKLOAD SPECIFICATION
            </span>
            <span className="text-[#9FC6FF]">ORIGIN: {originPeer.label}</span>
          </div>

          <div className="p-3.5 space-y-4 flex-1 flex flex-col">
            {/* Workload list with circled numbers */}
            <div className="space-y-2">
              {WORKLOAD_CATALOG.map((w, idx) => {
                const active = w.id === workloadId;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setWorkloadId(w.id)}
                    className={`w-full text-left border px-3 py-2.5 flex items-start gap-2.5 transition-colors ${
                      active ? 'border-[#EAF3FF] bp-hatch' : 'border-[#9FC6FF] hover:bp-hatch'
                    }`}
                  >
                    <span className={`bp-circle-num mt-0.5 ${active ? 'bp-circle-num-active' : ''}`}>
                      0{idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 font-mono text-[11px] font-semibold">
                        <span className="text-[#EAF3FF]">{w.label}</span>
                        <span className="text-[#9FC6FF] text-[10px]">{w.code}</span>
                      </div>
                      <p className="font-mono text-[10px] text-[#9FC6FF] mt-0.5 leading-snug">
                        {w.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Parameter slider */}
            <div className="bp-frame-dashed p-3 space-y-2">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="text-[#9FC6FF]">{meta.paramName}</span>
                <span className="text-[#EAF3FF] font-semibold">
                  {currentParam.toLocaleString()} {meta.unit}
                </span>
              </div>
              <input
                type="range"
                className="bp-range"
                min={meta.min}
                max={meta.max}
                step={meta.step}
                value={currentParam}
                onChange={(e) =>
                  setParamValues((prev) => ({
                    ...prev,
                    [workloadId]: Number(e.target.value),
                  }))
                }
              />
              <div className="flex justify-between font-mono text-[9px] text-[#9FC6FF]">
                <span>{meta.min.toLocaleString()}</span>
                <span>{meta.max.toLocaleString()}</span>
              </div>
            </div>

            {/* Failover simulation toggle */}
            <label className="flex items-center justify-between gap-3 border border-dashed border-[#9FC6FF] px-3 py-2 cursor-pointer font-mono text-[10px]">
              <div>
                <div className="text-[#EAF3FF] font-semibold uppercase">
                  INJECT WORKER DROPOUT MID-FLIGHT
                </div>
                <div className="text-[#9FC6FF]">
                  Triggers &lt;3s heartbeat watchdog failover to next idle peer
                </div>
              </div>
              <input
                type="checkbox"
                checked={simulateDrop}
                onChange={(e) => setSimulateDrop(e.target.checked)}
                className="w-4 h-4 accent-[#EAF3FF] cursor-pointer shrink-0"
              />
            </label>

            {/* Target preview */}
            <div className="flex items-center justify-between font-mono text-[10px] text-[#9FC6FF] border-t border-[rgba(159,198,255,0.3)] pt-2.5">
              <span>NEXT LOWEST-CPU PEER:</span>
              <span className="text-[#EAF3FF] font-semibold">
                {lowestPeer
                  ? `${lowestPeer.label} (:${lowestPeer.port}) · ${lowestPeer.cpu.toFixed(1)}%`
                  : 'NONE ONLINE'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void onDispatchTask(workloadId, currentParam, simulateDrop)}
              disabled={isBusy || onlinePeers.length === 0}
              className="bp-btn w-full py-3 mt-auto"
              data-active={!isBusy && onlinePeers.length > 0 ? 'true' : undefined}
            >
              {isBusy
                ? `DISPATCHING · ${activeTask?.status}…`
                : `SIGN & DISPATCH ${meta.label}`}
            </button>
          </div>
        </div>

        {/* Right: Live Execution Output, Hop Trace & HMAC-SHA256 */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {/* Active or Latest Execution Result Frame */}
          <div className="bp-frame">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#9FC6FF] px-3 py-2 font-mono text-[11px]">
              <span className="font-semibold uppercase tracking-[0.12em]">
                EXECUTION RESULT &amp; CRYPTOGRAPHIC ENVELOPE
              </span>
              <span className="text-[#9FC6FF]">
                {activeTask && isBusy
                  ? activeTask.status
                  : latestRun
                    ? `TASK ${latestRun.taskId.slice(0, 8)}`
                    : 'AWAITING DISPATCH'}
              </span>
            </div>

            {!latestRun && !activeTask ? (
              <div className="p-6 text-center font-mono text-[11px] text-[#9FC6FF] bp-crosshatch">
                SELECT A WORKLOAD AND DISPATCH TO EXECUTE REAL COMPUTE &amp; SIGN VIA WEB CRYPTO HMAC-SHA256.
              </div>
            ) : (
              <div className="p-3.5 space-y-4">
                {/* Headline result */}
                {isBusy && activeTask ? (
                  <div className="border border-[#EAF3FF] bp-hatch p-3 font-mono space-y-1.5">
                    <div className="text-[11px] font-semibold text-[#EAF3FF]">
                      [{activeTask.status}] {activeTask.workloadLabel} · {activeTask.paramLabel}
                    </div>
                    <div className="text-[10px] text-[#EAF3FF]">
                      ASSIGNED PEER: {peers.find((p) => p.id === activeTask.assignedId)?.label ?? '--'} ·
                      HEARTBEAT MISSED: {activeTask.heartbeatMissed}/3 · RE-ROUTES:{' '}
                      {activeTask.reRouteCount}
                    </div>
                  </div>
                ) : (
                  latestRun && (
                    <div className="border border-[#EAF3FF] bp-hatch p-3 space-y-2">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="font-display font-bold text-xl sm:text-2xl text-[#EAF3FF] tracking-[0.06em]">
                          {latestRun.resultHeadline}
                        </div>
                        <span className="font-mono text-[11px] text-[#EAF3FF] font-semibold">
                          {latestRun.durationMs.toFixed(2)} MS
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[10px] text-[#EAF3FF] pt-1 border-t border-[rgba(234,243,255,0.3)]">
                        {latestRun.resultDetails.map((line, i) => (
                          <div key={i} className="break-all">
                            {line}
                          </div>
                        ))}
                        <div>
                          WORKER: {latestRun.workerLabel} (:{latestRun.workerPort}) · CPU{' '}
                          {latestRun.cpuBefore.toFixed(1)}% → {latestRun.cpuAfter.toFixed(1)}%
                        </div>
                      </div>
                      {latestRun.reRouteCount > 0 && (
                        <div className="border-t border-dashed border-[#EAF3FF] pt-1.5 font-mono text-[10px] text-[#EAF3FF]">
                          FAILOVER COMPLETE: RE-ROUTED {latestRun.reRouteCount}× AFTER DROPOUT (
                          {latestRun.failedNodeIds.map((id) => `0x${id.slice(0, 6)}`).join(', ')})
                        </div>
                      )}
                    </div>
                  )
                )}

                {/* O(log N) Hop Trace */}
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#9FC6FF] mb-2">
                    ITERATIVE KADEMLIA O(LOG N) HOP TRACE
                  </div>
                  <div className="flex flex-wrap items-stretch gap-2">
                    {(isBusy && activeTask ? activeTask.hops : latestRun?.hops ?? []).map(
                      (hop, i, arr) => (
                        <React.Fragment key={`${hop.nodeId}-${i}`}>
                          <div
                            className={`border px-2.5 py-2 font-mono text-[10px] min-w-[116px] flex-1 ${
                              hop.role === 'SELECTED' || hop.role === 'FAILOVER'
                                ? 'border-[#EAF3FF] bp-hatch-dense'
                                : hop.role === 'FAILED'
                                  ? 'border-dashed border-[#9FC6FF] bp-crosshatch opacity-70'
                                  : 'border-[#9FC6FF]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 font-semibold text-[#EAF3FF]">
                              <span>
                                H{hop.step} · {hop.label}
                              </span>
                              <span className="text-[9px]">{hop.role}</span>
                            </div>
                            <div className="text-[#9FC6FF] text-[9px] mt-0.5">
                              0x{hop.shortId} · :{hop.port}
                            </div>
                            <div className="text-[#EAF3FF] text-[9px] mt-0.5">
                              CPU {Math.round(hop.cpu)}% · B#{hop.bucketIndex}
                            </div>
                          </div>
                          {i < arr.length - 1 && (
                            <div className="flex items-center text-[#9FC6FF] font-mono text-xs select-none">
                              →
                            </div>
                          )}
                        </React.Fragment>
                      )
                    )}
                  </div>
                </div>

                {/* Real Web Crypto HMAC-SHA256 Envelope */}
                <div className="bp-frame-dashed p-2.5 font-mono text-[10px] space-y-1">
                  <div className="flex items-center justify-between text-[#9FC6FF]">
                    <span>HMAC-SHA256 SIGNATURE (WEB CRYPTO API)</span>
                    <span>VERIFIED</span>
                  </div>
                  <div className="text-[#EAF3FF] break-all">
                    SIG: {(isBusy && activeTask ? activeTask.signature : latestRun?.signature) ?? '--'}
                  </div>
                  <div className="text-[#9FC6FF] break-all">
                    CANONICAL:{' '}
                    {(isBusy && activeTask ? activeTask.canonicalPreview : latestRun?.canonicalPreview) ??
                      '--'}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Dispatch History Ledger */}
          <div className="bp-frame">
            <div className="flex items-center justify-between border-b border-[#9FC6FF] px-3 py-2 font-mono text-[11px]">
              <span className="font-semibold uppercase tracking-[0.12em]">DISPATCH LEDGER</span>
              <span className="text-[#9FC6FF]">{history.length} RECORDED</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-[10px]">
                <thead>
                  <tr className="border-b border-[#9FC6FF] text-[#9FC6FF] uppercase text-left">
                    <th className="px-3 py-1.5 font-medium">#</th>
                    <th className="px-3 py-1.5 font-medium">WORKLOAD</th>
                    <th className="px-3 py-1.5 font-medium">WORKER</th>
                    <th className="px-3 py-1.5 font-medium">TIME</th>
                    <th className="px-3 py-1.5 font-medium">FAILOVERS</th>
                    <th className="px-3 py-1.5 font-medium">OUTPUT</th>
                  </tr>
                </thead>
                <tbody>
                  {history.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-3 text-center text-[#9FC6FF]">
                        NO DISPATCHED TASKS YET
                      </td>
                    </tr>
                  ) : (
                    history.slice(0, 6).map((rec, i) => (
                      <tr
                        key={rec.taskId}
                        className="border-b border-[rgba(159,198,255,0.22)] last:border-b-0"
                      >
                        <td className="px-3 py-2 text-[#9FC6FF]">
                          {String(history.length - i).padStart(2, '0')}
                        </td>
                        <td className="px-3 py-2 text-[#EAF3FF] font-semibold whitespace-nowrap">
                          {rec.workloadLabel}
                        </td>
                        <td className="px-3 py-2 text-[#EAF3FF] whitespace-nowrap">
                          {rec.workerLabel} (:{rec.workerPort})
                        </td>
                        <td className="px-3 py-2 text-[#EAF3FF] whitespace-nowrap">
                          {rec.durationMs.toFixed(1)} ms
                        </td>
                        <td className="px-3 py-2 text-[#9FC6FF] whitespace-nowrap">
                          {rec.reRouteCount > 0 ? `${rec.reRouteCount}× RE-ROUTE` : '0'}
                        </td>
                        <td className="px-3 py-2 text-[#EAF3FF] whitespace-nowrap">
                          {rec.resultHeadline}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
