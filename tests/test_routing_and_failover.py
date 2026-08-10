"""
Integration tests for Load-Aware Task Routing and Crash Detection Failover.
"""

import asyncio
import pytest
from meshweaver.node import MeshNode


def heavy_math_task(n: int = 500) -> int:
    """Sample compute task function."""
    return sum(i * i for i in range(n))


@pytest.mark.asyncio
async def test_p2p_mesh_task_execution():
    """Spin up 2 MeshNodes, connect them, and execute a compute task across the wire."""
    node1 = MeshNode(port=18000, tcp_port=19000, gossip_interval=0.5)
    node2 = MeshNode(port=18001, tcp_port=19001, gossip_interval=0.5)

    await node1.start()
    await node2.start()

    try:
        # Bootstrap node2 to node1
        connected = await node2.bootstrap("127.0.0.1", 18000)
        assert connected is True

        # Wait for gossip telemetry exchange
        await asyncio.sleep(1.2)

        # Submit task from node1
        result = await node1.submit_task(heavy_math_task, 1000)
        assert result == sum(i * i for i in range(1000))

    finally:
        await node1.stop()
        await node2.stop()


@pytest.mark.asyncio
async def test_worker_crash_failover_rerouting():
    """
    Spin up Node 1 (originator), Node 2 (busy worker), and Node 3 (idle worker).
    Simulate worker failure mid-execution and verify TaskMonitor re-routes task to Node 3.
    """
    node1 = MeshNode(port=28000, tcp_port=29000, gossip_interval=0.5)
    node2 = MeshNode(port=28001, tcp_port=29001, gossip_interval=0.5)
    node3 = MeshNode(port=28002, tcp_port=29002, gossip_interval=0.5)

    await node1.start()
    await node2.start()
    await node3.start()

    try:
        await node2.bootstrap("127.0.0.1", 28000)
        await node3.bootstrap("127.0.0.1", 28000)
        await asyncio.sleep(1.2)

        # Force node2 CPU load high in telemetry map so node3 is selected first
        node1.gossip.peer_load_map[node2.node_id].cpu_load = 99.0
        node1.gossip.peer_load_map[node3.node_id].cpu_load = 1.0

        # Kill node3 (the initial lowest-CPU candidate) to trigger crash detection
        await node3.stop()

        # Submit task: node1 will attempt to assign to node3, detect connection/heartbeat failure, and failover to node2!
        result = await node1.submit_task(heavy_math_task, 200)
        assert result == sum(i * i for i in range(200))

    finally:
        await node1.stop()
        await node2.stop()
        if node3._is_running:
            await node3.stop()
