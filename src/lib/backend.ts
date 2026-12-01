import { invoke, isTauri } from "@tauri-apps/api/core";

export const isDesktop = isTauri();

/**
 * Thin wrapper around Tauri's invoke so every backend call goes through one
 * place. Keeping this separate makes it easy to add tracing or retries later.
 */
export async function invokeCommand<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  if (!isDesktop) {
    throw new Error("The desktop backend is not available in browser preview mode.");
  }

  return invoke<T>(command, args);
}
