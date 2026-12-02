import "server-only";
import { AsyncResource } from "node:async_hooks";
import { MediaError, unavailable } from "./config";

const mediaRead = new AsyncResource("MofkoMediaRead", { triggerAsyncId: 0 });

/**
 * React's development render trace inspects resolved I/O promises, including SDK
 * request objects. Return only the intended DTO or authorization decision to it.
 * Production has no development trace and keeps the host's request context for OIDC.
 */
export function renderSafeRead<T>(read: () => Promise<T>): Promise<T> {
  async function safeResult() {
    try {
      return await read();
    } catch (error) {
      if (error instanceof MediaError) throw error;
      throw unavailable("Media storage is temporarily unavailable.");
    }
  }
  if (process.env.NODE_ENV === "production") return safeResult();
  return new Promise((resolve, reject) => {
    mediaRead.runInAsyncScope(() => {
      setImmediate(() => {
        void safeResult().then(
          (value) => mediaRead.runInAsyncScope(resolve, undefined, value),
          (error: unknown) => mediaRead.runInAsyncScope(reject, undefined, error),
        );
      });
    });
  });
}
