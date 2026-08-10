"""
Cloudpickle / Pickle Task Serializer for packing dynamic Python functions and arguments.
"""

import base64
import sys
import traceback
from typing import Any, Callable, Dict, Tuple

try:
    import cloudpickle
    SERIALIZER_BACKEND = "cloudpickle"
except ImportError:
    import pickle
    SERIALIZER_BACKEND = "pickle"


class TaskSerializer:
    """Serializes dynamic Python functions, lambdas, and arguments over the wire."""

    @staticmethod
    def serialize_task(func: Callable, args: Tuple = (), kwargs: Dict[str, Any] = None) -> Dict[str, Any]:
        """Serialize callable function and arguments into a portable transport payload dict."""
        kwargs = kwargs or {}
        if SERIALIZER_BACKEND == "cloudpickle":
            serialized_func = cloudpickle.dumps(func)
            serialized_args = cloudpickle.dumps(args)
            serialized_kwargs = cloudpickle.dumps(kwargs)
        else:
            import pickle
            serialized_func = pickle.dumps(func)
            serialized_args = pickle.dumps(args)
            serialized_kwargs = pickle.dumps(kwargs)

        return {
            "backend": SERIALIZER_BACKEND,
            "func_name": getattr(func, "__name__", "<anonymous>"),
            "func_bytes": base64.b64encode(serialized_func).decode("ascii"),
            "args_bytes": base64.b64encode(serialized_args).decode("ascii"),
            "kwargs_bytes": base64.b64encode(serialized_kwargs).decode("ascii")
        }

    @staticmethod
    def deserialize_task(payload: Dict[str, Any]) -> Tuple[Callable, Tuple, Dict[str, Any]]:
        """Deserialize payload back into (callable, args, kwargs)."""
        func_raw = base64.b64decode(payload["func_bytes"].encode("ascii"))
        args_raw = base64.b64decode(payload["args_bytes"].encode("ascii"))
        kwargs_raw = base64.b64decode(payload["kwargs_bytes"].encode("ascii"))

        if payload.get("backend") == "cloudpickle":
            import cloudpickle
            func = cloudpickle.loads(func_raw)
            args = cloudpickle.loads(args_raw)
            kwargs = cloudpickle.loads(kwargs_raw)
        else:
            import pickle
            func = pickle.loads(func_raw)
            args = pickle.loads(args_raw)
            kwargs = pickle.loads(kwargs_raw)

        return func, args, kwargs

    @staticmethod
    def serialize_result(result: Any, error: str = "", execution_time: float = 0.0) -> Dict[str, Any]:
        """Serialize task execution result or error traceback."""
        if SERIALIZER_BACKEND == "cloudpickle":
            import cloudpickle
            res_bytes = cloudpickle.dumps(result)
        else:
            import pickle
            res_bytes = pickle.dumps(result)

        return {
            "backend": SERIALIZER_BACKEND,
            "success": not bool(error),
            "result_bytes": base64.b64encode(res_bytes).decode("ascii"),
            "error": error,
            "execution_time": execution_time
        }

    @staticmethod
    def deserialize_result(payload: Dict[str, Any]) -> Any:
        """Deserialize execution result payload."""
        if not payload.get("success", True):
            raise RuntimeError(f"Remote Task Execution Failed: {payload.get('error')}")

        res_raw = base64.b64decode(payload["result_bytes"].encode("ascii"))
        if payload.get("backend") == "cloudpickle":
            import cloudpickle
            return cloudpickle.loads(res_raw)
        else:
            import pickle
            return pickle.loads(res_raw)
