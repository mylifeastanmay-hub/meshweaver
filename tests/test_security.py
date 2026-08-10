"""
Unit tests for HMAC security signatures, nonce tracking, and payload verification.
"""

import time
import pytest
from meshweaver.dht.node_id import NodeID
from meshweaver.transport.message import Message, MessageType
from meshweaver.transport.security import SecurityEngine


def test_hmac_signature_validation():
    security = SecurityEngine(secret_key=b"test-secret-key-123")
    sender_id = NodeID()

    msg = Message(
        MessageType.PING,
        sender_id=sender_id,
        sender_ip="127.0.0.1",
        sender_port=8000,
        payload={"test": "data"}
    )

    signed_msg = security.sign_message(msg)
    assert len(signed_msg.signature) == 64  # SHA-256 hex digest length

    # Verify original message passes
    valid, reason = security.verify_message(signed_msg)
    assert valid is True
    assert reason == "Valid"


def test_tampered_message_rejection():
    security = SecurityEngine(secret_key=b"test-secret-key-123")
    sender_id = NodeID()

    msg = Message(
        MessageType.TASK_SUBMIT,
        sender_id=sender_id,
        sender_ip="127.0.0.1",
        sender_port=8000,
        payload={"task": "legitimate_work"}
    )

    signed_msg = security.sign_message(msg)

    # Tamper payload after signing
    signed_msg.payload["task"] = "malicious_override"

    # Create new security engine instance to avoid nonce clash
    security_verifier = SecurityEngine(secret_key=b"test-secret-key-123")
    valid, reason = security_verifier.verify_message(signed_msg)

    assert valid is False
    assert "Invalid cryptographic signature" in reason


def test_nonce_replay_attack_prevention():
    security = SecurityEngine(secret_key=b"test-secret-key-123")
    sender_id = NodeID()

    msg = Message(
        MessageType.PING,
        sender_id=sender_id,
        sender_ip="127.0.0.1",
        sender_port=8000,
        msg_id="duplicate-nonce-12345"
    )

    signed_msg = security.sign_message(msg)

    # First attempt succeeds
    valid1, _ = security.verify_message(signed_msg)
    assert valid1 is True

    # Replay attempt with same msg_id fails
    valid2, reason2 = security.verify_message(signed_msg)
    assert valid2 is False
    assert "Replay attack detected" in reason2
