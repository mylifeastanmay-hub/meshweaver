"""
Cryptographic Security, HMAC Signature Engine, and TLS Helpers for MeshWeaver.
"""

import hashlib
import hmac
import os
import ssl
import time
from typing import Dict, Optional, Tuple
from meshweaver.transport.message import Message


class SecurityEngine:
    """HMAC-SHA256 Request Signing and Nonce Anti-Replay Validator."""

    def __init__(self, secret_key: Optional[bytes] = None, max_timestamp_delta: float = 60.0):
        # Default cluster secret key (can be customized per mesh)
        self.secret_key = secret_key or b"meshweaver-default-cluster-key-2026"
        self.max_timestamp_delta = max_timestamp_delta
        self._seen_nonces: Dict[str, float] = {}

    def compute_signature(self, msg_dict: dict) -> str:
        """Compute HMAC-SHA256 signature over critical envelope header fields and payload."""
        canonical_str = (
            f"{msg_dict['msg_type']}|"
            f"{msg_dict['sender_id']}|"
            f"{msg_dict['msg_id']}|"
            f"{msg_dict['timestamp']}|"
            f"{hashlib.sha256(str(msg_dict.get('payload', {})).encode()).hexdigest()}"
        )
        signature = hmac.new(
            self.secret_key,
            canonical_str.encode("utf-8"),
            hashlib.sha256
        ).hexdigest()
        return signature

    def sign_message(self, msg: Message) -> Message:
        """Sign a message envelope in-place and return it."""
        msg_dict = msg.to_dict()
        msg.signature = self.compute_signature(msg_dict)
        return msg

    def verify_message(self, msg: Message) -> Tuple[bool, str]:
        """
        Verify message signature, timestamp freshness, and nonce replay prevention.
        Returns (is_valid, reason).
        """
        now = time.time()
        # 1. Timestamp freshness check
        if abs(now - msg.timestamp) > self.max_timestamp_delta:
            return False, f"Message timestamp delta too large ({abs(now - msg.timestamp):.1f}s)"

        # 2. Nonce anti-replay check (scoped by msg_type so responses sharing correlation msg_id succeed on loopback)
        self._cleanup_nonces(now)
        nonce_key = f"{msg.msg_type.value}:{msg.msg_id}"
        if nonce_key in self._seen_nonces:
            return False, f"Replay attack detected: duplicate msg_id '{msg.msg_id}'"
        self._seen_nonces[nonce_key] = msg.timestamp

        # 3. Signature verification
        msg_dict = msg.to_dict()
        expected_sig = self.compute_signature(msg_dict)
        if not hmac.compare_digest(msg.signature, expected_sig):
            return False, "Invalid cryptographic signature"

        return True, "Valid"

    def _cleanup_nonces(self, now: float):
        """Remove expired nonces older than max_timestamp_delta."""
        expired = [nid for nid, ts in self._seen_nonces.items() if now - ts > self.max_timestamp_delta]
        for nid in expired:
            del self._seen_nonces[nid]


def create_tls_ssl_context(is_server: bool = True) -> ssl.SSLContext:
    """Create self-signed TLS SSL Context for encrypting TCP stream sockets."""
    context = ssl.create_default_context(ssl.Purpose.CLIENT_AUTH if is_server else ssl.Purpose.SERVER_AUTH)
    context.check_hostname = False
    context.verify_mode = ssl.CERT_NONE
    return context
