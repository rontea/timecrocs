import { SyncDataPayload } from '../types/index.js';

// Simple lightweight client-side XOR + Base64 encryption for local cross-device sharing passphrases
export function encryptPayload(payload: SyncDataPayload, passphrase: string): string {
  const jsonString = JSON.stringify(payload);
  if (!passphrase) return btoa(unescape(encodeURIComponent(jsonString)));

  let result = '';
  for (let i = 0; i < jsonString.length; i++) {
    const charCode = jsonString.charCodeAt(i) ^ passphrase.charCodeAt(i % passphrase.length);
    result += String.fromCharCode(charCode);
  }
  return 'ENC:' + btoa(unescape(encodeURIComponent(result)));
}

export function decryptPayload(encryptedStr: string, passphrase: string): SyncDataPayload {
  let rawStr = encryptedStr.trim();

  if (rawStr.startsWith('ENC:')) {
    const base64Data = rawStr.slice(4);
    const decoded = decodeURIComponent(escape(atob(base64Data)));

    if (!passphrase) {
      throw new Error('Passphrase required to decrypt this cloud payload.');
    }

    let result = '';
    for (let i = 0; i < decoded.length; i++) {
      const charCode = decoded.charCodeAt(i) ^ passphrase.charCodeAt(i % passphrase.length);
      result += String.fromCharCode(charCode);
    }
    return JSON.parse(result);
  } else {
    // Plain unencrypted base64 or JSON
    try {
      const decoded = decodeURIComponent(escape(atob(rawStr)));
      return JSON.parse(decoded);
    } catch {
      return JSON.parse(rawStr);
    }
  }
}

export function generateP2PRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}
