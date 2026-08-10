"""
Unit tests for TaskSerializer function packaging and execution.
"""

import pytest
from meshweaver.task.serializer import TaskSerializer


def sample_add(a: int, b: int) -> int:
    return a + b


def test_serialize_function_and_execute():
    payload = TaskSerializer.serialize_task(sample_add, args=(15, 27))
    func, args, kwargs = TaskSerializer.deserialize_task(payload)

    result = func(*args, **kwargs)
    assert result == 42


def test_serialize_lambda_function():
    multiply = lambda x, y: x * y
    payload = TaskSerializer.serialize_task(multiply, args=(6, 7))
    func, args, kwargs = TaskSerializer.deserialize_task(payload)

    assert func(*args, **kwargs) == 42


def test_serialize_result_and_error():
    # Successful result payload
    res_payload = TaskSerializer.serialize_result({"computed": [1, 2, 3]}, execution_time=0.12)
    val = TaskSerializer.deserialize_result(res_payload)
    assert val == {"computed": [1, 2, 3]}

    # Failure payload
    err_payload = TaskSerializer.serialize_result(None, error="ValueError: invalid input")
    with pytest.raises(RuntimeError) as exc_info:
        TaskSerializer.deserialize_result(err_payload)
    assert "ValueError: invalid input" in str(exc_info.value)
