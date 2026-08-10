"""
Kademlia K-Bucket implementation with capacity k=20 and LRU replacement.
"""

import time
from typing import List, Optional, Tuple
from meshweaver.dht.node_id import NodeID


class Contact:
    """Represents a contact peer in the Kademlia network."""

    def __init__(self, node_id: NodeID, ip: str, port: int, tcp_port: Optional[int] = None):
        self.node_id = node_id
        self.ip = ip
        self.port = port
        self.tcp_port = tcp_port or (port + 1000)
        self.last_seen = time.time()

    def touch(self):
        """Update last seen timestamp."""
        self.last_seen = time.time()

    def to_dict(self) -> dict:
        return {
            "node_id": self.node_id.hex(),
            "ip": self.ip,
            "port": self.port,
            "tcp_port": self.tcp_port,
            "last_seen": self.last_seen
        }

    @classmethod
    def from_dict(cls, data: dict) -> "Contact":
        contact = cls(
            node_id=NodeID(data["node_id"]),
            ip=data["ip"],
            port=data["port"],
            tcp_port=data.get("tcp_port")
        )
        contact.last_seen = data.get("last_seen", time.time())
        return contact

    def tuple(self) -> Tuple[str, int]:
        return (self.ip, self.port)

    def __eq__(self, other: object) -> bool:
        if not isinstance(other, Contact):
            return False
        return self.node_id == other.node_id

    def __repr__(self) -> str:
        return f"Contact({self.node_id.short_hex()}@{self.ip}:{self.port})"


class KBucket:
    """A single K-bucket holding up to k contacts."""

    def __init__(self, range_min: int, range_max: int, k: int = 20):
        self.range_min = range_min
        self.range_max = range_max
        self.k = k
        self.contacts: List[Contact] = []
        self.replacement_cache: List[Contact] = []
        self.last_updated = time.time()

    def touch(self):
        self.last_updated = time.time()

    def contains(self, node_id: NodeID) -> bool:
        return any(c.node_id == node_id for c in self.contacts)

    def get_contact(self, node_id: NodeID) -> Optional[Contact]:
        for c in self.contacts:
            if c.node_id == node_id:
                return c
        return None

    def add_contact(self, contact: Contact) -> bool:
        """
        Add or update contact in bucket.
        Returns True if added/updated, False if bucket is full (and contact was placed in replacement cache).
        """
        self.touch()
        existing = self.get_contact(contact.node_id)
        if existing:
            # Move existing contact to the tail (most recently seen)
            self.contacts.remove(existing)
            existing.touch()
            existing.ip = contact.ip
            existing.port = contact.port
            existing.tcp_port = contact.tcp_port
            self.contacts.append(existing)
            return True

        if len(self.contacts) < self.k:
            self.contacts.append(contact)
            return True

        # Bucket full: add to replacement cache if not already present
        if not any(c.node_id == contact.node_id for c in self.replacement_cache):
            self.replacement_cache.append(contact)
            if len(self.replacement_cache) > self.k:
                self.replacement_cache.pop(0)
        return False

    def remove_contact(self, node_id: NodeID) -> bool:
        contact = self.get_contact(node_id)
        if contact:
            self.contacts.remove(contact)
            # Promote contact from replacement cache if available
            if self.replacement_cache:
                promoted = self.replacement_cache.pop(0)
                self.contacts.append(promoted)
            return True
        return False

    def head(self) -> Optional[Contact]:
        """Least recently seen contact."""
        return self.contacts[0] if self.contacts else None

    def tail(self) -> Optional[Contact]:
        """Most recently seen contact."""
        return self.contacts[-1] if self.contacts else None

    def in_range(self, node_id: NodeID, own_node_id: NodeID) -> bool:
        dist = own_node_id.distance(node_id)
        return self.range_min <= dist < self.range_max

    def __len__(self) -> int:
        return len(self.contacts)

    def __repr__(self) -> str:
        return f"KBucket(range=[{self.range_min}, {self.range_max}), count={len(self.contacts)})"
