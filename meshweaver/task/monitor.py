"""
Task Execution Heartbeat Monitor and Fault Tolerance Re-assignment Manager.
"""

import asyncio
import logging
import time
import uuid
from typing import Any, Callable, Dict, List, Optional
from meshweaver.dht.node_id import NodeID
from meshweaver.gossip.engine import GossipEngine, PeerTelemetry
from meshweaver.task.router import TaskRouter
from meshweaver.task.serializer import TaskSerializer
from meshweaver.transport.message import Message, MessageType
from meshweaver.transport.protocol import AsyncTransport

logger = logging.getLogger("meshweaver.monitor")


class TaskStatus:
    SUBMITTED = "SUBMITTED"
    ROUTED = "ROUTED"
    RUNNING = "RUNNING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    RE_ROUTED = "RE_ROUTED"


class ManagedTask:
    """Represents a submitted workload managed by origin node with heartbeat monitoring."""

    def __init__(self, task_id: str, func: Callable, args: tuple, kwargs: dict):
        self.task_id = task_id
        self.func = func
        self.args = args
        self.kwargs = kwargs
        self.status = TaskStatus.SUBMITTED
        self.assigned_node: Optional[PeerTelemetry] = None
        self.failed_nodes: List[NodeID] = []
        self.result: Any = None
        self.error: str = ""
        self.submission_time = time.time()
        self.completion_time: Optional[float] = None
        self.re_route_count = 0


class TaskMonitor:
    """Monitors task heartbeats and automatically re-routes work if worker nodes crash."""

    def __init__(
        self,
        own_node_id: NodeID,
        transport: AsyncTransport,
        router: TaskRouter,
        heartbeat_interval: float = 1.0,
        max_missed_heartbeats: int = 3
    ):
        self.own_node_id = own_node_id
        self.transport = transport
        self.router = router
        self.heartbeat_interval = heartbeat_interval
        self.max_missed_heartbeats = max_missed_heartbeats

        self.active_tasks: Dict[str, ManagedTask] = {}
        self.transport.register_handler(MessageType.HEARTBEAT, self._handle_heartbeat)

    def _handle_heartbeat(self, msg: Message, addr):
        """Respond to incoming heartbeat PING from worker/originator."""
        resp = msg.create_response(MessageType.HEARTBEAT_ACK, {"status": "alive"})
        asyncio.create_task(self.transport.send_udp_message(msg.sender_ip, msg.sender_port, resp))

    async def execute_task_with_failover(self, func: Callable, args: tuple = (), kwargs: dict = None) -> Any:
        """
        Submit a task to the mesh. Routes to lowest CPU node, monitors heartbeats,
        and automatically re-routes to a secondary node if the worker crashes mid-task.
        """
        kwargs = kwargs or {}
        task_id = str(uuid.uuid4())
        managed_task = ManagedTask(task_id, func, args, kwargs)
        self.active_tasks[task_id] = managed_task

        try:
            while managed_task.status not in (TaskStatus.COMPLETED, TaskStatus.FAILED):
                # 1. Select optimal worker node excluding previously failed nodes
                worker = self.router.select_target_worker(excluded_nodes=managed_task.failed_nodes)
                if not worker:
                    managed_task.status = TaskStatus.FAILED
                    managed_task.error = "No available active worker nodes in mesh."
                    raise RuntimeError(managed_task.error)

                managed_task.assigned_node = worker
                managed_task.status = TaskStatus.ROUTED
                logger.info(f"Task '{task_id[:8]}' assigned to worker node {worker.node_id.short_hex()} (attempt #{managed_task.re_route_count + 1})")

                # 2. Package task payload
                serialized_task = TaskSerializer.serialize_task(func, args, kwargs)
                submit_msg = Message(
                    MessageType.TASK_SUBMIT,
                    self.own_node_id,
                    self.transport.ip,
                    self.transport.udp_port,
                    payload={"task_id": task_id, "serialized_task": serialized_task}
                )

                # 3. Create parallel heartbeat monitor task
                heartbeat_stop_evt = asyncio.Event()
                heartbeat_failed_evt = asyncio.Event()

                heartbeat_task = asyncio.create_task(
                    self._monitor_worker_heartbeats(worker, heartbeat_stop_evt, heartbeat_failed_evt)
                )

                try:
                    managed_task.status = TaskStatus.RUNNING
                    # Dispatch TCP stream task execution request
                    dispatch_coro = self.transport.send_tcp_message(
                        worker.ip,
                        worker.tcp_port,
                        submit_msg,
                        timeout=30.0
                    )
                    hb_failed_coro = heartbeat_failed_evt.wait()

                    # Wait for either completion or heartbeat failure detection
                    done, pending = await asyncio.wait(
                        [asyncio.create_task(dispatch_coro), asyncio.create_task(hb_failed_coro)],
                        return_when=asyncio.FIRST_COMPLETED
                    )

                    for p in pending:
                        p.cancel()

                    if heartbeat_failed_evt.is_set():
                        logger.warning(f"WORKER CRASH DETECTED: Node {worker.node_id.short_hex()} missed heartbeats. Initiating task re-routing...")
                        managed_task.failed_nodes.append(worker.node_id)
                        managed_task.status = TaskStatus.RE_ROUTED
                        managed_task.re_route_count += 1
                        continue

                    # Retrieve result message
                    result_msg = await done.pop()
                    heartbeat_stop_evt.set()

                    if result_msg.msg_type == MessageType.TASK_RESULT:
                        payload = result_msg.payload
                        if payload.get("success", True):
                            final_res = TaskSerializer.deserialize_result(payload)
                            managed_task.result = final_res
                            managed_task.status = TaskStatus.COMPLETED
                            managed_task.completion_time = time.time()
                            logger.info(f"Task '{task_id[:8]}' completed successfully!")
                            return final_res
                        else:
                            managed_task.status = TaskStatus.FAILED
                            managed_task.error = payload.get("error", "Unknown remote error")
                            raise RuntimeError(f"Remote Task Error: {managed_task.error}")

                except (asyncio.TimeoutError, ConnectionRefusedError, OSError) as net_err:
                    logger.warning(f"Worker node {worker.node_id.short_hex()} network connection failed: {net_err}. Re-routing task...")
                    managed_task.failed_nodes.append(worker.node_id)
                    managed_task.status = TaskStatus.RE_ROUTED
                    managed_task.re_route_count += 1

                finally:
                    heartbeat_stop_evt.set()
                    if not heartbeat_task.done():
                        heartbeat_task.cancel()

            if managed_task.status == TaskStatus.FAILED:
                raise RuntimeError(managed_task.error)

        finally:
            self.active_tasks.pop(task_id, None)

    async def _monitor_worker_heartbeats(self, worker: PeerTelemetry, stop_evt: asyncio.Event, failed_evt: asyncio.Event):
        """Periodic heartbeat pinger to worker node during active task execution."""
        missed = 0
        while not stop_evt.is_set():
            await asyncio.sleep(self.heartbeat_interval)
            if stop_evt.is_set():
                break

            hb_msg = Message(MessageType.HEARTBEAT, self.own_node_id, self.transport.ip, self.transport.udp_port)
            try:
                resp = await self.transport.send_rpc_request(worker.ip, worker.port, hb_msg, timeout=0.8)
                if resp and resp.msg_type == MessageType.HEARTBEAT_ACK:
                    missed = 0
                else:
                    missed += 1
            except Exception:
                missed += 1

            if missed >= self.max_missed_heartbeats:
                logger.error(f"Worker {worker.node_id.short_hex()} missed {missed} heartbeats!")
                failed_evt.set()
                break
