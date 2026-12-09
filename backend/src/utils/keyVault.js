import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

/**
 * Derives a deterministic 32-byte master key from BYOK_ENCRYPTION_KEY,
 * falling back to scryptSync(JWT_SECRET || 'nexusnode-fallback-secret', 'nexusnode-byok-v1', 32).
 */
function getMasterKey() {
  const envKey = process.env.BYOK_ENCRYPTION_KEY?.trim();
  if (envKey) {
    if (/^[0-9a-fA-F]{64}$/.test(envKey)) {
      return Buffer.from(envKey, "hex");
    }
    const base64Buf = Buffer.from(envKey, "base64");
    if (base64Buf.length === 32) {
      return base64Buf;
    }
    return crypto.scryptSync(envKey, "nexusnode-byok-v1", 32);
  }

  return crypto.scryptSync(
    process.env.JWT_SECRET || "nexusnode-fallback-secret",
    "nexusnode-byok-v1",
    32,
  );
}

const MASTER_KEY = getMasterKey();

/**
 * Encrypts a plaintext API key using AES-256-GCM with a random 12-byte IV.
 * @param {string} plainKey
 * @returns {{ encryptedKey: string, iv: string, authTag: string }}
 */
export function encryptApiKey(plainKey) {
  if (!plainKey || typeof plainKey !== "string") {
    throw new Error("API key must be a non-empty string.");
  }

  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, MASTER_KEY, iv);

  const encrypted = Buffer.concat([
    cipher.update(plainKey, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return {
    encryptedKey: encrypted.toString("hex"),
    iv: iv.toString("hex"),
    authTag: authTag.toString("hex"),
  };
}

/**
 * Decrypts an AES-256-GCM encrypted API key payload in memory.
 * @param {{ encryptedKey: string, iv: string, authTag: string }} payload
 * @returns {string | null}
 */
export function decryptApiKey({ encryptedKey, iv, authTag } = {}) {
  if (!encryptedKey || !iv || !authTag) {
    return null;
  }

  try {
    const decipher = crypto.createDecipheriv(
      ALGORITHM,
      MASTER_KEY,
      Buffer.from(iv, "hex"),
    );
    decipher.setAuthTag(Buffer.from(authTag, "hex"));

    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encryptedKey, "hex")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch (err) {
    console.error("[KeyVault] Decryption failed:", err.message);
    return null;
  }
}

/**
 * Returns a safe display hint like "gsk_...4x9a" or "sk-...9f2b".
 * @param {string} plainKey
 * @returns {string}
 */
export function maskApiKey(plainKey) {
  if (!plainKey || typeof plainKey !== "string") return "";
  const trimmed = plainKey.trim();
  if (trimmed.length <= 8) {
    return `${trimmed.slice(0, 2)}...${trimmed.slice(-2)}`;
  }
  return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}`;
}
