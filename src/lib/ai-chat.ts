/** Server only. Static pages check chat availability at build time. */
export function isAIChatEnabled(): boolean {
  return Boolean(aiChatSafetySecret());
}

/** Returns the server-only secret when both chat credentials are set. */
export function aiChatSafetySecret() {
  if (!process.env.OPENAI_API_KEY?.trim()) return undefined;
  return process.env.AI_CHAT_SAFETY_SECRET?.trim() || undefined;
}
