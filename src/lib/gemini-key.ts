// The key is kept in this browser only, one per signed-in account.
const PREFIX = "memword.gemini-key:";

export const readKey = (userId: string) => window.localStorage.getItem(PREFIX + userId) ?? "";

export function writeKey(userId: string, key: string) {
  if (key) window.localStorage.setItem(PREFIX + userId, key);
  else window.localStorage.removeItem(PREFIX + userId);
}
