/**
 * Picking a folder and checking access, the way the fork does it: offer the picker only where
 * the browser has `showDirectoryPicker`, and ask for permission only where the handle can be asked.
 * These File System Access methods aren't in TypeScript's DOM library yet, so they're typed here.
 */

type Mode = "read" | "readwrite";
type PermissionState = "granted" | "denied" | "prompt";

interface PickerWindow {
  showDirectoryPicker?(options: { mode: Mode }): Promise<FileSystemDirectoryHandle>;
}

interface AskableHandle {
  queryPermission?(descriptor: { mode: Mode }): Promise<PermissionState>;
  requestPermission?(descriptor: { mode: Mode }): Promise<PermissionState>;
}

/** Whether this browser can open a local folder (desktop Chromium today). */
export function canPickFolder(scope: object = globalThis): boolean {
  return typeof (scope as PickerWindow).showDirectoryPicker === "function";
}

/**
 * Asks the user for a folder. Resolves to `null` when they cancel the picker; any other failure,
 * including a browser without the picker, rejects.
 */
export async function pickFolder(
  mode: Mode = "read",
  scope: object = globalThis,
): Promise<FileSystemDirectoryHandle | null> {
  const picker = (scope as PickerWindow).showDirectoryPicker;
  if (typeof picker !== "function") throw new Error("This browser can't open a local folder");
  try {
    return await picker.call(scope, { mode });
  } catch (error) {
    if ((error as { name?: string } | null)?.name === "AbortError") return null;
    throw error;
  }
}

/**
 * True when `handle` may be used in `mode`: already granted, or granted when asked. A handle that
 * can't be asked (no permission methods) was just handed over by the picker, so it's usable.
 * Asking needs a user gesture, so call this from one, for example when reopening a saved folder.
 */
export async function ensurePermission(
  handle: FileSystemHandle,
  mode: Mode = "read",
): Promise<boolean> {
  const askable = handle as FileSystemHandle & AskableHandle;
  if (askable.queryPermission && (await askable.queryPermission({ mode })) === "granted") {
    return true;
  }
  if (!askable.requestPermission) return !askable.queryPermission;
  return (await askable.requestPermission({ mode })) === "granted";
}
