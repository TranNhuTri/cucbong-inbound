import { resolveServerUrl } from "./build-config";

// Where the app is and the pairing token. The address is fixed at build time (VITE_SERVER_URL) and replaced by
// the web app's own address when pairing; the token comes from pairing or is pasted by hand. Stored only here.
const KEY = "serverSettings";

interface ServerSettings {
  serverUrl: string;
  token: string;
}

export const BUILD_SERVER_URL = resolveServerUrl(import.meta.env);

export async function loadServerSettings(): Promise<ServerSettings> {
  const stored = await browser.storage.local.get(KEY);
  const saved = stored[KEY] as Partial<ServerSettings> | undefined;
  return { serverUrl: saved?.serverUrl || BUILD_SERVER_URL, token: saved?.token ?? "" };
}

export async function saveServerSettings(settings: ServerSettings): Promise<void> {
  await browser.storage.local.set({ [KEY]: settings });
}
