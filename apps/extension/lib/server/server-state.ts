// What the popup should say about the server right now. Written by every request, read by the popup.
const KEY = "serverState";

export type ServerState = "ok" | "waking" | "unreachable" | "unauthorized";

export async function setServerState(state: ServerState): Promise<void> {
  const stored = await browser.storage.local.get(KEY);
  if (stored[KEY] !== state) await browser.storage.local.set({ [KEY]: state });
}

export async function loadServerState(): Promise<ServerState> {
  const stored = await browser.storage.local.get(KEY);
  return (stored[KEY] as ServerState | undefined) ?? "ok";
}

export function onServerStateChange(listener: () => void): void {
  browser.storage.onChanged.addListener((changes) => {
    if (KEY in changes) listener();
  });
}
