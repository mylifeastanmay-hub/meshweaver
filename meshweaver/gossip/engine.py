"""
Gossip Protocol Engine for periodic CPU/RAM load dissemination across nearest neighbors.
"""

import asyncio
import logging
import os
import time
from typing import Dict, Optional, Tuple
from meshweaver.dht.node_id import NodeID
from meshweaver.dht.routing_table import RoutingTable
from meshweaver.transport.message import Message, MessageType
from meshweaver.transport.protocol import AsyncTransport

try:
    import psutil
    HAS_PSUTIL = True
except ImportError:
    HAS_PSUTIL = False

logger = logging.getLogger("meshweaver.gossip")


class PeerTelemetry:
    """System load metrics of a peer node in the mesh."""

    def __init__(self, node_id: NodeID, ip: str, port: int, tcp_port: int, cpu_load: float, ram_available_mb: float, ram_percent: float):
        self.node_id = node_id
        self.ip = ip
        self.port = port
        self.tcp_port = tcp_port
        self.cpu_load = cpu_load  # Percentage (0 - 100%)
        self.ram_available_mb = ram_available_mb
        self.ram_percent = ram_percent
        self.last_updated = time.time()

    def update(self, cpu_load: float, ram_available_mb: float, ram_percent: float):
        self.cpu_load = cpu_load
        self.ram_available_mb = ram_available_mb
        self.ram_percent = ram_percent
        self.last_updated = time.time()

    def to_dict(self) -> dict:
        return {
            "node_id": self.node_id.hex(),
            "ip": self.ip,
            "port": self.port,
            "tcp_port": self.tcp_port,
            "cpu_load": self.cpu_load,
            "ram_available_mb": self.ram_available_mb,
            "ram_percent": self.ram_percent,
            "last_updated": self.last_updated
        }

    @classmethod
    def from_dict(cls, data: dict) -> "PeerTelemetry":
        telemetry = cls(
            node_id=NodeID(data["node_id"]),
            ip=data["ip"],
            port=data["port"],
            tcp_port=data["tcp_port"],
            cpu_load=data["cpu_load"],
            ram_available_mb=data["ram_available_mb"],
            ram_percent=data["ram_percent"]
        )
        telemetry.last_updated = data.get("last_updated", time.time())
        return telemetry

    def __repr__(self) -> str:
        return f"PeerTelemetry({self.node_id.short_hex()}, CPU={self.cpu_load:.1f}%, RAM_avail={self.ram_available_mb:.0f}MB)"


class GossipEngine:
    """Anti-entropy Gossip engine broadcasting telemetry and maintaining mesh load map."""

    def __init__(
        self,
        node_id: NodeID,
        routing_table: RoutingTable,
        transport: AsyncTransport,
        interval: float = 5.0,
        node_timeout: float = 20.0
    ):
        self.node_id = node_id
        self.routing_table = routing_table
        self.transport = transport
        self.interval = interval
        self.node_timeout = node_timeout

        self.peer_load_map: Dict[NodeID, PeerTelemetry] = {}
        self._gossip_task: Optional[asyncio.Task] = None
        self._is_running = False

        # Register message handler with transport
        self.transport.register_handler(MessageType.GOSSIP_LOAD, self._handle_gossip_load)

    @staticmethod
    def get_system_load() -> Tuple[float, float, float]:
        """Sample local system load: (cpu_load_pct, ram_available_mb, ram_usage_pct)."""
        if HAS_PSUTIL:
            cpu = psutil.cpu_percent(interval=None)
            mem = psutil.virtual_memory()
            return cpu, mem.available / (1024 * 1024), mem.percent
        else:
            # Fallback estimation using standard library
            try:
                load1, _, _ = os.getloadavg()
                cpu = min(100.0, load1 * 25.0)
            except AttributeError:
                cpu = 15.0  # Default nominal load on platforms without getloadavg
            return cpu, 4096.0, 30.0

    def start(self):
        """Start periodic gossip background loop."""
        if not self._is_running:
            self._is_running = True
            self._gossip_task = asyncio.create_task(self._gossip_loop())
            logger.info(f"GossipEngine started (interval={self.interval}s)")

    def stop(self):
        """Stop gossip background loop."""
        self._is_running = False
        if self._gossip_task:
            self._gossip_task.cancel()

    async def _gossip_loop(self):
        while self._is_running:
            try:
                await self.broadcast_local_telemetry()
                self._prune_stale_peers()
                await asyncio.sleep(self.interval)
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Gossip loop error: {e}", exc_info=True)
                await asyncio.sleep(self.interval)

    async def broadcast_local_telemetry(self):
        """Sample local metrics and broadcast to $k$ nearest neighbors in routing table."""
        cpu, ram_mb, ram_pct = self.get_system_load()

        # Update own telemetry in load map
        own_telemetry = PeerTelemetry(
            node_id=self.node_id,
            ip=self.transport.ip,
            port=self.transport.udp_port,
            tcp_port=self.transport.tcp_port,
            cpu_load=cpu,
            ram_available_mb=ram_mb,
            ram_percent=ram_pct
        )
        self.peer_load_map[self.node_id] = own_telemetry

        # Select target neighbors from routing table
        neighbors = self.routing_table.find_closest_nodes(self.node_id, count=self.routing_table.k)
        if not neighbors:
            return

        # Package load map items to share (anti-entropy rumor spreading)
        active_items = [t.to_dict() for t in self.peer_load_map.values() if time.time() - t.last_updated < self.node_timeout]

        msg = Message(
            MessageType.GOSSIP_LOAD,
            self.node_id,
            self.transport.ip,
            self.transport.udp_port,
            payload={"telemetry_list": active_items}
        )

        for neighbor in neighbors:
            asyncio.create_task(self.transport.send_udp_message(neighbor.ip, neighbor.port, msg))

    def _handle_gossip_load(self, msg: Message, addr: Tuple[str, int]):
        """Receive gossip update, merge telemetry into local load map."""
        items = msg.payload.get("telemetry_list", [])
        now = time.time()

        for item in items:
            t = PeerTelemetry.from_dict(item)
            if t.node_id == self.node_id:
                continue

            existing = self.peer_load_map.get(t.node_id)
            if not existing or t.last_updated > existing.last_updated:
                self.peer_load_map[t.node_id] = t
                # Add/touch contact in routing table
                from meshweaver.dht.kbucket import Contact
                c = Contact(t.node_id, t.ip, t.port, t.tcp_port)
                self.routing_table.add_contact(c)

    def _prune_stale_peers(self):
        """Evict peers from load map that haven't sent gossip in node_timeout seconds."""
        now = time.time()
        stale_ids = [
            nid for nid, telemetry in self.peer_load_map.items()
            if nid != self.node_id and (now - telemetry.last_updated) > self.node_timeout
        ]
        for nid in stale_ids:
            logger.debug(f"Evicting stale gossip peer: {nid.short_hex()}")
            del self.peer_load_map[nid]
            self.routing_table.remove_contact(nid)

    def get_lowest_cpu_node(self) -> Optional[PeerTelemetry]:
        """Find active peer in the mesh with the lowest reported CPU load."""
        active = [
            t for t in self.peer_load_map.values()
            if time.time() - t.last_updated < self.node_timeout
        ]
        if not active:
            return None
        # Sort by CPU load ascending
        active.sort(key=lambda t: t.cpu_load)
        return active[0]

    def get_active_telemetry(self) -> Dict[NodeID, PeerTelemetry]:
        now = time.time()
        return {
            nid: t for nid, t in self.peer_load_map.items()
            if now - t.last_updated < self.node_timeout
        }
