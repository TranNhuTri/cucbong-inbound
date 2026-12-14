// Contact details the buyer's side of the order carries (the forwarding warehouse's recipient, the buyer
// account) and the supplier's phone numbers. Nothing in the tool needs them, so they are not stored (D11).
// Matched by key name at any depth: 1688 repeats them under several parents, and its Vietnamese copy of the API.
const CONTACT_KEYS = new Set([
  "toFullName",
  "toMobile",
  "toRealMobile",
  "toArea",
  "buyerLoginId",
  "buyerMemberId",
  "sellerMobile",
  "sellerPhone",
  "mobile",
  "phone",
]);

// Returns a copy of the raw order without contact fields. Pure; the input is not changed.
export function redactOrderPayload<T>(value: T): T {
  if (Array.isArray(value)) return value.map(redactOrderPayload) as T;
  if (value && typeof value === "object") {
    const kept = Object.entries(value).filter(([key]) => !CONTACT_KEYS.has(key));
    return Object.fromEntries(kept.map(([key, child]) => [key, redactOrderPayload(child)])) as T;
  }
  return value;
}
