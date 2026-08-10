"""
Task Router selecting optimal worker node based on mesh CPU load metrics.
"""

import logging
from typing import Callable, Dict, List, Optional, Tuple
from meshweaver.dht.node_id import NodeID
from meshweaver.gossip.engine import GossipEngine, PeerTelemetry
from meshweaver.task.serializer import TaskSerializer

logger = logging.getLogger("meshweaver.router")


class TaskRouter:
    """Selects target peer with the lowest CPU load for work dispatching."""

    def __init__(self, own_node_id: NodeID, gossip_engine: GossipEngine):
        self.own_node_id = own_node_id
        self.gossip_engine = gossip_engine

    def select_target_worker(self, excluded_nodes: Optional[List[NodeID]] = None) -> Optional[PeerTelemetry]:
        """
        Select active node with lowest reported CPU load.
        Optionally excludes specific failed NodeIDs for failover re-routing.
        """
        excluded = set(excluded_nodes or [])
        telemetry_map = self.gossip_engine.get_active_telemetry()

        eligible = [t for nid, t in telemetry_map.items() if nid not in excluded]
        if not eligible:
            logger.warning("No eligible worker nodes found in gossip map.")
            return None

        # Sort by CPU load ascending (break ties with available RAM descending)
        eligible.sort(key=lambda t: (t.cpu_load, -t.ram_available_mb))
        selected = eligible[0]
        logger.info(f"TaskRouter selected target node {selected.node_id.short_hex()} (CPU={selected.cpu_load:.1f}%)")
        return selected
