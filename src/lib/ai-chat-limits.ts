/** Limits of the AI chat, from environment variables. Server only. */
export function aiChatLimits() {
  return {
    /** questions per client per minute */
    perMinute: envInt('AI_CHAT_LIMIT_PER_MINUTE', 10),
    /** questions per client per UTC day */
    perDay: envInt('AI_CHAT_LIMIT_PER_DAY', 100),
    /** questions of all clients together per UTC day */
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

interface ClientUsage {
  /** start times of the questions in the last minute */
  recent: number[];
  today: number;
}

let day = '';
let globalToday = 0;
const clients = new Map<string, ClientUsage>();

/**
 * Counts a question of `client` when it is within the limits.
 * Returns the seconds to wait when it isn't; a refused question isn't counted.
 * Counts in memory, per server process.
 */
export function takeQuestion(
  client: string,
  limits: Pick<ReturnType<typeof aiChatLimits>, 'perMinute' | 'perDay' | 'globalPerDay'>,
  now = Date.now(),
): { ok: true } | { ok: false; retryAfter: number } {
  const today = new Date(now).toISOString().slice(0, 10);
  if (today !== day) {
    day = today;
    globalToday = 0;
    clients.clear();
  }

  const untilTomorrow = Math.ceil((Date.parse(`${today}T00:00:00Z`) + 86_400_000 - now) / 1000);
  if (globalToday >= limits.globalPerDay) return { ok: false, retryAfter: untilTomorrow };

  const usage = clients.get(client) ?? { recent: [], today: 0 };
  if (usage.today >= limits.perDay) return { ok: false, retryAfter: untilTomorrow };

  usage.recent = usage.recent.filter((time) => now - time < minuteMs);
  const oldest = usage.recent[0];
  if (oldest !== undefined && usage.recent.length >= limits.perMinute) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((oldest + minuteMs - now) / 1000)) };
  }

  usage.recent.push(now);
  usage.today++;
  globalToday++;
  clients.set(client, usage);
  return { ok: true };
}
