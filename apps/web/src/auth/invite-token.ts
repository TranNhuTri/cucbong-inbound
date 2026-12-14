// The invite link is <origin>/invite#<token>. The part after "#" never goes to the server on its own,
// so it stays out of logs; the page reads it, removes it from the address bar and posts it in a request body.
export function readInviteToken(hash: string): string | null {
  const token = hash.startsWith("#") ? hash.slice(1).trim() : "";
  return /^[A-Za-z0-9_-]{1,256}$/.test(token) ? token : null;
}
