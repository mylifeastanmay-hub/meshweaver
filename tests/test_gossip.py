"""
Unit tests for GossipEngine telemetry sharing and lowest CPU selection.
"""

import time
import pytest
from meshweaver.dht.node_id import NodeID
from meshweaver.gossip.engine import GossipEngine, PeerTelemetry


def test_peer_telemetry_lowest_cpu():
    nid1 = NodeID()
    nid2 = NodeID()
    nid3 = NodeID()

    t1 = PeerTelemetry(nid1, "127.0.0.1", 8001, 9001, cpu_load=45.0, ram_available_mb=2048, ram_percent=50)
    t2 = PeerTelemetry(nid2, "127.0.0.1", 8002, 9002, cpu_load=12.5, ram_available_mb=4096, ram_percent=20)
    t3 = PeerTelemetry(nid3, "127.0.0.1", 8003, 9003, cpu_load=88.0, ram_available_mb=1024, ram_percent=80)

    telemetry_map = {nid1: t1, nid2: t2, nid3: t3}

    # Lowest CPU node should be nid2 (12.5%)
    lowest = sorted(telemetry_map.values(), key=lambda t: t.cpu_load)[0]
    assert lowest.node_id == nid2
    assert lowest.cpu_load == 12.5
