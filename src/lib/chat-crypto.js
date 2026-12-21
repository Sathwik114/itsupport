import crypto from "node:crypto";

function getEncryptionKey() {
  const secret = process.env.CHAT_ENCRYPTION_KEY || process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET or CHAT_ENCRYPTION_KEY must be configured");
  }
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptMessage(plainText) {
  const text = String(plainText || "");
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  const encrypted = Buffer.concat([
    cipher.update(text, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  const encryptedMessage = `${iv.toString("hex")}:${authTag.toString(
    "hex"
  )}:${encrypted.toString("hex")}`;
  const messageHash = crypto.createHash("sha256").update(text).digest("hex");

  return { encryptedMessage, messageHash };
}

export function decryptMessage(encryptedPayload) {
  const raw = String(encryptedPayload || "");
  const parts = raw.split(":");
  if (parts.length !== 3) {
    return "";
  }

  try {
    const [ivHex, tagHex, cipherHex] = parts;
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(ivHex, "hex")
    );
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));

    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(cipherHex, "hex")),
      decipher.final(),
    ]);

    return decrypted.toString("utf8");
  } catch (error) {
    console.error("Failed to decrypt chat message:", error);
    return "[Encrypted message]";
  }
}
