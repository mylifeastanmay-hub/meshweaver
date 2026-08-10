"""
Asyncio UDP and TCP Transport Layer for MeshWeaver P2P Node Networking.
"""

import asyncio
import logging
from typing import Callable, Dict, Optional, Tuple
from meshweaver.dht.node_id import NodeID
from meshweaver.transport.message import Message, MessageType
from meshweaver.transport.security import SecurityEngine

logger = logging.getLogger("meshweaver.transport")


class MeshUDPProtocol(asyncio.DatagramProtocol):
    """Asyncio UDP datagram handler for lightweight RPCs and Gossip broadcasting."""

    def __init__(self, message_handler: Callable[[Message, Tuple[str, int]], None], security: SecurityEngine):
        self.message_handler = message_handler
        self.security = security
        self.transport: Optional[asyncio.DatagramTransport] = None

    def connection_made(self, transport: asyncio.DatagramTransport):
        self.transport = transport

    def datagram_received(self, data: bytes, addr: Tuple[str, int]):
        try:
            msg = Message.deserialize(data)
            valid, reason = self.security.verify_message(msg)
            if not valid:
                logger.warning(f"Rejected UDP message from {addr}: {reason}")
                return
            self.message_handler(msg, addr)
        except Exception as e:
            logger.debug(f"Failed to process UDP datagram from {addr}: {e}")

    def error_received(self, exc: Exception):
        logger.debug(f"UDP Transport error: {exc}")


class AsyncTransport:
    """Unified Async Transport manager handling UDP Datagrams and TCP Stream connections."""

    def __init__(
        self,
        node_id: NodeID,
        ip: str,
        udp_port: int,
        tcp_port: Optional[int] = None,
        security: Optional[SecurityEngine] = None
    ):
        self.node_id = node_id
        self.ip = ip
        self.udp_port = udp_port
        self.tcp_port = tcp_port or (udp_port + 1000)
        self.security = security or SecurityEngine()

        self.udp_transport: Optional[asyncio.DatagramTransport] = None
        self.udp_protocol: Optional[MeshUDPProtocol] = None
        self.tcp_server: Optional[asyncio.Server] = None

        self._pending_rpc_futures: Dict[str, asyncio.Future] = {}
        self._message_callbacks: Dict[MessageType, Callable] = {}

    def register_handler(self, msg_type: MessageType, callback: Callable):
        """Register a callback handler for a specific MessageType."""
        self._message_callbacks[msg_type] = callback

    async def start(self):
        """Start UDP listener and TCP stream server."""
        loop = asyncio.get_running_loop()

        # 1. Start UDP Server
        udp_transport, udp_protocol = await loop.create_datagram_endpoint(
            lambda: MeshUDPProtocol(self._on_udp_message_received, self.security),
            local_addr=(self.ip, self.udp_port)
        )
        self.udp_transport = udp_transport
        self.udp_protocol = udp_protocol

        # 2. Start TCP Stream Server
        self.tcp_server = await asyncio.start_server(
            self._handle_tcp_client,
            host=self.ip,
            port=self.tcp_port
        )
        logger.info(f"Transport listening on UDP {self.ip}:{self.udp_port} & TCP {self.ip}:{self.tcp_port}")

    async def stop(self):
        """Stop UDP transport and TCP server."""
        if self.udp_transport:
            self.udp_transport.close()
        if self.tcp_server:
            self.tcp_server.close()
            await self.tcp_server.wait_closed()
        logger.info("Transport stopped.")

    def _on_udp_message_received(self, msg: Message, addr: Tuple[str, int]):
        """Internal dispatcher for incoming UDP messages."""
        # Resolve pending RPC future if this is a response to an active request
        if msg.msg_id in self._pending_rpc_futures:
            fut = self._pending_rpc_futures.get(msg.msg_id)
            if fut and not fut.done():
                fut.set_result(msg)
                return

        # Execute registered callback handler
        handler = self._message_callbacks.get(msg.msg_type)
        if handler:
            asyncio.create_task(self._safe_exec_handler(handler, msg, addr))

    async def _safe_exec_handler(self, handler: Callable, msg: Message, addr: Tuple[str, int]):
        try:
            res = handler(msg, addr)
            if asyncio.iscoroutine(res):
                await res
        except Exception as e:
            logger.error(f"Error executing handler for {msg.msg_type}: {e}", exc_info=True)

    async def send_udp_message(self, target_ip: str, target_port: int, msg: Message):
        """Sign and send a UDP message datagram."""
        msg.sender_id = self.node_id
        msg.sender_ip = self.ip
        msg.sender_port = self.udp_port
        msg.sender_tcp_port = self.tcp_port
        signed_msg = self.security.sign_message(msg)

        if self.udp_transport:
            self.udp_transport.sendto(signed_msg.serialize(), (target_ip, target_port))

    async def send_rpc_request(self, target_ip: str, target_port: int, msg: Message, timeout: float = 3.0) -> Message:
        """Send a UDP RPC request and await response matching message ID."""
        loop = asyncio.get_running_loop()
        future: asyncio.Future = loop.create_future()
        self._pending_rpc_futures[msg.msg_id] = future

        try:
            await self.send_udp_message(target_ip, target_port, msg)
            response = await asyncio.wait_for(future, timeout=timeout)
            return response
        finally:
            self._pending_rpc_futures.pop(msg.msg_id, None)

    async def send_tcp_message(self, target_ip: str, target_tcp_port: int, msg: Message, timeout: float = 10.0) -> Message:
        """Connect over TCP, send message envelope, and receive response envelope."""
        msg.sender_id = self.node_id
        msg.sender_ip = self.ip
        msg.sender_port = self.udp_port
        msg.sender_tcp_port = self.tcp_port
        signed_msg = self.security.sign_message(msg)

        reader, writer = await asyncio.wait_for(
            asyncio.open_connection(target_ip, target_tcp_port),
            timeout=timeout
        )

        try:
            payload_bytes = signed_msg.serialize()
            writer.write(len(payload_bytes).to_bytes(4, byteorder="big") + payload_bytes)
            await writer.drain()

            # Read 4-byte length prefix response
            len_bytes = await reader.readexactly(4)
            resp_length = int.from_bytes(len_bytes, byteorder="big")
            resp_data = await reader.readexactly(resp_length)

            resp_msg = Message.deserialize(resp_data)
            valid, reason = self.security.verify_message(resp_msg)
            if not valid:
                raise ValueError(f"Received invalid TCP message: {reason}")
            return resp_msg
        finally:
            writer.close()
            await writer.wait_closed()

    async def _handle_tcp_client(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter):
        """Handle incoming TCP task streams."""
        peer_addr = writer.get_extra_info('peername')
        try:
            len_bytes = await reader.readexactly(4)
            msg_length = int.from_bytes(len_bytes, byteorder="big")
            msg_data = await reader.readexactly(msg_length)

            msg = Message.deserialize(msg_data)
            valid, reason = self.security.verify_message(msg)
            if not valid:
                logger.warning(f"Rejected TCP stream from {peer_addr}: {reason}")
                writer.close()
                return

            handler = self._message_callbacks.get(msg.msg_type)
            if handler:
                resp_msg = await handler(msg, peer_addr) if asyncio.iscoroutinefunction(handler) else handler(msg, peer_addr)
                if isinstance(resp_msg, Message):
                    resp_msg.sender_id = self.node_id
                    resp_msg.sender_ip = self.ip
                    resp_msg.sender_port = self.udp_port
                    resp_msg.sender_tcp_port = self.tcp_port
                    signed_resp = self.security.sign_message(resp_msg)
                    resp_bytes = signed_resp.serialize()
                    writer.write(len(resp_bytes).to_bytes(4, byteorder="big") + resp_bytes)
                    await writer.drain()
        except Exception as e:
            logger.error(f"Error handling TCP stream from {peer_addr}: {e}")
        finally:
            writer.close()
            await writer.wait_closed()
