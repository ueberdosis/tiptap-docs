import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { ChatUIMessage } from '../components/ai/search';
import { sanitizeChatText } from './ai-chat-sanitize.ts';
import { startChatTrace } from './ai-chat-telemetry.ts';
import { getDistinctId, getPostHogConfig, sendPostHogEvent } from './posthog-server.ts';
import { siteUrl } from './shared.ts';
import type { VersionName } from './versions';

type Outcome =
  | 'completed'
  | 'cancelled'
  | 'blocked'
  | 'flagged'
  | 'rate_limited'
  | 'moderation_error'
  | 'model_error'
  | 'unavailable'
  | 'origin_denied'
  | 'invalid';

type Recording = { question: ChatUIMessage; answer: string; pages: Set<string> };

function docsPath(location: string | undefined, pages: Set<string>) {
  if (!location) return;
  const url = URL.parse(location);
  if (url?.origin === siteUrl && pages.has(url.pathname)) return url.pathname;
}

export function chatMetrics(req: Request) {
  const config = getPostHogConfig();
  if (!config) return;
  const startTime = new Date();
  const start = performance.now();
  const elapsed = () => Math.round(performance.now() - start);
  const client = getDistinctId(req.headers, new URL(req.url).host).catch(() => undefined);
  const properties: Record<string, string | boolean | number | undefined> = {
    $geoip_disable: true,
    $process_person_profile: false,
  };
  const searches: { paths?: string[] }[] = [];
  let trace: ReturnType<typeof startChatTrace>;
  let outcome: Outcome | undefined;
  let event = 'docs_chat_rejected';
  let moderationStart = 0;
  let recording: Recording | undefined;

  return {
    question(
      id: unknown,
      trigger: unknown,
      version: VersionName,
      message: ChatUIMessage,
      pages: Set<string>,
    ) {
      const session = z.uuidv4().safeParse(id);
      properties.$ai_session_id = session.success ? session.data : undefined;
      properties.question_id = createHash('sha256').update(message.id).digest('hex');
      properties.retry = trigger === 'regenerate-message';
      properties.version = version;
      properties.path = docsPath(
        message.parts.find((part) => part.type === 'data-client')?.data.location,
        pages,
      );
      if (!properties.retry && (process.env.AI_CHAT_RECORDING ?? 'true') === 'true') {
        recording = { question: message, answer: '', pages };
      }
      moderationStart = performance.now();
    },
    moderated() {
      properties.moderation_ms = Math.round(performance.now() - moderationStart);
    },
    async accept() {
      event = properties.retry ? 'docs_chat_retry' : 'docs_chat_turn';
      const distinctId = await client;
      if (distinctId) {
        trace = startChatTrace(
          config,
          { ...properties, 'posthog.distinct_id': distinctId },
          startTime,
        );
        properties.$ai_trace_id = trace?.id;
      }
      return trace;
    },
    text(delta: string) {
      properties.first_text_ms ??= elapsed();
      if (recording) recording.answer += delta;
    },
    search(paths?: string[]) {
      searches.push({ paths });
    },
    finish(result: Outcome) {
      // A provider block also aborts the stream.
      if (result === 'blocked' || !outcome || outcome === 'completed') outcome = result;
    },
    async flush() {
      const duration = elapsed();
      if (req.signal.aborted && outcome !== 'blocked') outcome = 'cancelled';
      outcome ??= event === 'docs_chat_rejected' ? 'invalid' : 'model_error';
      const distinctId = await client;
      if (!distinctId) return;
      const send = (event: string, data: object) =>
        sendPostHogEvent(config, {
          event,
          distinct_id: distinctId,
          timestamp: startTime.toISOString(),
          properties: { ...properties, ...data },
        });
      await Promise.allSettled([
        trace?.finish(outcome, duration),
        send(event, {
          ...(outcome === 'completed' && event === 'docs_chat_turn' && recording
            ? sanitizeTurn(recording)
            : {}),
          outcome,
          duration_ms: duration,
          search_count: searches.length,
          search_failures: searches.filter((search) => !search.paths).length,
        }),
        ...searches.map(({ paths }) =>
          send('docs_chat_search', {
            failed: !paths,
            result_count: paths?.length,
            paths,
          }),
        ),
      ]);
    },
  };
}

function sanitizeTurn({ question, answer, pages }: Recording) {
  try {
    const text = question.parts.map((part) => (part.type === 'text' ? part.text : '')).join('');
    if (!text.trim() || !answer.trim()) return;
    return { question: sanitizeChatText(text, pages), answer: sanitizeChatText(answer, pages) };
  } catch {
    return;
  }
}
