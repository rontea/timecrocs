const PBKDF2_ITERATIONS = 120000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashPasswordPBKDF2(
  password: string,
  existingSaltHex?: string
): Promise<{ hash: string; salt: string }> {
  if (!window.crypto?.subtle) {
    throw new Error('Web Crypto API is required for secure password hashing.');
  }

  const saltBytes = existingSaltHex
    ? hexToBytes(existingSaltHex)
    : window.crypto.getRandomValues(new Uint8Array(16));

  const encoder = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256'
    },
    keyMaterial,
    256
  );

  return {
    hash: bytesToHex(new Uint8Array(derivedBits)),
    salt: bytesToHex(saltBytes)
  };
}

export async function verifyPasswordPBKDF2(
  password: string,
  expectedHashHex: string,
  saltHex: string
): Promise<boolean> {
  if (!password || !expectedHashHex || !saltHex) return false;
  try {
    const { hash } = await hashPasswordPBKDF2(password, saltHex);
    return timingSafeEqualHex(hash, expectedHashHex);
  } catch {
    return false;
  }
}
