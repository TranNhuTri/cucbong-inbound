// Where the local server is and the pairing token (pasted once by the user). Stored only in the extension.
const KEY = "serverSettings";

export interface ServerSettings {
  serverUrl: string;
  token: string;
}

export const DEFAULT_SERVER_URL = "http://localhost:5688";

export async function loadServerSettings(): Promise<ServerSettings> {
  const stored = await browser.storage.local.get(KEY);
  const saved = stored[KEY] as Partial<ServerSettings> | undefined;
  return { serverUrl: saved?.serverUrl || DEFAULT_SERVER_URL, token: saved?.token ?? "" };
}

export async function saveServerSettings(settings: ServerSettings): Promise<void> {
  await browser.storage.local.set({ [KEY]: settings });
}
