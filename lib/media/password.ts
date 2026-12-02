import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 2 ** 16, r: 8, p: 2, maxmem: 128 * 1024 ** 2 }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function makePasswordHash(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = await derive(password, salt);
  return `scrypt:${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [, salt, hash] = stored.split(":");
  return timingSafeEqual(await derive(password, salt), Buffer.from(hash, "hex"));
}
