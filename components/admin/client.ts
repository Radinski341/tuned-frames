"use client";

import { useEffect, useState } from "react";

export class StudioError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) {
    super(message);
  }
}

export async function studioGet<T>(endpoint: string, signal?: AbortSignal) {
  const response = await fetch(`/api/admin/${endpoint}`, { cache: "no-store", signal });
  return responseData<T>(response);
}

async function responseData<T>(response: Response) {
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new StudioError(response.status, data?.code || "request", data?.error || "The request could not be completed.");
  }
  return data as T;
}

let csrf: Promise<{ token: string }> | undefined;

export async function studioPost<T = { ok: boolean }>(action: string, input: unknown = {}, retry = true): Promise<T> {
  const { token } = await (csrf ??= studioGet<{ token: string }>("csrf").catch((error: unknown) => {
    csrf = undefined;
    throw error;
  }));
  const response = await fetch(`/api/admin/${action}`, {
    method: "POST", cache: "no-store",
    headers: { "content-type": "application/json", "x-csrf-token": token },
    body: JSON.stringify(input),
  });
  try {
    return await responseData<T>(response);
  } catch (error) {
    if (retry && error instanceof StudioError && error.code === "csrf") {
      csrf = undefined;
      return studioPost<T>(action, input, false);
    }
    throw error;
  }
}

export function useStudioData<T>(endpoint: string | null, revision = 0) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<StudioError | Error>();
  const [busy, setBusy] = useState(Boolean(endpoint));
  useEffect(() => {
    if (!endpoint) return;
    const controller = new AbortController();
    setBusy(true);
    setError(undefined);
    void studioGet<T>(endpoint, controller.signal).then((value) => {
      if (!controller.signal.aborted) setData(value);
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure : new Error("Unable to load the library."));
    }).finally(() => {
      if (!controller.signal.aborted) setBusy(false);
    });
    return () => controller.abort();
  }, [endpoint, revision]);
  return { data, error, busy };
}

export const message = (error: unknown) =>
  error instanceof Error ? error.message : "The request could not be completed.";

export const bytes = (value: number) => value < 1024 ** 2 ?
  `${Math.round(value / 1024)} KB` : value < 1024 ** 3 ?
    `${(value / 1024 ** 2).toFixed(1)} MB` : `${(value / 1024 ** 3).toFixed(2)} GB`;

export function date(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value));
}
