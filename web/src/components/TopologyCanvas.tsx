import React from 'react';
import { computeTopologyEdges } from '../lib/kademlia';
import type { ActiveTaskState, GossipPulse, MeshPeer } from '../lib/types';

interface TopologyCanvasProps {
  peers: MeshPeer[];
  selectedId: string;
  compareId: string;
  pulses: GossipPulse[];
  activeTask: ActiveTaskState | null;
  onSelectNode: (id: string, isShift: boolean) => void;
}

const VIEW_W = 900;
const VIEW_H = 520;

export const TopologyCanvas: React.FC<TopologyCanvasProps> = ({
  peers,
  selectedId,
  compareId,
  pulses,
  activeTask,
  onSelectNode,
}) => {
  const edges = computeTopologyEdges(peers);
  const peerMap = new Map(peers.map((p) => [p.id, p]));
  const selectedPeer = peerMap.get(selectedId);
  const comparePeer = peerMap.get(compareId);

  // Active route edge keys for visual highlight
  const routeEdgeKeys = new Set<string>();
  if (activeTask && activeTask.hops.length > 1) {
    for (let i = 0; i < activeTask.hops.length - 1; i += 1) {
      const a = activeTask.hops[i].nodeId;
      const b = activeTask.hops[i + 1].nodeId;
      routeEdgeKeys.add(`${a}|${b}`);
      routeEdgeKeys.add(`${b}|${a}`);
    }
  }

  return (
    <div className="bp-frame relative w-full overflow-hidden">
      {/* Top schematic ruler bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#9FC6FF] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em]">
        <div className="flex items-center gap-2">
          <span className="text-[#EAF3FF] font-semibold">FIG 1.1 · 160-BIT XOR RING TOPOLOGY</span>
          <span className="hidden sm:inline text-[#9FC6FF]">// SCALE 1:160-BIT</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[#9FC6FF]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 border border-[#EAF3FF] bp-hatch-dense" />
            <span>SELECTED</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-4 h-0 border-t border-dashed border-[#9FC6FF]" />
            <span>GOSSIP</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 border border-dashed border-[#9FC6FF] bp-crosshatch" />
            <span>OFFLINE</span>
          </span>
        </div>
      </div>

      <div className="relative w-full aspect-[900/520] min-h-[290px]">
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          className="w-full h-full block select-none"
          role="img"
          aria-label="Interactive Kademlia 160-bit DHT topology canvas"
        >
          <defs>
            {/* 45-degree diagonal hatching pattern for selected/active nodes */}
            <pattern
              id="bp-hatch-45"
              width="7"
              height="7"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line x1="0" y1="0" x2="0" y2="7" stroke="#9FC6FF" strokeWidth="2.2" strokeOpacity="0.42" />
            </pattern>
            {/* Dense hatching for active compute worker */}
            <pattern
              id="bp-hatch-dense"
              width="5"
              height="5"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line x1="0" y1="0" x2="0" y2="5" stroke="#EAF3FF" strokeWidth="2" strokeOpacity="0.48" />
            </pattern>
            {/* Crosshatch for offline/killed nodes */}
            <pattern id="bp-crosshatch" width="8" height="8" patternUnits="userSpaceOnUse">
              <path
                d="M0 0L8 8M8 0L0 8"
                stroke="#9FC6FF"
                strokeWidth="0.9"
                strokeOpacity="0.28"
              />
            </pattern>
            <marker
              id="bp-arrow-end"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M0 1L9 5L0 9" fill="none" stroke="#EAF3FF" strokeWidth="1.4" />
            </marker>
          </defs>

          {/* Architectural crosshair & polar guide rings */}
          <g stroke="#9FC6FF" strokeOpacity="0.2" strokeWidth="1">
            <line x1="450" y1="18" x2="450" y2="502" strokeDasharray="4 6" />
            <line x1="30" y1="260" x2="870" y2="260" strokeDasharray="4 6" />
            <ellipse cx="450" cy="260" rx="285" ry="178" fill="none" strokeDasharray="6 6" />
            <ellipse cx="450" cy="260" rx="142" ry="89" fill="none" strokeOpacity="0.16" />
            <ellipse cx="450" cy="260" rx="64" ry="40" fill="none" strokeOpacity="0.22" />
          </g>

          {/* Center drafting reticle annotation */}
          <g className="font-mono" fill="#9FC6FF" fillOpacity="0.7" textAnchor="middle">
            <text x="450" y="255" fontSize="9.5" letterSpacing="1.6">
              KADEMLIA XOR SPACE
            </text>
            <text x="450" y="270" fontSize="8.5" letterSpacing="1.2" fillOpacity="0.55">
              2^160 KEYS · K=20
            </text>
          </g>

          {/* Sparse corner calibration ticks */}
          <g stroke="#9FC6FF" strokeWidth="1" strokeOpacity="0.5">
            <path d="M12 24V12H24" fill="none" />
            <path d="M876 12H888V24" fill="none" />
            <path d="M12 496V508H24" fill="none" />
            <path d="M876 508H888V496" fill="none" />
          </g>

          {/* Peer mesh gossip links */}
          {edges.map(({ a, b, isShortcut }) => {
            const isDeadEdge = a.status === 'OFFLINE' || b.status === 'OFFLINE';
            const isRoute = routeEdgeKeys.has(`${a.id}|${b.id}`);
            const key = `${a.id}-${b.id}`;
            return (
              <line
                key={key}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={isRoute ? '#EAF3FF' : '#9FC6FF'}
                strokeWidth={isRoute ? 1.8 : isShortcut ? 0.9 : 1.1}
                strokeOpacity={isDeadEdge ? 0.16 : isRoute ? 0.95 : isShortcut ? 0.34 : 0.55}
                strokeDasharray={isDeadEdge ? '2 6' : isRoute ? 'none' : '5 5'}
              />
            );
          })}

          {/* Selected XOR measurement vector between Node A and Node B */}
          {selectedPeer && comparePeer && selectedPeer.id !== comparePeer.id && (
            <g>
              <line
                x1={selectedPeer.x}
                y1={selectedPeer.y}
                x2={comparePeer.x}
                y2={comparePeer.y}
                stroke="#EAF3FF"
                strokeWidth="1.5"
                strokeDasharray="8 4"
                markerStart="url(#bp-arrow-end)"
                markerEnd="url(#bp-arrow-end)"
              />
              <g
                transform={`translate(${(selectedPeer.x + comparePeer.x) / 2}, ${
                  (selectedPeer.y + comparePeer.y) / 2 - 12
                })`}
              >
                <rect
                  x="-54"
                  y="-9"
                  width="108"
                  height="17"
                  fill="#173A66"
                  stroke="#EAF3FF"
                  strokeWidth="1"
                />
                <text
                  textAnchor="middle"
                  y="3"
                  fill="#EAF3FF"
                  fontSize="8.5"
                  fontFamily="Spline Sans Mono, monospace"
                  letterSpacing="0.8"
                >
                  XOR({selectedPeer.label}, {comparePeer.label})
                </text>
              </g>
            </g>
          )}

          {/* Active task hop trace path */}
          {activeTask &&
            activeTask.hops.length > 1 &&
            activeTask.hops.slice(0, -1).map((hop, idx) => {
              const nextHop = activeTask.hops[idx + 1];
              const p1 = peerMap.get(hop.nodeId);
              const p2 = peerMap.get(nextHop.nodeId);
              if (!p1 || !p2) return null;
              return (
                <line
                  key={`hop-${idx}`}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="#EAF3FF"
                  strokeWidth="2.2"
                  strokeDasharray="6 4"
                  className="bp-animate-dash"
                  markerEnd="url(#bp-arrow-end)"
                />
              );
            })}

          {/* Animated dashed gossip / task pulse packets */}
          {pulses.map((pulse) => {
            const from = peerMap.get(pulse.fromId);
            const to = peerMap.get(pulse.toId);
            if (!from || !to) return null;
            const pathD = `M ${from.x} ${from.y} L ${to.x} ${to.y}`;
            const size = pulse.kind === 'GOSSIP' ? 4 : 6;
            return (
              <g key={pulse.id} className="bp-packet">
                <line
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke="#EAF3FF"
                  strokeWidth={pulse.kind === 'GOSSIP' ? 0.9 : 1.6}
                  strokeOpacity="0.65"
                  strokeDasharray="4 4"
                />
                <rect
                  width={size * 2}
                  height={size * 2}
                  x={-size}
                  y={-size}
                  fill="#EAF3FF"
                  stroke="#173A66"
                  strokeWidth="1"
                >
                  <animateMotion dur="0.95s" repeatCount="1" path={pathD} fill="freeze" />
                </rect>
              </g>
            );
          })}

          {/* Peer nodes */}
          {peers.map((peer) => {
            const isSelected = peer.id === selectedId;
            const isCompare = peer.id === compareId && compareId !== selectedId;
            const isWorker =
              activeTask?.assignedId === peer.id &&
              (activeTask.status === 'RUNNING' ||
                activeTask.status === 'ROUTING' ||
                activeTask.status === 'RE_ROUTING');
            const isOffline = peer.status === 'OFFLINE';
            const isDegraded = peer.status === 'DEGRADED';

            const w = 104;
            const h = 56;
            const fillPattern = isOffline
              ? 'url(#bp-crosshatch)'
              : isWorker
                ? 'url(#bp-hatch-dense)'
                : isSelected
                  ? 'url(#bp-hatch-45)'
                  : '#173A66';

            const strokeWidth = isSelected || isWorker ? 2 : 1;
            const strokeColor = isSelected || isWorker || isCompare ? '#EAF3FF' : '#9FC6FF';
            const dash = isOffline ? '4 3' : isDegraded ? '7 3' : isCompare ? '6 2' : 'none';

            return (
              <g
                key={peer.id}
                transform={`translate(${peer.x}, ${peer.y})`}
                onClick={(e) => onSelectNode(peer.id, e.shiftKey)}
                className="cursor-pointer group"
                role="button"
                tabIndex={0}
                aria-label={`Select node ${peer.label}, port ${peer.port}, CPU ${Math.round(peer.cpu)}%, status ${peer.status}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectNode(peer.id, e.shiftKey);
                  }
                }}
              >
                {/* Heartbeat pulse ring for active compute worker */}
                {isWorker && !isOffline && (
                  <rect
                    x={-w / 2 - 4}
                    y={-h / 2 - 4}
                    width={w + 8}
                    height={h + 8}
                    fill="none"
                    stroke="#EAF3FF"
                    strokeWidth="1"
                    className="bp-pulse-ring"
                  />
                )}

                {/* Solid opaque backdrop mask to hide grid lines inside node label plate */}
                <rect x={-w / 2} y={-h / 2} width={w} height={h} fill="#173A66" />

                {/* Hatched/outlined main node box */}
                <rect
                  x={-w / 2}
                  y={-h / 2}
                  width={w}
                  height={h}
                  fill={fillPattern}
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                  strokeDasharray={dash}
                />

                {/* Top corner node pin tick marks */}
                <rect x={-w / 2 - 2} y={-h / 2 - 2} width={4} height={4} fill={strokeColor} />
                <rect x={w / 2 - 2} y={-h / 2 - 2} width={4} height={4} fill={strokeColor} />

                {/* Role badge above box */}
                {(isSelected || isCompare || isWorker || isOffline) && (
                  <g transform={`translate(0, ${-h / 2 - 9})`}>
                    <text
                      textAnchor="middle"
                      fill="#EAF3FF"
                      fontSize="8"
                      fontFamily="Spline Sans Mono, monospace"
                      fontWeight="700"
                      letterSpacing="1"
                    >
                      {isWorker
                        ? 'ACTIVE WORKER'
                        : isOffline
                          ? `OFFLINE · HB ${peer.missedHeartbeats}/3`
                          : isSelected
                            ? 'REF NODE [A]'
                            : 'TARGET [B]'}
                    </text>
                  </g>
                )}

                {/* Label & port */}
                <text
                  x={-w / 2 + 7}
                  y={-h / 2 + 15}
                  fill="#EAF3FF"
                  fontSize="10.5"
                  fontFamily="Saira, sans-serif"
                  fontWeight="700"
                  letterSpacing="0.8"
                  textDecoration={isOffline ? 'line-through' : 'none'}
                >
                  {peer.label}
                </text>
                <text
                  x={w / 2 - 7}
                  y={-h / 2 + 15}
                  textAnchor="end"
                  fill="#9FC6FF"
                  fontSize="8.5"
                  fontFamily="Spline Sans Mono, monospace"
                >
                  :{peer.port}
                </text>

                {/* Short 160-bit hex ID */}
                <text
                  x={-w / 2 + 7}
                  y={-h / 2 + 29}
                  fill="#EAF3FF"
                  fillOpacity={isOffline ? 0.48 : 0.9}
                  fontSize="8.5"
                  fontFamily="Spline Sans Mono, monospace"
                >
                  0x{peer.shortId}
                </text>

                {/* CPU load hairline bar */}
                <rect
                  x={-w / 2 + 7}
                  y={h / 2 - 19}
                  width={w - 14}
                  height={6}
                  fill="none"
                  stroke="#9FC6FF"
                  strokeWidth="0.8"
                />
                {!isOffline && (
                  <rect
                    x={-w / 2 + 7}
                    y={h / 2 - 19}
                    width={Math.max(2, ((w - 14) * Math.min(100, peer.cpu)) / 100)}
                    height={6}
                    fill={peer.cpu >= 75 ? '#EAF3FF' : 'url(#bp-hatch-dense)'}
                  />
                )}

                {/* Bottom telemetry readout */}
                <text
                  x={-w / 2 + 7}
                  y={h / 2 - 4}
                  fill="#9FC6FF"
                  fontSize="8"
                  fontFamily="Spline Sans Mono, monospace"
                >
                  {isOffline ? 'NO SIGNAL' : `CPU ${Math.round(peer.cpu)}%`}
                </text>
                <text
                  x={w / 2 - 7}
                  y={h / 2 - 4}
                  textAnchor="end"
                  fill={isOffline ? '#9FC6FF' : '#EAF3FF'}
                  fontSize="7.5"
                  fontFamily="Spline Sans Mono, monospace"
                >
                  {peer.status === 'ONLINE'
                    ? '● OK'
                    : peer.status === 'DEGRADED'
                      ? `◌ ${peer.missedHeartbeats}/3`
                      : '× DEAD'}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Bottom coordinate status bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#9FC6FF] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-[#9FC6FF]">
        <span>CLICK NODE = SET [A] · SHIFT+CLICK OR SELECTOR = SET [B]</span>
        <span>
          {peers.filter((p) => p.status !== 'OFFLINE').length}/{peers.length} PEERS HEALTHY ·
          HEARTBEAT TIMEOUT &lt;3.0S
        </span>
      </div>
    </div>
  );
};
