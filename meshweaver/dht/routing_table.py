"""
Kademlia Routing Table containing 160 K-Buckets.
"""

from typing import List, Optional
from meshweaver.dht.node_id import NodeID
from meshweaver.dht.kbucket import Contact, KBucket


class RoutingTable:
    """Kademlia Routing Table storing contacts across logarithmic XOR distance ranges."""

    def __init__(self, own_node_id: NodeID, k: int = 20):
        self.own_node_id = own_node_id
        self.k = k
        self.buckets: List[KBucket] = [KBucket(0, 2**NodeID.ID_BIT_LENGTH, k=k)]

    def _get_bucket_index(self, node_id: NodeID) -> int:
        dist = self.own_node_id.distance(node_id)
        for i, bucket in enumerate(self.buckets):
            if bucket.range_min <= dist < bucket.range_max:
                return i
        return len(self.buckets) - 1

    def add_contact(self, contact: Contact) -> bool:
        """Add contact to the routing table, splitting buckets if necessary."""
        if contact.node_id == self.own_node_id:
            return False

        idx = self._get_bucket_index(contact.node_id)
        bucket = self.buckets[idx]

        added = bucket.add_contact(contact)
        if not added:
            # Bucket is full; split bucket if own_node_id falls into this bucket's range
            dist_own = self.own_node_id.distance(self.own_node_id)  # 0
            if bucket.range_min <= dist_own < bucket.range_max and (bucket.range_max - bucket.range_min) > 1:
                mid = (bucket.range_min + bucket.range_max) // 2
                left_bucket = KBucket(bucket.range_min, mid, k=self.k)
                right_bucket = KBucket(mid, bucket.range_max, k=self.k)

                # Re-distribute existing contacts and replacement cache
                all_contacts = bucket.contacts + bucket.replacement_cache
                self.buckets[idx] = left_bucket
                self.buckets.insert(idx + 1, right_bucket)

                for c in all_contacts:
                    self.add_contact(c)

                # Retry adding original new contact
                return self.add_contact(contact)
        return added

    def remove_contact(self, node_id: NodeID) -> bool:
        idx = self._get_bucket_index(node_id)
        return self.buckets[idx].remove_contact(node_id)

    def find_closest_nodes(self, target_id: NodeID, count: int = 20) -> List[Contact]:
        """Find the `count` closest contacts to target_id sorted by XOR distance."""
        all_contacts: List[Contact] = []
        for bucket in self.buckets:
            all_contacts.extend(bucket.contacts)

        # Sort by XOR distance to target_id
        all_contacts.sort(key=lambda c: target_id.distance(c.node_id))
        return all_contacts[:count]

    def get_contact(self, node_id: NodeID) -> Optional[Contact]:
        idx = self._get_bucket_index(node_id)
        return self.buckets[idx].get_contact(node_id)

    def total_contacts(self) -> int:
        return sum(len(b) for b in self.buckets)

    def get_all_contacts(self) -> List[Contact]:
        contacts = []
        for b in self.buckets:
            contacts.extend(b.contacts)
        return contacts

    def __repr__(self) -> str:
        return f"RoutingTable(own_id={self.own_node_id.short_hex()}, buckets={len(self.buckets)}, total_contacts={self.total_contacts()})"
