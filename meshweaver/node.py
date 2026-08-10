"""
Unified MeshNode facade binding DHT, Transport, Gossip, Executor, and Monitor.
"""

import asyncio
import logging
from typing import Any, Callable, Dict, Optional, Tuple
from meshweaver.dht.kbucket import Contact
from meshweaver.dht.node_id import NodeID
from meshweaver.dht.protocol import KademliaDHT
from meshweaver.dht.routing_table import RoutingTable
from meshweaver.gossip.engine import GossipEngine, PeerTelemetry
from meshweaver.task.executor import TaskExecutor
from meshweaver.task.monitor import TaskMonitor
from meshweaver.task.router import TaskRouter
from meshweaver.transport.message import Message, MessageType
from meshweaver.transport.protocol import AsyncTransport
from meshweaver.transport.security import SecurityEngine

logger = logging.getLogger("meshweaver.node")


class MeshNode:
    """Decentralized Peer-to-Peer Async Task Execution Node."""

    def __init__(
        self,
        ip: str = "127.0.0.1",
        port: int = 8000,
        tcp_port: Optional[int] = None,
        node_id: Optional[NodeID] = None,
        secret_key: Optional[bytes] = None,
        gossip_interval: float = 5.0
    ):
        self.node_id = node_id or NodeID()
        self.ip = ip
        self.port = port
        self.tcp_port = tcp_port or (port + 1000)

        # 1. Transport & Security
        self.security = SecurityEngine(secret_key=secret_key)
        self.transport = AsyncTransport(
            node_id=self.node_id,
            ip=self.ip,
            udp_port=self.port,
            tcp_port=self.tcp_port,
            security=self.security
        )

        # 2. DHT Routing Table & Kademlia Engine
        self.routing_table = RoutingTable(own_node_id=self.node_id, k=20)
        self.dht = KademliaDHT(
            node_id=self.node_id,
            routing_table=self.routing_table,
            transport=self.transport,
            k=20
        )

        # 3. Gossip Engine
        self.gossip = GossipEngine(
            node_id=self.node_id,
            routing_table=self.routing_table,
            transport=self.transport,
            interval=gossip_interval
        )

        # 4. Task Executor, Router & Monitor
        self.executor = TaskExecutor(max_workers=4)
        self.router = TaskRouter(own_node_id=self.node_id, gossip_engine=self.gossip)
        self.monitor = TaskMonitor(
            own_node_id=self.node_id,
            transport=self.transport,
            router=self.router
        )

        self._is_running = False

    async def start(self):
        """Start node transports, handlers, and background gossip."""
        if self._is_running:
            return

        # Register TCP TASK_SUBMIT handler with Executor
        self.transport.register_handler(MessageType.TASK_SUBMIT, self.executor.handle_task_submit)

        await self.transport.start()
        self.gossip.start()
        self._is_running = True
        logger.info(f"MeshNode {self.node_id.short_hex()} operational at {self.ip}:{self.port} (TCP {self.tcp_port})")

    async def stop(self):
        """Stop node operations and release resources."""
        if not self._is_running:
            return

        self._is_running = False
        self.gossip.stop()
        await self.transport.stop()
        self.executor.shutdown()
        logger.info(f"MeshNode {self.node_id.short_hex()} stopped.")

    async def bootstrap(self, seed_ip: str, seed_port: int) -> bool:
        """Join network via seed node contact."""
        return await self.dht.bootstrap(seed_ip, seed_port)

    async def submit_task(self, func: Callable, *args, **kwargs) -> Any:
        """
        Submit Python workload function to the mesh.
        Cryptographically signed, load-balanced to lowest CPU node, and fault-monitored.
        """
        if not self._is_running:
            raise RuntimeError("MeshNode must be started before submitting tasks.")
        return await self.monitor.execute_task_with_failover(func, args, kwargs)

    def get_mesh_status(self) -> dict:
        """Summary of local node and known mesh network state."""
        load_map = self.gossip.get_active_telemetry()
        cpu, ram_mb, ram_pct = self.gossip.get_system_load()

        return {
            "node_id": self.node_id.hex(),
            "short_id": self.node_id.short_hex(),
            "ip": self.ip,
            "port": self.port,
            "tcp_port": self.tcp_port,
            "local_load": {"cpu_percent": cpu, "ram_available_mb": ram_mb, "ram_percent": ram_pct},
            "routing_table": {
                "buckets": len(self.routing_table.buckets),
                "total_contacts": self.routing_table.total_contacts()
            },
            "active_mesh_peers": len(load_map),
            "peer_list": [t.to_dict() for t in load_map.values()]
        }

    def __repr__(self) -> str:
        return f"MeshNode({self.node_id.short_hex()}@{self.ip}:{self.port})"
