import React, { useState } from 'react';
import { DimensionHeading } from './BlueprintPrimitives';

interface SnippetBlock {
  num: string;
  title: string;
  lang: string;
  code: string;
}

const SNIPPETS: SnippetBlock[] = [
  {
    num: '01',
    title: 'INSTALL EDITABLE PACKAGE',
    lang: 'SHELL',
    code: `git clone https://github.com/mylifeastanmay-hub/meshweaver.git
cd meshweaver
pip install -e .`,
  },
  {
    num: '02',
    title: 'START PEER NODE & LIVE TUI DASHBOARD',
    lang: 'CLI',
    code: `# Bootstrap seed node on UDP 8000 / TCP 9000
meshweaver start --port 8000 --dashboard

# Join secondary peer node into the Kademlia mesh
meshweaver start --port 8001 --bootstrap 127.0.0.1:8000 --dashboard`,
  },
  {
    num: '03',
    title: 'ASYNC MESHNODE TASK SUBMISSION',
    lang: 'PYTHON',
    code: `import asyncio
from meshweaver import MeshNode

def compute_pi(samples: int = 1_000_000) -> float:
    import random
    inside = sum(
        1 for _ in range(samples)
        if random.random()**2 + random.random()**2 <= 1.0
    )
    return 4.0 * inside / samples

async def main():
    node = MeshNode(port=8000)
    await node.start()
    result = await node.submit_task(compute_pi, 5_000_000)
    print(f"Computed Pi on Mesh: {result}")
    await node.stop()

asyncio.run(main())`,
  },
  {
    num: '04',
    title: '10-NODE SIMULATION & TEST SUITE',
    lang: 'SHELL',
    code: `# Run end-to-end 10-node P2P discovery & failover audit
python run_mesh_simulation.py

# Run unit & integration test suite
pytest tests -v`,
  },
];

const CORE_MODULES = [
  ['01', 'meshweaver/dht/', '160-bit XOR NodeID, K-buckets (k=20), iterative lookup RPCs'],
  ['02', 'meshweaver/gossip/', 'Anti-entropy rumor spreading for live CPU & RAM telemetry'],
  ['03', 'meshweaver/task/router.py', 'Dynamic minimum-load peer selector excluding failed workers'],
  ['04', 'meshweaver/task/monitor.py', 'Heartbeat watchdog (<3s) with autonomous task re-dispatch'],
  ['05', 'meshweaver/task/serializer.py', 'Portable callable & closure serialization via cloudpickle'],
  ['06', 'meshweaver/transport/security.py', 'HMAC-SHA256 request signing & nonce anti-replay validator'],
  ['07', 'meshweaver/dashboard/cli.py', 'Terminal TUI displaying live topology & telemetry tables'],
];

export const SdkReferenceSection: React.FC = () => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  return (
    <section id="sheet-sdk" className="scroll-mt-24 pt-12 md:pt-16 pb-12">
      <DimensionHeading
        sheetNo="04"
        title="PURE-PYTHON SDK & CLI REFERENCE"
        measurement="ZERO EXTERNAL BROKER · ASYNCIO + KADEMLIA-160 + HMAC-SHA256"
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {SNIPPETS.map((snip) => {
          const isCopied = copiedId === snip.num;
          return (
            <div key={snip.num} className="bp-frame flex flex-col">
              <div className="flex items-center justify-between gap-2 border-b border-[#9FC6FF] px-3 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="bp-circle-num">{snip.num}</span>
                  <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[#EAF3FF] truncate">
                    {snip.title}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy(snip.num, snip.code)}
                  className="bp-btn py-1 px-2.5 text-[10px]"
                  data-active={isCopied ? 'true' : undefined}
                >
                  {isCopied ? 'COPIED' : `COPY ${snip.lang}`}
                </button>
              </div>
              <pre className="m-0 p-3.5 overflow-x-auto font-mono text-[11px] leading-relaxed text-[#EAF3FF] flex-1">
                <code>{snip.code}</code>
              </pre>
            </div>
          );
        })}
      </div>

      {/* Ruled Core Module Specification List */}
      <div className="bp-frame mt-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#9FC6FF] px-3 py-2 font-mono text-[11px]">
          <span className="font-semibold uppercase tracking-[0.12em]">
            REPOSITORY MODULE SPECIFICATIONS
          </span>
          <a
            href="https://github.com/mylifeastanmay-hub/meshweaver"
            target="_blank"
            rel="noreferrer"
            className="text-[#EAF3FF] underline underline-offset-4 hover:bp-hatch px-1"
          >
            GITHUB.COM/MYLIFEASTANMAY-HUB/MESHWEAVER ↗
          </a>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2">
          {CORE_MODULES.map(([num, path, desc], i) => (
            <div
              key={num}
              className={`flex items-start gap-2.5 px-3 py-2.5 border-b border-[rgba(159,198,255,0.25)] ${
                i % 2 === 0 ? 'md:border-r md:border-r-[rgba(159,198,255,0.25)]' : ''
              }`}
            >
              <span className="bp-circle-num mt-0.5">{num}</span>
              <div className="min-w-0">
                <div className="font-mono text-[11px] font-semibold text-[#EAF3FF] break-all">
                  {path}
                </div>
                <div className="font-mono text-[10px] text-[#9FC6FF] mt-0.5">{desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
