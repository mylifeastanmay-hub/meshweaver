# MeshWeaver v2.0 — Blueprint Workbench PRD

## Goal
Build and deploy a production-ready Interactive 160-Bit Kademlia DHT & P2P Edge Compute Blueprint Workbench in `web/` following the Drafting Room (`制图室`) design system (`#173A66`, `#9FC6FF`, `#EAF3FF`, 45° diagonal hatching, 0px radius, no shadows, Saira + Spline Sans Mono).

## Checklist
- [x] Stage 0: Inspect repository, git status, runtrees, and baseline pytest (`11 passed, 1 pre-existing self-route replay-nonce failure documented`).
- [x] Stage 1: Update `.gitignore` for `node_modules`, `dist`, `.vercel` and scaffold `web/` (Vite + React 18 + TypeScript + Tailwind CSS).
- [x] Stage 2: Implement cryptographic & Kademlia engine (`web/src/lib/kademlia.ts`, `web/src/lib/crypto.ts`, `web/src/lib/workloads.ts`).
- [x] Stage 3: Implement Drafting Room CSS design system & reusable blueprint primitives (corner `+` marks, dimension-line headlines, hatched patterns, circled `01`/`02`/`03` indices, dynamic bottom-right engineering title block).
- [x] Stage 4: Build interactive SVG Kademlia topology canvas, real XOR distance calculator, chaos controls (`SPIKE CPU LOAD`, `KILL NODE`, `RESTORE NODE`, `TRIGGER GOSSIP ROUND`), `<3s` heartbeat watchdog with automatic task failover.
- [x] Stage 5: Build Live Distributed Compute Task Dispatcher with real browser execution (Monte Carlo π, Prime Sieve, SHA-256 Web Crypto batch, Matrix Multiply N×N), `O(log N)` hop trace, and real HMAC-SHA256 payload signature.
- [x] Stage 6: Build K-Bucket Inspector, hatched blueprint Broker Architecture Comparison (Celery+RabbitMQ, Redis Queue, MeshWeaver), and copy-ready Pure-Python SDK & CLI Reference.
- [x] Stage 7: Verify TypeScript + Vite build (`npx tsc --noEmit; npm run build`), wrapped `.bp-hatch*` inside `@layer utilities` for Tailwind v3 hover modifiers; CodeRabbit CLI rate-limited (3 free reviews used).
- [x] Stage 8: Deploy `web/` to Vercel production (`meshweaver-dht`), verify HTTP 200, update `README.md`, commit & push to `origin/main`.
