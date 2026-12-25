import type { EncryptedPayload, VaultMeta } from '../types';

const VERIFIER_PLAINTEXT = 'CLOUDPC_LAB_VAULT_OK_V1';
const PBKDF2_ITERATIONS = 150000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(view: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(view.byteLength);
  new Uint8Array(copy).set(view);
  return copy;
}

export function isWebCryptoAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.crypto && window.crypto.subtle)
  );
}

export async function deriveVaultKey(
  passphrase: string,
  saltBase64: string,
  iterations = PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  const salt = toArrayBuffer(base64ToBytes(saltBase64));

  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptString(
  plaintext: string,
  key: CryptoKey
): Promise<EncryptedPayload> {
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const enc = new TextEncoder();
  const encrypted = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    enc.encode(plaintext)
  );
  return {
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
  };
}

export async function decryptString(
  payload: EncryptedPayload,
  key: CryptoKey
): Promise<string> {
  const iv = toArrayBuffer(base64ToBytes(payload.iv));
  const ciphertext = toArrayBuffer(base64ToBytes(payload.ciphertext));
  const decrypted = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    ciphertext
  );
  return new TextDecoder().decode(decrypted);
}

export async function createVault(
  passphrase: string
): Promise<{ meta: VaultMeta; key: CryptoKey }> {
  const saltBytes = window.crypto.getRandomValues(new Uint8Array(16));
  const salt = bytesToBase64(saltBytes);
  const key = await deriveVaultKey(passphrase, salt, PBKDF2_ITERATIONS);
  const verifier = await encryptString(VERIFIER_PLAINTEXT, key);
  return {
    meta: {
      salt,
      verifier,
      iterations: PBKDF2_ITERATIONS,
      initializedAt: new Date().toISOString(),
    },
    key,
  };
}

export async function unlockVault(
  passphrase: string,
  meta: VaultMeta
): Promise<CryptoKey | null> {
  try {
    const key = await deriveVaultKey(passphrase, meta.salt, meta.iterations);
    const decoded = await decryptString(meta.verifier, key);
    if (decoded === VERIFIER_PLAINTEXT) {
      return key;
    }
    return null;
  } catch {
    return null;
  }
}

export function generateSecureToken(prefix = 'cpr_', byteLength = 24): string {
  const bytes = new Uint8Array(byteLength);
  window.crypto.getRandomValues(bytes);
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let out = prefix;
  for (let i = 0; i < bytes.length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function generatePassphrase(): string {
  const words = [
    'amber', 'anchor', 'atlas', 'birch', 'cobalt', 'crest', 'drift', 'ember',
    'falcon', 'flint', 'frost', 'grove', 'harbor', 'iron', 'jasper', 'keel',
    'lumen', 'maple', 'mesa', 'north', 'orbit', 'pine', 'prism', 'quartz',
    'ridge', 'river', 'slate', 'solar', 'spruce', 'stone', 'surge', 'vault',
  ];
  const picks: string[] = [];
  const rand = new Uint32Array(4);
  window.crypto.getRandomValues(rand);
  for (let i = 0; i < 4; i++) {
    picks.push(words[rand[i] % words.length]);
  }
  const num = (rand[3] % 90) + 10;
  return `${picks.join('-')}-${num}`;
}

export function generateSimulatedTailnetIp(): string {
  const buf = new Uint8Array(3);
  window.crypto.getRandomValues(buf);
  const b = 64 + (buf[0] % 64); // 100.64.0.0/10 CGNAT range used by Tailscale
  const c = buf[1];
  const d = 1 + (buf[2] % 253);
  return `100.${b}.${c}.${d}`;
}
