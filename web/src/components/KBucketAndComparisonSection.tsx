import React from 'react';
import { buildKBucketTable, K_BUCKET_CAPACITY } from '../lib/kademlia';
import type { MeshPeer } from '../lib/types';
import { DimensionHeading } from './BlueprintPrimitives';

interface KBucketAndComparisonSectionProps {
  peers: MeshPeer[];
  selectedId: string;
  onSelectNode: (id: string) => void;
}

const BROKER_BENCHMARKS = [
  {
    idx: '01',
    name: 'CELERY + RABBITMQ',
    ramMb: 350,
    ramLabel: '350 MB CENTRAL BROKER RAM',
    spof: 'HIGH (BROKER CRASH HALTS CLUSTER)',
    deps: 'AMQP, ERLANG VM, C-LIBS',
    discovery: 'STATIC URL CONFIG',
    highlight: false,
  },
  {
    idx: '02',
    name: 'REDIS QUEUE (RQ)',
    ramMb: 120,
    ramLabel: '120 MB CENTRAL BROKER RAM',
    spof: 'HIGH (REDIS INSTANCE FAILURE)',
    deps: 'REDIS DAEMON, HIREDIS',
    discovery: 'STATIC URL CONFIG',
    highlight: false,
  },
  {
    idx: '03',
    name: 'MESHWEAVER (P2P DHT)',
    ramMb: 0,
    ramLabel: '0 MB CENTRAL BROKER RAM',
    spof: 'ZERO (SELF-HEALING DHT)',
    deps: '0 EXTERNAL BROKER DEPS',
    discovery: 'AUTOMATIC 160-BIT XOR',
    highlight: true,
  },
];

const COMPARISON_MATRIX = [
  ['01', 'CENTRAL BROKER', 'NONE (P2P MESH)', 'RABBITMQ / ERLANG', 'REDIS SERVER'],
  ['02', 'SINGLE POINT OF FAILURE', 'ZERO (SELF-HEALING)', 'HIGH (SPOF)', 'HIGH (SPOF)'],
  ['03', 'BROKER MEMORY FOOTPRINT', '0 MB DISTRIBUTED', '350+ MB', '120+ MB'],
  ['04', 'WORKER DISCOVERY', 'AUTO (XOR 160-BIT)', 'STATIC URL', 'STATIC URL'],
  ['05', 'LOAD-AWARE ROUTING', 'REAL-TIME GOSSIP CPU', 'ROUND-ROBIN / PREFETCH', 'FIFO QUEUE'],
  ['06', 'DROPOUT FAILOVER', '<3S HEARTBEAT RE-ROUTE', 'MANUAL ACK TIMEOUT', 'VISIBILITY TIMEOUT'],
  ['07', 'PROTOCOL SECURITY', 'HMAC-SHA256 + NONCE', 'AMQP TLS / CRED', 'AUTH PASSWORD'],
];

export const KBucketAndComparisonSection: React.FC<KBucketAndComparisonSectionProps> = ({
  peers,
  selectedId,
  onSelectNode,
}) => {
  const ownPeer = peers.find((p) => p.id === selectedId) ?? peers[0];
  const entries = buildKBucketTable(ownPeer, peers);

  return (
    <section id="sheet-kbuckets" className="scroll-mt-24 pt-12 md:pt-16">
      <DimensionHeading
        sheetNo="03"
        title="K-BUCKET INSPECTOR & BROKER COMPARISON"
        measurement={`ROUTING TABLE FOR ${ownPeer.label} · K=${K_BUCKET_CAPACITY} · 350 MB VS 120 MB VS 0 MB`}
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Live K-Bucket Routing Table */}
        <div className="xl:col-span-7 bp-frame flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#9FC6FF] px-3 py-2 font-mono text-[11px]">
            <span className="font-semibold uppercase tracking-[0.12em]">
              K-BUCKET ROUTING TABLE // {ownPeer.label} (0x{ownPeer.shortId})
            </span>
            <span className="text-[#9FC6FF]">
              {entries.length} PEERS · SORTED BY XOR DISTANCE
            </span>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full border-collapse font-mono text-[10px]">
              <thead>
                <tr className="border-b border-[#9FC6FF] text-[#9FC6FF] uppercase text-left">
                  <th className="px-3 py-2 font-medium">BUCKET</th>
                  <th className="px-3 py-2 font-medium">PEER</th>
                  <th className="px-3 py-2 font-medium">BIT RANGE</th>
                  <th className="px-3 py-2 font-medium">XOR DISTANCE</th>
                  <th className="px-3 py-2 font-medium">CPU</th>
                  <th className="px-3 py-2 font-medium">GOSSIP</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr
                    key={entry.peer.id}
                    onClick={() => onSelectNode(entry.peer.id)}
                    className="border-b border-[rgba(159,198,255,0.22)] last:border-b-0 hover:bp-hatch cursor-pointer"
                  >
                    <td className="px-3 py-2 text-[#EAF3FF] font-semibold whitespace-nowrap">
                      K-{entry.bucketIndex}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="text-[#EAF3FF] font-semibold">{entry.peer.label}</span>
                      <span className="text-[#9FC6FF] ml-1.5">:{entry.peer.port}</span>
                    </td>
                    <td className="px-3 py-2 text-[#9FC6FF] whitespace-nowrap">
                      {entry.rangeLabel}
                    </td>
                    <td className="px-3 py-2 text-[#EAF3FF] whitespace-nowrap">
                      0x{entry.distanceHex.slice(0, 10)}…
                    </td>
                    <td className="px-3 py-2 text-[#EAF3FF] whitespace-nowrap">
                      {entry.peer.status === 'OFFLINE' ? '--' : `${entry.peer.cpu.toFixed(1)}%`}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span
                        className={`inline-block border px-1.5 py-0.5 text-[9px] ${
                          entry.gossipState === 'FRESH'
                            ? 'border-[#EAF3FF] text-[#EAF3FF]'
                            : 'border-dashed border-[#9FC6FF] text-[#9FC6FF]'
                        }`}
                      >
                        {entry.gossipState}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Hatched Blueprint Bar Comparison */}
        <div className="xl:col-span-5 bp-frame flex flex-col">
          <div className="flex items-center justify-between border-b border-[#9FC6FF] px-3 py-2 font-mono text-[11px]">
            <span className="font-semibold uppercase tracking-[0.12em]">
              BROKER RAM FOOTPRINT
            </span>
            <span className="text-[#9FC6FF]">SCALE: 0–400 MB</span>
          </div>

          <div className="p-4 space-y-5 flex-1 flex flex-col justify-center">
            {BROKER_BENCHMARKS.map((item) => {
              const widthPct = item.ramMb === 0 ? 0 : Math.max(8, (item.ramMb / 380) * 100);
              return (
                <div key={item.name} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`bp-circle-num ${item.highlight ? 'bp-circle-num-active' : ''}`}
                      >
                        {item.idx}
                      </span>
                      <span className="font-semibold text-[#EAF3FF] truncate">{item.name}</span>
                    </div>
                    <span className="text-[#EAF3FF] font-semibold shrink-0">
                      {item.ramMb} MB
                    </span>
                  </div>

                  {/* Hatched blueprint bar */}
                  <div className="relative h-7 w-full border border-[#9FC6FF] flex items-center">
                    {item.ramMb > 0 ? (
                      <div
                        className="h-full border-r border-[#EAF3FF] bp-hatch-dense"
                        style={{ width: `${widthPct}%` }}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center px-2.5 font-mono text-[9.5px] uppercase tracking-[0.1em] text-[#EAF3FF] bp-hatch">
                        ZERO CENTRAL BROKER OVERHEAD · SELF-HEALING DHT
                      </div>
                    )}
                    {/* Tick marks at 100/200/300 MB */}
                    {[26.3, 52.6, 78.9].map((pos) => (
                      <span
                        key={pos}
                        className="pointer-events-none absolute top-0 bottom-0 border-l border-dashed border-[rgba(159,198,255,0.3)]"
                        style={{ left: `${pos}%` }}
                      />
                    ))}
                  </div>

                  <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 font-mono text-[9.5px] text-[#9FC6FF]">
                    <span>SPOF: {item.spof}</span>
                    <span>{item.deps}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Full Architectural Matrix */}
      <div className="bp-frame mt-5 overflow-x-auto">
        <table className="w-full border-collapse font-mono text-[10px]">
          <thead>
            <tr className="border-b border-[#9FC6FF] text-[#9FC6FF] uppercase text-left">
              <th className="px-3 py-2 font-medium w-12">NO.</th>
              <th className="px-3 py-2 font-medium">ARCHITECTURAL PROPERTY</th>
              <th className="px-3 py-2 font-medium text-[#EAF3FF] bp-hatch">MESHWEAVER (P2P)</th>
              <th className="px-3 py-2 font-medium">CELERY + RABBITMQ</th>
              <th className="px-3 py-2 font-medium">REDIS QUEUE (RQ)</th>
            </tr>
          </thead>
          <tbody>
            {COMPARISON_MATRIX.map(([num, prop, mw, celery, rq]) => (
              <tr
                key={num}
                className="border-b border-[rgba(159,198,255,0.22)] last:border-b-0"
              >
                <td className="px-3 py-2">
                  <span className="bp-circle-num">{num}</span>
                </td>
                <td className="px-3 py-2 text-[#9FC6FF] whitespace-nowrap">{prop}</td>
                <td className="px-3 py-2 text-[#EAF3FF] font-semibold bp-hatch whitespace-nowrap">
                  {mw}
                </td>
                <td className="px-3 py-2 text-[#EAF3FF] whitespace-nowrap">{celery}</td>
                <td className="px-3 py-2 text-[#EAF3FF] whitespace-nowrap">{rq}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};
