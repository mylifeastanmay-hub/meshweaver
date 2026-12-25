/**
 * Real Web Crypto API helpers matching MeshWeaver's Python core:
 * - meshweaver/dht/node_id.py: SHA-1 160-bit Node IDs (40 hex chars)
 * - meshweaver/transport/security.py: HMAC-SHA256 request signing over canonical envelope
 */

export const CLUSTER_SECRET = 'meshweaver-default-cluster-key-2026';

export function bytesToHex(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function sha1Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-1', encoded);
  return bytesToHex(digest);
}

export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const data: Uint8Array = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return bytesToHex(digest);
}

export async function deriveNodeId(seed: string): Promise<string> {
  return sha1Hex(`meshweaver::node::${seed}`);
}

export interface SignedEnvelope {
  signature: string;
  payloadHash: string;
  canonicalPreview: string;
  timestamp: string;
}

export async function signTaskEnvelope(params: {
  msgType: string;
  senderId: string;
  msgId: string;
  payloadJson: string;
  secretKey?: string;
}): Promise<SignedEnvelope> {
  const timestamp = (Date.now() / 1000).toFixed(3);
  const payloadHash = await sha256Hex(params.payloadJson);
  const canonical = `${params.msgType}|${params.senderId}|${params.msgId}|${timestamp}|${payloadHash}`;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(params.secretKey ?? CLUSTER_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const sigBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(canonical));
  return {
    signature: bytesToHex(sigBuffer),
    payloadHash,
    canonicalPreview: `${params.msgType}|${params.senderId.slice(0, 8)}|${params.msgId.slice(0, 8)}|${timestamp}|${payloadHash.slice(0, 12)}…`,
    timestamp,
  };
}
