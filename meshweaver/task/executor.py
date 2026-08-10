"""
Asynchronous Worker Task Executor for receiving, running, and returning task results.
"""

import asyncio
import io
import logging
import sys
import time
import traceback
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Callable, Dict, Tuple
from meshweaver.task.serializer import TaskSerializer
from meshweaver.transport.message import Message, MessageType

logger = logging.getLogger("meshweaver.executor")


class TaskExecutor:
    """Async worker execution engine executing serialized tasks in worker thread pools."""

    def __init__(self, max_workers: int = 4):
        self.executor = ThreadPoolExecutor(max_workers=max_workers, thread_name_prefix="meshweaver-worker")

    async def handle_task_submit(self, msg: Message, addr: Tuple[str, int]) -> Message:
        """Handle incoming TASK_SUBMIT over TCP stream, run task, and return TASK_RESULT."""
        task_id = msg.payload.get("task_id", msg.msg_id)
        logger.info(f"Received TASK_SUBMIT '{task_id}' from {addr}")

        start_time = time.time()
        stdout_capture = io.StringIO()
        stderr_capture = io.StringIO()

        try:
            # 1. Deserialize task payload
            task_payload = msg.payload.get("serialized_task")
            if not task_payload:
                raise ValueError("Missing 'serialized_task' payload in TASK_SUBMIT envelope.")

            func, args, kwargs = TaskSerializer.deserialize_task(task_payload)

            # 2. Execute task in thread pool to prevent blocking asyncio loop
            loop = asyncio.get_running_loop()

            def _run_target():
                # Redirect stdout/stderr for logging capture
                old_stdout = sys.stdout
                old_stderr = sys.stderr
                sys.stdout = stdout_capture
                sys.stderr = stderr_capture
                try:
                    return func(*args, **kwargs)
                finally:
                    sys.stdout = old_stdout
                    sys.stderr = old_stderr

            raw_result = await loop.run_in_executor(self.executor, _run_target)
            exec_time = time.time() - start_time
            logger.info(f"Task '{task_id}' executed successfully in {exec_time:.3f}s")

            # 3. Serialize successful result
            result_payload = TaskSerializer.serialize_result(raw_result, execution_time=exec_time)
            result_payload["task_id"] = task_id
            result_payload["stdout"] = stdout_capture.getvalue()
            result_payload["stderr"] = stderr_capture.getvalue()

            return msg.create_response(MessageType.TASK_RESULT, result_payload)

        except Exception as e:
            exec_time = time.time() - start_time
            error_msg = f"{type(e).__name__}: {str(e)}\n{traceback.format_exc()}"
            logger.error(f"Task '{task_id}' failed during execution: {e}")

            result_payload = TaskSerializer.serialize_result(None, error=error_msg, execution_time=exec_time)
            result_payload["task_id"] = task_id
            result_payload["stdout"] = stdout_capture.getvalue()
            result_payload["stderr"] = stderr_capture.getvalue()

            return msg.create_response(MessageType.TASK_RESULT, result_payload)

    def shutdown(self):
        """Shutdown worker thread pool."""
        self.executor.shutdown(wait=False)
