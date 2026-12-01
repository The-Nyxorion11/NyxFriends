import { open } from "@tauri-apps/plugin-dialog";
import { openUrl, revealItemInDir } from "@tauri-apps/plugin-opener";

import { isDesktop } from "@/lib/backend";

export async function openExternal(url: string): Promise<void> {
  if (isDesktop) {
    await openUrl(url);
    return;
  }

  window.open(url, "_blank", "noopener,noreferrer");
}

export async function pickJavaExecutable(): Promise<string | null> {
  if (!isDesktop) return null;

  const selected = await open({
    multiple: false,
    directory: false,
    title: "Select the Java executable",
  });

  return typeof selected === "string" ? selected : null;
}

export async function pickDirectory(title: string): Promise<string | null> {
  if (!isDesktop) return null;

  const selected = await open({
    multiple: false,
    directory: true,
    title,
  });

  return typeof selected === "string" ? selected : null;
}

export async function revealPath(path: string): Promise<void> {
  if (!isDesktop) return;
  await revealItemInDir(path);
}
