/** Limits of the AI chat, from environment variables. Server only. */
export function aiChatLimits() {
  return {
    /** questions per client per minute */
    perMinute: envInt('AI_CHAT_LIMIT_PER_MINUTE', 10),
    /** questions per client in 24 hours */
    perDay: envInt('AI_CHAT_LIMIT_PER_DAY', 100),
    /** questions of all clients together in 24 hours */
    globalPerDay: envInt('AI_CHAT_LIMIT_GLOBAL_PER_DAY', 1000),
    maxUserMessages: envInt('AI_CHAT_MAX_USER_MESSAGES', 20),
    /** characters of one user message, page context included */
    maxMessageChars: envInt('AI_CHAT_MAX_MESSAGE_CHARS', 4000),
    /** characters of all kept messages together */
    maxConversationChars: envInt('AI_CHAT_MAX_CONVERSATION_CHARS', 60_000),
    maxBodyBytes: envInt('AI_CHAT_MAX_BODY_BYTES', 5_000_000),
  };
}

function envInt(name: string, fallback: number) {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

const minuteMs = 60_000;
const dayMs = 86_400_000;
const sweepMs = 5 * minuteMs;

/** Start times of the questions in the last 24 hours, oldest first. */
const clients = new Map<string, number[]>();
const everyone: number[] = [];
let lastSweep = 0;

/** Drops times older than 24 hours from the start of `times`. */
function dropOld(times: number[], now: number) {
  while (times.length > 0 && now - (times[0] as number) >= dayMs) times.shift();
}

/** Drops clients without a question in the last 24 hours. */
function sweep(now: number) {
  if (now - lastSweep < sweepMs) return;
  lastSweep = now;
  for (const [key, times] of clients) {
    dropOld(times, now);
    if (times.length === 0) clients.delete(key);
  }
}

/**
 * Seconds until `times` holds fewer than `limit` entries newer than `windowMs`, or 0 when it
 * already does. `times` is sorted, oldest first.
 */
function waitFor(times: number[], limit: number, windowMs: number, now: number) {
  let inWindow = 0;
  for (let i = times.length - 1; i >= 0 && now - (times[i] as number) < windowMs; i--) inWindow++;
  if (inWindow < limit) return 0;
  const blocking = times[times.length - limit] as number;
  return Math.max(1, Math.ceil((blocking + windowMs - now) / 1000));
}

/**
 * Counts a question of `client` when it is within the limits.
 * Returns the seconds to wait when it isn't; a refused question isn't counted.
 * Uses rolling windows of one minute and 24 hours. Counts in memory, per server process.
 */
export function takeQuestion(
  client: string,
  limits: Pick<ReturnType<typeof aiChatLimits>, 'perMinute' | 'perDay' | 'globalPerDay'>,
  now = Date.now(),
): { ok: true } | { ok: false; retryAfter: number } {
  sweep(now);
  dropOld(everyone, now);
  const times = clients.get(client) ?? [];
  dropOld(times, now);

  const retryAfter = Math.max(
    waitFor(everyone, limits.globalPerDay, dayMs, now),
    waitFor(times, limits.perDay, dayMs, now),
    waitFor(times, limits.perMinute, minuteMs, now),
  );
  if (retryAfter > 0) return { ok: false, retryAfter };

  times.push(now);
  everyone.push(now);
  clients.set(client, times);
  return { ok: true };
}
