"""
Transport Message Protocol Envelope and Payload framing.
"""

import json
import time
import uuid
from enum import Enum
from typing import Any, Dict, Optional, Union
from meshweaver.dht.node_id import NodeID


class MessageType(str, Enum):
    # DHT RPCs
    PING = "PING"
    PONG = "PONG"
    FIND_NODE = "FIND_NODE"
    NODES_FOUND = "NODES_FOUND"
    STORE = "STORE"
    STORE_ACK = "STORE_ACK"
    FIND_VALUE = "FIND_VALUE"
    VALUE_FOUND = "VALUE_FOUND"

    # Gossip & Load Telemetry
    GOSSIP_LOAD = "GOSSIP_LOAD"

    # Task Execution & Fault Tolerance
    TASK_SUBMIT = "TASK_SUBMIT"
    TASK_ACCEPT = "TASK_ACCEPT"
    TASK_RESULT = "TASK_RESULT"
    HEARTBEAT = "HEARTBEAT"
    HEARTBEAT_ACK = "HEARTBEAT_ACK"


class Message:
    """Standard RPC message envelope with headers, nonces, and signature placeholder."""

    def __init__(
        self,
        msg_type: Union[MessageType, str],
        sender_id: NodeID,
        sender_ip: str,
        sender_port: int,
        sender_tcp_port: Optional[int] = None,
        msg_id: Optional[str] = None,
        payload: Optional[Dict[str, Any]] = None,
        signature: Optional[str] = None,
        timestamp: Optional[float] = None
    ):
        self.msg_type = MessageType(msg_type)
        self.sender_id = sender_id
        self.sender_ip = sender_ip
        self.sender_port = sender_port
        self.sender_tcp_port = sender_tcp_port or (sender_port + 1000)
        self.msg_id = msg_id or str(uuid.uuid4())
        self.payload = payload if payload is not None else {}
        self.signature = signature or ""
        self.timestamp = timestamp or time.time()

    def to_dict(self) -> Dict[str, Any]:
        return {
            "msg_type": self.msg_type.value,
            "sender_id": self.sender_id.hex(),
            "sender_ip": self.sender_ip,
            "sender_port": self.sender_port,
            "sender_tcp_port": self.sender_tcp_port,
            "msg_id": self.msg_id,
            "payload": self.payload,
            "signature": self.signature,
            "timestamp": self.timestamp
        }

    def serialize(self) -> bytes:
        return json.dumps(self.to_dict()).encode("utf-8")

    @classmethod
    def deserialize(cls, raw_bytes: bytes) -> "Message":
        data = json.loads(raw_bytes.decode("utf-8"))
        return cls(
            msg_type=data["msg_type"],
            sender_id=NodeID(data["sender_id"]),
            sender_ip=data["sender_ip"],
            sender_port=data["sender_port"],
            sender_tcp_port=data.get("sender_tcp_port"),
            msg_id=data["msg_id"],
            payload=data.get("payload", {}),
            signature=data.get("signature", ""),
            timestamp=data.get("timestamp", time.time())
        )

    def create_response(self, response_type: MessageType, payload: Dict[str, Any]) -> "Message":
        return Message(
            msg_type=response_type,
            sender_id=self.sender_id,  # Will be overridden by actual sender when transmitting
            sender_ip=self.sender_ip,
            sender_port=self.sender_port,
            sender_tcp_port=self.sender_tcp_port,
            msg_id=self.msg_id,  # Correlate response with request ID
            payload=payload
        )

    def __repr__(self) -> str:
        return f"Message({self.msg_type.value}, sender={self.sender_id.short_hex()}, id={self.msg_id[:8]})"
