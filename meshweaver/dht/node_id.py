"""
MeshNode 160-bit Identifier and XOR Distance Utilities.
"""

import hashlib
import os
from typing import Union


class NodeID:
    """160-bit Kademlia Node ID supporting XOR distance metric calculation."""

    ID_BIT_LENGTH = 160
    ID_BYTE_LENGTH = 20

    def __init__(self, value: Union[bytes, int, str, None] = None):
        if value is None:
            # Generate random 160-bit ID
            self.bytes = os.urandom(self.ID_BYTE_LENGTH)
        elif isinstance(value, bytes):
            if len(value) != self.ID_BYTE_LENGTH:
                raise ValueError(f"Bytes NodeID must be exactly {self.ID_BYTE_LENGTH} bytes long.")
            self.bytes = value
        elif isinstance(value, int):
            self.bytes = value.to_bytes(self.ID_BYTE_LENGTH, byteorder="big")
        elif isinstance(value, str):
            # Expect hex string
            val_bytes = bytes.fromhex(value)
            if len(val_bytes) != self.ID_BYTE_LENGTH:
                raise ValueError(f"Hex string must represent exactly {self.ID_BYTE_LENGTH} bytes.")
            self.bytes = val_bytes
        else:
            raise TypeError("Unsupported NodeID initializer type.")

        self.int_val = int.from_bytes(self.bytes, byteorder="big")

    @classmethod
    def from_data(cls, data: Union[str, bytes]) -> "NodeID":
        """Generate a NodeID by hashing string/byte input using SHA-1."""
        if isinstance(data, str):
            data = data.encode("utf-8")
        digest = hashlib.sha1(data).digest()
        return cls(digest)

    def distance(self, other: "NodeID") -> int:
        """Calculate 160-bit XOR distance metric: d(x, y) = x ^ y."""
        return self.int_val ^ other.int_val

    def hex(self) -> str:
        """Return 40-character hex string representation."""
        return self.bytes.hex()

    def short_hex(self) -> str:
        """Return shortened 8-character hex string representation for logs/UI."""
        return self.hex()[:8]

    def __xor__(self, other: "NodeID") -> int:
        return self.distance(other)

    def __eq__(self, other: object) -> bool:
        if not isinstance(other, NodeID):
            return False
        return self.bytes == other.bytes

    def __lt__(self, other: "NodeID") -> bool:
        return self.int_val < other.int_val

    def __hash__(self) -> int:
        return hash(self.bytes)

    def __repr__(self) -> str:
        return f"NodeID({self.short_hex()})"
