import { Writable } from "node:stream";
import { createInterface } from "node:readline/promises";
import { makePasswordHash } from "../lib/media/password";

async function main() {
  if (!process.stdin.isTTY) throw new Error("Run this command in an interactive terminal.");
  const output = new Writable({ write(_chunk, _encoding, callback) { callback(); } });
  const reader = createInterface({ input: process.stdin, output, terminal: true });
  reader.on("SIGINT", () => { reader.close(); process.exitCode = 130; });
  try {
    process.stderr.write("Administrator password (hidden): ");
    const password = await reader.question("");
    process.stderr.write("\nRepeat password (hidden): ");
    const repeat = await reader.question("");
    process.stderr.write("\n");
    if (password !== repeat || password.length < 12 || Buffer.byteLength(password) > 1024) {
      throw new Error("Passwords must match and contain at least 12 characters.");
    }
    console.log(await makePasswordHash(password));
  } finally {
    reader.close();
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Could not generate the hash.");
  process.exitCode ||= 1;
});
