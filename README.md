# MeshWeaver: Zero-Dependency P2P Async Task Broker

> **Pure Python Decentralized Compute Mesh for Edge Computing Environments**

---

## 🌟 Overview

**MeshWeaver** is a zero-dependency, peer-to-peer (P2P) asynchronous task queue built in 100% pure Python using `asyncio` and a Kademlia Distributed Hash Table (DHT). Designed specifically for edge computing clusters (such as Raspberry Pis or micro-servers), MeshWeaver eliminates central message brokers like Redis or RabbitMQ and single points of failure.

When a node submits a compute task, the network cryptographically negotiates and routes the workload to the peer with the lowest reported CPU load. If the assigned worker node crashes mid-task, heartbeat monitors detect the failure and instantly re-route the task to another healthy node.

---

## 🏗️ Core Architecture & Key Modules

1. **Async Networking (`asyncio` & sockets)**: Non-blocking UDP datagrams for RPCs/Gossip and TCP stream sockets for task execution.
2. **Kademlia DHT (`meshweaver/dht/`)**: 160-bit XOR distance metric, logarithmic K-buckets ($k=20$), dynamic node discovery (`PING`, `FIND_NODE`, `STORE`, `FIND_VALUE`), and iterative lookup.
3. **Gossip Protocol Engine (`meshweaver/gossip/`)**: Anti-entropy rumor spreading broadcasting local CPU/RAM load metrics to nearest neighbors every 5 seconds.
4. **Task Serializer (`meshweaver/task/serializer.py`)**: Packaging dynamic Python functions, lambdas, and arguments using `cloudpickle`.
5. **Load-Aware Router & Heartbeat Monitor (`meshweaver/task/`)**: Automated task dispatching to lowest-CPU nodes and instant crash detection failover.
6. **Cryptographic Security (`meshweaver/transport/security.py`)**: HMAC-SHA256 request signing and nonce anti-replay protection.
7. **Live CLI TUI Dashboard (`meshweaver/dashboard/cli.py`)**: Built with `rich` to visualize real-time topology, node health, and gossip telemetry.

---

## 🚀 Quickstart

### 1. Installation

```bash
git clone https://github.com/mylifeastanmay-hub/meshweaver.git
cd meshweaver
pip install -e .
```

### 2. Running a Peer Node with Live TUI Dashboard

```bash
meshweaver start --port 8000 --dashboard
```

To join an existing mesh, pass the `--bootstrap` parameter:

```bash
meshweaver start --port 8001 --bootstrap 127.0.0.1:8000 --dashboard
```

### 3. Submitting Tasks Programmatically

```python
import asyncio
from meshweaver import MeshNode

def compute_pi(samples: int = 500000) -> float:
    import random
    inside = sum(1 for _ in range(samples) if random.random()**2 + random.random()**2 <= 1.0)
    return 4.0 * inside / samples

async def main():
    node = MeshNode(port=8000)
    await node.start()
    
    # Task automatically routes to node with lowest CPU load
    result = await node.submit_task(compute_pi, 1000000)
    print(f"Computed Pi: {result}")
    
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
