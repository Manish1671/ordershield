"use client";

import { useCallback, useEffect, useState } from "react";
import { authedFetch, errorMessage } from "./session";

export interface ApiState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

interface Result<T> {
  key: string;
  data: T | null;
  error: string | null;
}

/** GETs `path` (null = skip) with the session cookies and keeps the result in state. */
export function useApi<T>(path: string | null): ApiState<T> {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<Result<T> | null>(null);
  const key = `${path}#${version}`;

  useEffect(() => {
    if (path === null) return;
    let active = true;
    authedFetch(path)
      .then(async (res) => {
        const next = res.ok
          ? { data: (await res.json()) as T, error: null }
          : { data: null, error: await errorMessage(res) };
        if (active)
          setResult((prev) => ({ key, data: next.data ?? prev?.data ?? null, error: next.error }));
      })
      .catch(
        () =>
          active &&
          setResult((prev) => ({
            key,
            data: prev?.data ?? null,
            error: "Could not reach the API.",
          })),
      );
    return () => {
      active = false;
    };
  }, [path, key]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return {
    // Keep showing the previous data while a new request (other filters, reload) is in flight.
    data: result?.data ?? null,
    error: result?.error ?? null,
    loading: path !== null && result?.key !== key,
    reload,
  };
}

/** Sends a JSON body; resolves to the parsed response or throws an Error with the API message. */
export async function send<T>(path: string, method: string, body?: unknown): Promise<T> {
  const res = await authedFetch(path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await errorMessage(res));
  return (res.status === 204 ? undefined : await res.json()) as T;
}
