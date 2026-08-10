"""
Unit tests for Kademlia DHT NodeID, KBucket, RoutingTable, and lookup protocol.
"""

import pytest
from meshweaver.dht.kbucket import Contact, KBucket
from meshweaver.dht.node_id import NodeID
from meshweaver.dht.routing_table import RoutingTable


def test_node_id_xor_distance():
    id1 = NodeID("0" * 40)
    id2 = NodeID("0" * 39 + "1")
    id3 = NodeID("f" * 40)

    assert id1.distance(id2) == 1
    assert id1 ^ id2 == 1
    assert id1.distance(id1) == 0
    assert id1.short_hex() == "00000000"


def test_kbucket_capacity_and_lru():
    bucket = KBucket(range_min=0, range_max=2**160, k=3)
    c1 = Contact(NodeID(), "127.0.0.1", 8001)
    c2 = Contact(NodeID(), "127.0.0.1", 8002)
    c3 = Contact(NodeID(), "127.0.0.1", 8003)
    c4 = Contact(NodeID(), "127.0.0.1", 8004)

    assert bucket.add_contact(c1) is True
    assert bucket.add_contact(c2) is True
    assert bucket.add_contact(c3) is True
    # Bucket full (k=3); 4th contact goes to replacement cache
    assert bucket.add_contact(c4) is False
    assert len(bucket) == 3
    assert len(bucket.replacement_cache) == 1

    # Remove contact c1; promoted contact c4 takes its place
    bucket.remove_contact(c1.node_id)
    assert len(bucket) == 3
    assert bucket.contains(c4.node_id) is True


def test_routing_table_split_and_closest_nodes():
    own_id = NodeID("0" * 40)
    rt = RoutingTable(own_node_id=own_id, k=20)

    contacts = []
    for i in range(25):
        hex_val = f"{i+1:040x}"
        c = Contact(NodeID(hex_val), "127.0.0.1", 8000 + i)
        contacts.append(c)
        rt.add_contact(c)

    assert rt.total_contacts() == 25

    # Query closest nodes to target
    target = NodeID("0" * 39 + "1")
    closest = rt.find_closest_nodes(target, count=5)
    assert len(closest) == 5
    # First returned node should be closest to target
    assert closest[0].node_id == NodeID("0" * 39 + "1")
