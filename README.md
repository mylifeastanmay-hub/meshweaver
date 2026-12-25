# 🕸️ MeshWeaver: Zero-Dependency P2P Async Task Broker

[![Python](https://img.shields.io/badge/Python-3.11-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://python.org)
[![Networking](https://img.shields.io/badge/Networking-AsyncIO_Sockets-00599C?style=for-the-badge)](https://docs.python.org/3/library/asyncio.html)
[![DHT](https://img.shields.io/badge/Topology-Kademlia_DHT-6366F1?style=for-the-badge)](https://en.wikipedia.org/wiki/Kademlia)
[![Live Workbench](https://img.shields.io/badge/Live_Workbench-meshweaver--dht.vercel.app-173A66?style=for-the-badge)](https://meshweaver-dht.vercel.app)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)

> **Pure Python Decentralized Compute Mesh & Dynamic Load Router for Edge Computing Clusters**

**[Launch Interactive 160-Bit Kademlia DHT Blueprint Workbench →](https://meshweaver-dht.vercel.app)**

**MeshWeaver** is a zero-dependency, peer-to-peer (P2P) asynchronous task broker built in 100% pure Python using `asyncio` and a Kademlia Distributed Hash Table (DHT). Designed specifically for edge computing clusters (micro-servers, edge gateways, robotics, or Raspberry Pis), MeshWeaver completely eliminates centralized message brokers like Redis, Celery, or RabbitMQ.

When a node submits a compute task, the network cryptographically negotiates and dynamically routes the workload to the peer with the lowest reported CPU load. If a worker node drops offline mid-execution, heartbeat gossip monitors detect the dropout within 3 seconds and automatically re-dispatch the task to another healthy peer.

---

## 📐 Interactive Drafting Room Blueprint Workbench (`web/`)

Explore MeshWeaver live in your browser at **[https://meshweaver-dht.vercel.app](https://meshweaver-dht.vercel.app)** — built with **Vite + React 18 + TypeScript + Tailwind CSS** following a strict **Drafting Room** blueprint aesthetic (`#173A66` graph grid, `#9FC6FF` linework, `#EAF3FF` ink, 45° diagonal hatching, `0px` corners, `Saira` + `Spline Sans Mono`).

| Sheet | Module | Live Capabilities |
| :---: | :--- | :--- |
| **01** | **160-Bit Kademlia DHT & P2P Topology** | Interactive SVG ring (`6`–`12` nodes) with Web Crypto SHA-1 40-char hex Node IDs, real `BigInt` XOR distance & k-bucket index calculator, chaos controls (`SPIKE CPU LOAD`, `KILL NODE`, `RESTORE NODE`, `TRIGGER GOSSIP ROUND`), and `<3s` heartbeat watchdog failover. |
| **02** | **Distributed Compute Task Dispatcher** | Real in-browser execution routed to the lowest-CPU peer with `O(log N)` hop trace and real **HMAC-SHA256** payload signing via Web Crypto: **Monte Carlo π**, **Prime Sieve**, **SHA-256 Hash Batch**, and **Matrix Multiplication (`N×N`)**. |
| **03** | **K-Bucket Inspector & Broker Comparison** | Live per-node k-bucket routing table (`k=20`) sorted by XOR distance plus hatched blueprint bar comparison vs **Celery + RabbitMQ** (350 MB RAM, SPOF) and **Redis Queue** (120 MB RAM, SPOF). |
| **04** | **Pure-Python SDK & CLI Reference** | Copy-ready `pip install -e .`, `meshweaver start --dashboard`, async `MeshNode` snippets, and module architecture index. |

Run the web workbench locally:

```bash
cd web
npm install
npm run dev
```

---

## 🏗️ P2P Topology & Dynamic Load Routing

```mermaid
graph TD
    subgraph Decentralized Edge Compute Mesh
        N1[Node 1: Port 8000<br/>CPU: 12% · K-Bucket DHT]
        N2[Node 2: Port 8001<br/>CPU: 78% · K-Bucket DHT]
        N3[Node 3: Port 8002<br/>CPU: 24% · K-Bucket DHT]
        N4[Node 4: Port 8003<br/>CPU: 9% · K-Bucket DHT]
    end
    
    Client[Client / Task Submitter] -->|1. Submit Compute Task| N1
    N1 <-->|Gossip Protocol: Heartbeat & CPU Telemetry| N2
    N2 <-->|Gossip Protocol: Heartbeat & CPU Telemetry| N3
    N3 <-->|Gossip Protocol: Heartbeat & CPU Telemetry| N4
    N4 <-->|Gossip Protocol: Heartbeat & CPU Telemetry| N1
    
    N1 -->|2. Dynamic Route: Lowest CPU Node| N4
    N4 -->|3. Execute Task & Stream Result| N1
    N1 -->|4. Deliver Computed Result| Client
```

---

## 📊 Architecture Comparison: MeshWeaver vs Centralized Brokers

| Architectural Property | MeshWeaver (P2P) | Celery + RabbitMQ | Redis Queue (RQ) |
| :--- | :---: | :---: | :---: |
| **Central Broker Dependency** | **None (Decentralized Mesh)** | Dedicated RabbitMQ / Erlang Cluster | Dedicated Redis Server |
| **Single Point of Failure (SPOF)**| **Zero (Self-Healing DHT)** | High (Broker crash halts workers) | High (Redis instance failure) |
| **Broker Memory Footprint** | **0 MB (Distributed)** | 350+ MB (Erlang VM + Queue) | 120+ MB (Redis Daemon) |
| **Worker Discovery** | **Automatic (Kademlia 160-bit XOR)**| Static URL Configuration | Static URL Configuration |
| **Load-Aware Routing** | **Dynamic (Real-time CPU/RAM Gossip)**| Round-Robin / Prefetch Count | FIFO / Simple Queue |
| **Worker Dropout Failover** | **Automatic (<3s Heartbeat Re-route)**| Manual task timeout / Ack retry | Visibility timeout retry |
| **External Dependencies** | **0 (Pure Python Standard Library)** | AMQP, C-libs, Erlang | C-redis, hiredis |

---

## 🧩 Core Architectural Modules

1. **Async Networking (`asyncio` & sockets)**: Non-blocking UDP datagrams for RPCs/Gossip and streaming TCP sockets for dynamic task transmission.
2. **Kademlia DHT (`meshweaver/dht/`)**: 160-bit XOR metric distance space, logarithmic K-buckets ($k=20$), dynamic node discovery (`PING`, `FIND_NODE`, `STORE`, `FIND_VALUE`), and iterative alpha-concurrency lookups.
3. **Gossip Protocol Engine (`meshweaver/gossip/`)**: Anti-entropy rumor spreading algorithm broadcasting local CPU/RAM load metrics across neighbors.
4. **Task Serializer (`meshweaver/task/serializer.py`)**: Safe packing and unpacking of dynamic Python callables, closures, and arguments using `cloudpickle`.
5. **Load-Aware Router & Watchdog (`meshweaver/task/`)**: Autonomous task dispatcher targeting minimum-load nodes with instant worker drop-out failover.
6. **Cryptographic Security (`meshweaver/transport/security.py`)**: HMAC-SHA256 request signing and nonce replay prevention.
7. **Live CLI TUI Dashboard (`meshweaver/dashboard/cli.py`)**: Terminal dashboard built with `rich` displaying live topology, gossip telemetry, and node status.

---

## 🚀 Quickstart

### 1. Installation

```bash
# Clone the repository
git clone https://github.com/mylifeastanmay-hub/meshweaver.git
cd meshweaver

# Install in editable mode
pip install -e .
```

### 2. Running a Peer Node with Live TUI Dashboard

```bash
# Start Node 1 (Bootstrap seed)
meshweaver start --port 8000 --dashboard
```

Join additional nodes into the compute cluster:
```bash
# Start Node 2 connected to Node 1
meshweaver start --port 8001 --bootstrap 127.0.0.1:8000 --dashboard
```

### 3. Submitting Tasks Programmatically

```python
import asyncio
from meshweaver import MeshNode

def compute_pi(samples: int = 1000000) -> float:
    import random
    inside = sum(1 for _ in range(samples) if random.random()**2 + random.random()**2 <= 1.0)
    return 4.0 * inside / samples

async def main():
    node = MeshNode(port=8000)
    await node.start()
    
    # Task automatically routes across the mesh to the node with the lowest CPU load
    result = await node.submit_task(compute_pi, 5000000)
    print(f"Computed Pi on Mesh: {result}")
    
    await node.stop()

if __name__ == "__main__":
    asyncio.run(main())
```

---

## 🧪 10-Node Local Mesh Simulation & Audit

Run the end-to-end simulation audit to test 10 local peer nodes, dynamic discovery, workload execution, and worker node dropout failover:

```bash
python run_mesh_simulation.py
```

---

## 📋 Running Unit Tests

```bash
pytest -v
```

---

## 👤 Author

**Tanmay Atul Dhoot**  
- **Program:** B.Tech in Artificial Intelligence & Machine Learning (AIML)  
- **Institution:** SVKM's NMIMS Shirpur  
- **GitHub:** [@mylifeastanmay-hub](https://github.com/mylifeastanmay-hub)