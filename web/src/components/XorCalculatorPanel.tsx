import React from 'react';
import { computeXorAnalysis, MAX_NODES } from '../lib/kademlia';
import type { ActiveTaskState, LogEntry, MeshPeer } from '../lib/types';

interface XorCalculatorPanelProps {
  peers: MeshPeer[];
  selectedId: string;
  compareId: string;
  activeTask: ActiveTaskState | null;
  logs: LogEntry[];
  onSelectA: (id: string) => void;
  onSelectB: (id: string) => void;
  onAddNode: () => void;
  onSpikeCpu: () => void;
  onKillNode: () => void;
  onRestoreNode: () => void;
  onTriggerGossip: () => void;
}

export const XorCalculatorPanel: React.FC<XorCalculatorPanelProps> = ({
  peers,
  selectedId,
  compareId,
  activeTask,
  logs,
  onSelectA,
  onSelectB,
  onAddNode,
  onSpikeCpu,
  onKillNode,
  onRestoreNode,
  onTriggerGossip,
}) => {
  const peerA = peers.find((p) => p.id === selectedId) ?? peers[0];
  const peerB = peers.find((p) => p.id === compareId) ?? peers[1] ?? peers[0];
  const xor = computeXorAnalysis(peerA.id, peerB.id);

  return (
    <div className="flex flex-col gap-4">
      {/* Node Control & Chaos Box */}
      <div className="bp-frame">
        <div className="flex items-center justify-between border-b border-[#9FC6FF] px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="bp-circle-num">01</span>
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em]">
              NODE &amp; CHAOS CONTROLS
            </span>
          </div>
          <span className="font-mono text-[10px] uppercase text-[#9FC6FF]">
            {peers.length}/{MAX_NODES} NODES
          </span>
        </div>

        <div className="p-3 space-y-3">
          {/* Selected Node readout */}
          <div className="bp-frame-dashed p-2.5 font-mono text-[11px] space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[#EAF3FF] font-semibold">
                {peerA.label} // 127.0.0.1:{peerA.port}
              </span>
              <span className="text-[#9FC6FF]">
                [{peerA.status}]
              </span>
            </div>
            <div className="text-[10px] text-[#9FC6FF] break-all">
              ID: {peerA.id}
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1 text-[10px]">
              <div>
                <div className="text-[#9FC6FF]">CPU</div>
                <div className="text-[#EAF3FF] font-semibold">
                  {peerA.status === 'OFFLINE' ? '--' : `${peerA.cpu.toFixed(1)}%`}
                </div>
              </div>
              <div>
                <div className="text-[#9FC6FF]">RAM FREE</div>
                <div className="text-[#EAF3FF] font-semibold">
                  {peerA.status === 'OFFLINE' ? '--' : `${Math.round(peerA.ramAvailMb)} MB`}
                </div>
              </div>
              <div>
                <div className="text-[#9FC6FF]">TCP</div>
                <div className="text-[#EAF3FF] font-semibold">:{peerA.tcpPort}</div>
              </div>
            </div>
          </div>

          {/* Action buttons */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onAddNode}
              disabled={peers.length >= MAX_NODES}
              className="bp-btn"
            >
              + ADD NODE
            </button>
            <button type="button" onClick={onTriggerGossip} className="bp-btn bp-btn-dashed">
              GOSSIP ROUND
            </button>
            <button
              type="button"
              onClick={onSpikeCpu}
              disabled={peerA.status === 'OFFLINE'}
              className="bp-btn"
            >
              SPIKE CPU LOAD
            </button>
            {peerA.status === 'OFFLINE' ? (
              <button type="button" onClick={onRestoreNode} className="bp-btn" data-active="true">
                RESTORE NODE
              </button>
            ) : (
              <button type="button" onClick={onKillNode} className="bp-btn">
                KILL NODE
              </button>
            )}
          </div>

          {/* Active Watchdog Indicator */}
          {activeTask &&
            (activeTask.status === 'RUNNING' ||
              activeTask.status === 'RE_ROUTING' ||
              activeTask.status === 'ROUTING') && (
              <div className="border border-[#EAF3FF] bp-hatch p-2 font-mono text-[10px] space-y-1">
                <div className="flex justify-between font-semibold text-[#EAF3FF]">
                  <span>WATCHDOG · {activeTask.status}</span>
                  <span>MISS {activeTask.heartbeatMissed}/3</span>
                </div>
                <div className="text-[#EAF3FF]">
                  JOB {activeTask.workloadLabel} ON{' '}
                  {peers.find((p) => p.id === activeTask.assignedId)?.label ?? '--'}
                </div>
              </div>
            )}
        </div>
      </div>

      {/* Real 160-Bit XOR Distance Calculator */}
      <div className="bp-frame">
        <div className="flex items-center justify-between border-b border-[#9FC6FF] px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="bp-circle-num">02</span>
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em]">
              160-BIT XOR DISTANCE
            </span>
          </div>
          <span className="font-mono text-[10px] text-[#9FC6FF]">d(x,y) = x ⊕ y</span>
        </div>

        <div className="p-3 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="block font-mono text-[10px] text-[#9FC6FF] mb-1">NODE [A]</span>
              <select
                className="bp-input"
                value={peerA.id}
                onChange={(e) => onSelectA(e.target.value)}
              >
                {peers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} (:{p.port})
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="block font-mono text-[10px] text-[#9FC6FF] mb-1">NODE [B]</span>
              <select
                className="bp-input"
                value={peerB.id}
                onChange={(e) => onSelectB(e.target.value)}
              >
                {peers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} (:{p.port})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="bp-frame p-2 text-center bp-hatch">
              <div className="font-mono text-[9px] text-[#9FC6FF]">K-BUCKET</div>
              <div className="font-display font-bold text-lg text-[#EAF3FF] leading-tight">
                {xor.isIdentical ? 'SELF' : `#${xor.bucketIndex}`}
              </div>
            </div>
            <div className="bp-frame p-2 text-center">
              <div className="font-mono text-[9px] text-[#9FC6FF]">LEAD 0-BITS</div>
              <div className="font-display font-bold text-lg text-[#EAF3FF] leading-tight">
                {xor.leadingZeroBits}
              </div>
            </div>
            <div className="bp-frame p-2 text-center">
              <div className="font-mono text-[9px] text-[#9FC6FF]">COMMON HEX</div>
              <div className="font-display font-bold text-lg text-[#EAF3FF] leading-tight">
                {xor.commonPrefixHex}
              </div>
            </div>
          </div>

          <div className="font-mono text-[10px] space-y-1">
            <div className="text-[#9FC6FF]">HEX XOR DISTANCE (160-BIT):</div>
            <div className="bp-frame-dashed px-2 py-1.5 text-[#EAF3FF] break-all tracking-[0.06em]">
              0x{xor.hexDistance}
            </div>
            <div className="text-[#9FC6FF] pt-1">MSB 32-BIT BINARY PREFIX:</div>
            <div className="text-[#EAF3FF] tracking-[0.05em] text-[10px]">{xor.binaryPreview}</div>
          </div>
        </div>
      </div>

      {/* Live Event Ledger */}
      <div className="bp-frame">
        <div className="flex items-center justify-between border-b border-[#9FC6FF] px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="bp-circle-num">03</span>
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em]">
              TELEMETRY &amp; WATCHDOG LOG
            </span>
          </div>
          <span className="font-mono text-[10px] text-[#9FC6FF]">LIVE</span>
        </div>
        <div className="max-h-44 overflow-y-auto p-2.5 space-y-1.5 font-mono text-[10px]">
          {logs.slice(0, 14).map((entry) => (
            <div
              key={entry.id}
              className="flex gap-2 border-b border-[rgba(159,198,255,0.2)] pb-1 last:border-b-0"
            >
              <span className="text-[#9FC6FF] shrink-0">{entry.time}</span>
              <span className="text-[#EAF3FF] font-semibold shrink-0">[{entry.tag}]</span>
              <span className="text-[#EAF3FF] opacity-90 break-words min-w-0">{entry.message}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
