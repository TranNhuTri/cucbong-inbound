// Where the hosted app lives, fixed when the extension is built (VITE_SERVER_URL). Pure, so the manifest,
// the pairing content script and the runtime default all read it the same way.
const DEV_DEFAULT = "http://localhost:5688";

interface BuildEnv {
  VITE_SERVER_URL?: string | undefined;
  MODE?: string | undefined;
}

/** The origin of the app, without a trailing slash. A production build must name it; development may use localhost. */
export function resolveServerUrl(env: BuildEnv): string {
  const raw = env.VITE_SERVER_URL?.trim();
  if (!raw) {
    if (env.MODE === "production") throw new Error("Set VITE_SERVER_URL (the app address, for example https://app.example.com) before building the extension.");
    return DEV_DEFAULT;
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`VITE_SERVER_URL is not a URL: ${raw}`);
  }
  if (url.protocol !== "https:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
    throw new Error("VITE_SERVER_URL must be https (http is allowed for localhost only).");
  }
  return url.origin;
}

/** Chrome match pattern for the app's origin. Match patterns ignore the port. */
export function serverMatchPattern(serverUrl: string): string {
  const url = new URL(serverUrl);
  return `${url.protocol}//${url.hostname}/*`;
}
