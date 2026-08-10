"""
Kademlia DHT Protocol Implementation handling RPCs and iterative node lookups.
"""

import asyncio
import logging
from typing import Any, Dict, List, Optional
from meshweaver.dht.kbucket import Contact
from meshweaver.dht.node_id import NodeID
from meshweaver.dht.routing_table import RoutingTable
from meshweaver.transport.message import Message, MessageType
from meshweaver.transport.protocol import AsyncTransport

logger = logging.getLogger("meshweaver.dht")


class KademliaDHT:
    """Kademlia Distributed Hash Table managing node discovery and DHT storage."""

    def __init__(self, node_id: NodeID, routing_table: RoutingTable, transport: AsyncTransport, k: int = 20, alpha: int = 3):
        self.node_id = node_id
        self.routing_table = routing_table
        self.transport = transport
        self.k = k
        self.alpha = alpha
        self.storage: Dict[str, Any] = {}

        # Register RPC callbacks with AsyncTransport
        self.transport.register_handler(MessageType.PING, self._handle_ping)
        self.transport.register_handler(MessageType.FIND_NODE, self._handle_find_node)
        self.transport.register_handler(MessageType.STORE, self._handle_store)
        self.transport.register_handler(MessageType.FIND_VALUE, self._handle_find_value)

    def _update_contact_from_message(self, msg: Message):
        """Update routing table with sender contact details."""
        contact = Contact(
            node_id=msg.sender_id,
            ip=msg.sender_ip,
            port=msg.sender_port,
            tcp_port=msg.sender_tcp_port
        )
        self.routing_table.add_contact(contact)

    # --- RPC Request Handlers ---

    def _handle_ping(self, msg: Message, addr) -> None:
        self._update_contact_from_message(msg)
        resp = msg.create_response(MessageType.PONG, {"pong": True})
        asyncio.create_task(self.transport.send_udp_message(msg.sender_ip, msg.sender_port, resp))

    def _handle_find_node(self, msg: Message, addr) -> None:
        self._update_contact_from_message(msg)
        target_id_str = msg.payload.get("target_id")
        target_id = NodeID(target_id_str) if target_id_str else msg.sender_id
        closest_contacts = self.routing_table.find_closest_nodes(target_id, count=self.k)
        resp_payload = {
            "contacts": [c.to_dict() for c in closest_contacts]
        }
        resp = msg.create_response(MessageType.NODES_FOUND, resp_payload)
        asyncio.create_task(self.transport.send_udp_message(msg.sender_ip, msg.sender_port, resp))

    def _handle_store(self, msg: Message, addr) -> None:
        self._update_contact_from_message(msg)
        key = msg.payload.get("key")
        value = msg.payload.get("value")
        if key is not None:
            self.storage[key] = value
        resp = msg.create_response(MessageType.STORE_ACK, {"status": "ok", "key": key})
        asyncio.create_task(self.transport.send_udp_message(msg.sender_ip, msg.sender_port, resp))

    def _handle_find_value(self, msg: Message, addr) -> None:
        self._update_contact_from_message(msg)
        key = msg.payload.get("key")
        if key in self.storage:
            resp_payload = {"value_found": True, "value": self.storage[key]}
        else:
            key_node_id = NodeID.from_data(key)
            closest = self.routing_table.find_closest_nodes(key_node_id, count=self.k)
            resp_payload = {"value_found": False, "contacts": [c.to_dict() for c in closest]}

        resp = msg.create_response(MessageType.VALUE_FOUND, resp_payload)
        asyncio.create_task(self.transport.send_udp_message(msg.sender_ip, msg.sender_port, resp))

    # --- Outgoing RPC Queries & Iterative Node Lookup ---

    async def ping_node(self, ip: str, port: int) -> bool:
        """Send PING to node and check for PONG."""
        msg = Message(MessageType.PING, self.node_id, self.transport.ip, self.transport.udp_port)
        try:
            resp = await self.transport.send_rpc_request(ip, port, msg, timeout=2.0)
            if resp and resp.msg_type == MessageType.PONG:
                contact = Contact(resp.sender_id, resp.sender_ip, resp.sender_port, resp.sender_tcp_port)
                self.routing_table.add_contact(contact)
                return True
        except Exception:
            pass
        return False

    async def find_node_rpc(self, contact: Contact, target_id: NodeID) -> List[Contact]:
        """Send FIND_NODE RPC to a specific contact."""
        msg = Message(
            MessageType.FIND_NODE,
            self.node_id,
            self.transport.ip,
            self.transport.udp_port,
            payload={"target_id": target_id.hex()}
        )
        try:
            resp = await self.transport.send_rpc_request(contact.ip, contact.port, msg, timeout=3.0)
            if resp and resp.msg_type == MessageType.NODES_FOUND:
                contacts_data = resp.payload.get("contacts", [])
                returned_contacts = [Contact.from_dict(c) for c in contacts_data]
                # Update routing table
                for c in returned_contacts:
                    if c.node_id != self.node_id:
                        self.routing_table.add_contact(c)
                return returned_contacts
        except Exception as e:
            logger.debug(f"FIND_NODE RPC to {contact} failed: {e}")
            self.routing_table.remove_contact(contact.node_id)
        return []

    async def iterative_find_node(self, target_id: NodeID) -> List[Contact]:
        """Kademlia Iterative Node Lookup algorithm with alpha parallelism."""
        shortlist = self.routing_table.find_closest_nodes(target_id, count=self.k)
        if not shortlist:
            return []

        queried_ids = {self.node_id}
        closest_contacts: Dict[NodeID, Contact] = {c.node_id: c for c in shortlist}

        while True:
            # Pick unqueried nodes from closest set
            unqueried = [
                c for n_id, c in sorted(closest_contacts.items(), key=lambda item: target_id.distance(item[0]))
                if n_id not in queried_ids
            ][:self.alpha]

            if not unqueried:
                break

            tasks = [self.find_node_rpc(c, target_id) for c in unqueried]
            for c in unqueried:
                queried_ids.add(c.node_id)

            results = await asyncio.gather(*tasks, return_exceptions=True)
            new_nodes_found = False

            for res in results:
                if isinstance(res, list):
                    for new_contact in res:
                        if new_contact.node_id not in closest_contacts and new_contact.node_id != self.node_id:
                            closest_contacts[new_contact.node_id] = new_contact
                            new_nodes_found = True

            if not new_nodes_found:
                break

        # Return k closest contacts sorted by distance
        sorted_results = sorted(closest_contacts.values(), key=lambda c: target_id.distance(c.node_id))
        return sorted_results[:self.k]

    async def bootstrap(self, seed_ip: str, seed_port: int) -> bool:
        """Join network by pinging seed node and performing lookup for own Node ID."""
        logger.info(f"Bootstrapping mesh node via seed {seed_ip}:{seed_port}...")
        success = await self.ping_node(seed_ip, seed_port)
        if not success:
            logger.warning(f"Failed to ping bootstrap seed {seed_ip}:{seed_port}")
            return False

        # Perform iterative lookup for own NodeID to populate routing table across mesh
        discovered = await self.iterative_find_node(self.node_id)
        logger.info(f"Bootstrap complete. Discovered {len(discovered)} peer nodes.")
        return True
