import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { stepCountIs, streamText, tool } from 'ai';
import { convertArrayToReadableStream, MockLanguageModelV4 } from 'ai/test';
import { z } from 'zod';

test('local and preview builds disable chat capture', () => {
  for (const environment of ['development', 'preview']) {
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `
      import { chatMetrics } from './src/lib/ai-chat-metrics.ts';
      if (chatMetrics(new Request('https://tiptap.dev/docs/api/chat'))) process.exit(1);
    `,
      ],
      { env: { ...process.env, NEXT_PUBLIC_ENVIRONMENT: environment, POSTHOG_API_KEY: 'test' } },
    );
  }
});

test('chat metrics with a local PostHog receiver', async (t) => {
  const events: { event: string; properties: Record<string, unknown> }[] = [];
  const traces: string[] = [];
  let refuse = false;
  let timeout = false;
  const server = createServer(async (req, res) => {
    if (timeout) return;
    if (refuse) {
      res.writeHead(400).end();
      return;
    }
    let body = '';
    for await (const chunk of req) body += chunk;
    if (req.url === '/i/v0/ai/otel') traces.push(body);
    else events.push(JSON.parse(body));
    res.end('{}');
  });
  server.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address !== 'string');
  process.env.NEXT_PUBLIC_ENVIRONMENT = 'production';
  delete process.env.AI_CHAT_RECORDING;
  process.env.POSTHOG_HOST = `http://127.0.0.1:${address.port}`;
  process.env.POSTHOG_API_KEY = 'test';
  const { chatMetrics } = await import('../src/lib/ai-chat-metrics.ts');
  const req = new Request('https://tiptap.dev/docs/api/chat', {
    headers: { 'x-forwarded-for': '8.8.8.8' },
  });
  const session = crypto.randomUUID();
  const metrics = chatMetrics(req);
  assert(metrics);
  metrics.question(
    session,
    'submit-message',
    'latest',
    {
      role: 'user',
      id: 'secret-id',
      parts: [
        { type: 'text', text: 'How do I use Link? secret-question@example.com' },
        {
          type: 'data-client',
          data: {
            location: 'https://tiptap.dev/docs/editor?secret-query#secret-hash',
            title: 'secret-title',
          },
        },
      ],
    },
    new Set(['/docs/editor']),
  );
  metrics.moderated();
  const trace = await metrics.accept();
  assert(trace);
  const usage = {
    inputTokens: { total: 12, noCache: 12, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: 5, text: 5, reasoning: 0 },
  };
  const model = new MockLanguageModelV4({
    doStream: [
      {
        stream: convertArrayToReadableStream([
          {
            type: 'tool-call',
            toolCallId: 'call',
            toolName: 'search',
            input: '{"query":"secret-query"}',
          },
          { type: 'finish', finishReason: { unified: 'tool-calls', raw: undefined }, usage },
        ]),
      },
      {
        stream: convertArrayToReadableStream([
          { type: 'text-start', id: 'a' },
          { type: 'text-delta', id: 'a', delta: 'Use Link. sk-' },
          { type: 'text-delta', id: 'a', delta: 'secret-answer' },
          { type: 'text-end', id: 'a' },
          { type: 'finish', finishReason: { unified: 'stop', raw: undefined }, usage },
        ]),
      },
    ],
  });
  const result = trace.run(() =>
    streamText({
      model,
      telemetry: trace.telemetry,
      instructions: 'secret-system',
      prompt: 'secret-question',
      stopWhen: stepCountIs(2),
      tools: {
        search: tool({
          inputSchema: z.object({ query: z.string() }),
          execute: async () => {
            metrics.search(['/docs/editor']);
            return 'secret-doc';
          },
        }),
      },
      onChunk({ chunk }) {
        if (chunk.type === 'text-delta') metrics.text(chunk.text);
      },
    }),
  );
  assert.equal(await result.text, 'Use Link. sk-secret-answer');
  metrics.finish('completed');
  await metrics.flush();
  assert.equal(events.length, 2);
  const turn = events.find((e) => e.event === 'docs_chat_turn')?.properties;
  assert(turn);
  assert.equal(turn.question, 'How do I use Link? [email]');
  assert.equal(turn.answer, 'Use Link. [credential]');
  assert.equal(events.filter((e) => e.properties.question || e.properties.answer).length, 1);
  assert.doesNotMatch(traces.join(''), /How do I use Link|Use Link/);
  assert.equal(turn.$ai_session_id, session);
  assert.equal(turn.$ai_trace_id, trace.id);
  assert.equal(typeof turn.moderation_ms, 'number');
  assert(Number(turn.duration_ms) >= Number(turn.first_text_ms));
  assert.equal(turn.path, '/docs/editor');
  assert.equal(turn.search_count, 1);
  assert.equal(typeof turn.first_text_ms, 'number');
  assert.equal(events.find((e) => e.event === 'docs_chat_search')?.properties.result_count, 1);
  assert.doesNotMatch(JSON.stringify({ events, traces }), /secret-|8\.8\.8\.8/);
  type Span = {
    name: string;
    traceId: string;
    attributes: { key: string; value: { intValue?: number } }[];
  };
  const spans: Span[] = traces.flatMap(
    (body) => JSON.parse(body).resourceSpans[0].scopeSpans[0].spans,
  );
  assert(spans.every((span) => span.traceId === trace.id));
  const calls = spans.filter((span) => span.name.startsWith('chat '));
  assert.equal(calls.length, 2);
  assert.equal(spans.filter((span) => span.name === 'execute_tool search').length, 1);
  for (const call of calls) {
    assert.equal(
      call.attributes.find((a) => a.key === 'gen_ai.usage.input_tokens')?.value.intValue,
      12,
    );
    assert.equal(
      call.attributes.find((a) => a.key === 'gen_ai.usage.output_tokens')?.value.intValue,
      5,
    );
  }
  assert(traces.join('').includes(session));

  for (const outcome of ['flagged', 'moderation_error', 'rate_limited'] as const) {
    const rejected = chatMetrics(req);
    assert(rejected);
    rejected.finish(outcome);
    await rejected.flush();
    assert.equal(events.at(-1)?.event, 'docs_chat_rejected');
    assert.equal(events.at(-1)?.properties.outcome, outcome);
  }
  const retry = chatMetrics(req);
  assert(retry);
  retry.question(
    session,
    'regenerate-message',
    'latest',
    {
      role: 'user',
      id: 'secret-id',
      parts: [{ type: 'text', text: 'secret-question' }],
    },
    new Set(),
  );
  const retryTrace = await retry.accept();
  assert(retryTrace);
  assert.notEqual(retryTrace.id, trace.id);
  retry.search([]);
  retry.search();
  retry.finish('blocked');
  retry.finish('cancelled');
  await retry.flush();
  const blocked = events.find((e) => e.event === 'docs_chat_retry')?.properties;
  assert.equal(blocked?.question_id, turn.question_id);
  assert.equal(blocked?.outcome, 'blocked');
  assert.equal(blocked?.search_failures, 1);
  assert(events.some((e) => e.properties.result_count === 0));
  assert.equal(events.filter((e) => e.event === 'docs_chat_turn').length, 1);

  const disconnect = new AbortController();
  const followUp = chatMetrics(new Request(req, { signal: disconnect.signal }));
  assert(followUp);
  followUp.question(
    session,
    'submit-message',
    'latest',
    {
      role: 'user',
      id: 'secret-id-follow-up',
      parts: [
        { type: 'text', text: 'What about sk-' },
        { type: 'text', text: 'secret-key? My API key is: secret-value client_ip:192.168.1.20' },
      ],
    },
    new Set(),
  );
  await followUp.accept();
  followUp.text('Use a token: sk-secret-key. Authorization: Token ');
  followUp.text('secret-header client_ip:2001:db8::1');
  followUp.finish('completed');
  disconnect.abort();
  await followUp.flush();
  assert.equal(events.at(-1)?.properties.outcome, 'completed');
  const turns = events.filter((e) => e.event === 'docs_chat_turn').map((e) => e.properties);
  assert.deepEqual(
    turns.map((t) => [t.$ai_session_id, t.question, t.answer]),
    [
      [session, 'How do I use Link? [email]', 'Use Link. [credential]'],
      [
        session,
        'What about [credential]? My [credential] client_ip:[ip]',
        'Use a [credential] [credential] client_ip:[ip]',
      ],
    ],
  );
  assert.notEqual(turns[0].question_id, turns[1].question_id);

  const controller = new AbortController();
  const cancelled = chatMetrics(new Request(req, { signal: controller.signal }));
  assert(cancelled);
  const newSession = crypto.randomUUID();
  cancelled.question(
    newSession,
    'submit-message',
    'v2',
    {
      role: 'user',
      id: 'secret-id-2',
      parts: [
        {
          type: 'data-client',
          data: { location: 'https://tiptap.dev/docs/secret-path', title: 'secret-title' },
        },
      ],
    },
    new Set(['/docs/v2/editor']),
  );
  await cancelled.accept();
  cancelled.text('secret-partial');
  controller.abort();
  await cancelled.flush();
  assert.equal(events.at(-1)?.properties.outcome, 'cancelled');

  assert.equal(events.at(-1)?.properties.$ai_session_id, newSession);
  assert.equal(events.at(-1)?.properties.path, undefined);
  const failed = chatMetrics(req);
  assert(failed);
  const failureTrace = await failed.accept();
  assert(failureTrace);
  const failure = failureTrace.run(() =>
    streamText({
      model: new MockLanguageModelV4({
        doStream: async () => {
          throw new Error('secret-failure');
        },
      }),
      telemetry: failureTrace.telemetry,
      prompt: 'secret-question',
      maxRetries: 0,
      onError() {},
    }),
  );
  await failure.consumeStream();
  failed.finish('model_error');
  await failed.flush();
  assert.equal(events.at(-1)?.properties.outcome, 'model_error');
  assert.doesNotMatch(JSON.stringify({ events, traces }), /secret-|8\.8\.8\.8/);

  for (const mode of [
    'disabled',
    'oversized',
    'retry',
    'blocked',
    'flagged',
    'cancelled',
    'model_error',
  ] as const) {
    const attempt = chatMetrics(req);
    assert(attempt);
    if (mode === 'disabled') process.env.AI_CHAT_RECORDING = 'false';
    attempt.question(
      session,
      mode === 'retry' ? 'regenerate-message' : 'submit-message',
      'latest',
      {
        role: 'user',
        id: 'secret-id',
        parts: [{ type: 'text', text: 'secret-question' }],
      },
      new Set(),
    );
    await attempt.accept();
    attempt.text(mode === 'oversized' ? 'x'.repeat(64_001) : 'secret-answer');
    const outcome =
      mode === 'disabled' || mode === 'oversized' || mode === 'retry' ? 'completed' : mode;
    attempt.finish(outcome);
    await attempt.flush();
    const last = events.at(-1)?.properties;
    assert.equal(last?.outcome, outcome);
    assert.equal(typeof last?.first_text_ms, 'number');
    assert.equal(last?.question, undefined, mode);
    assert.equal(last?.answer, undefined, mode);
    delete process.env.AI_CHAT_RECORDING;
  }
  assert.doesNotMatch(JSON.stringify({ events, traces }), /secret-|8\.8\.8\.8/);

  refuse = true;
  const offline = chatMetrics(req);
  assert(offline);
  await offline.accept();
  offline.finish('completed');
  await offline.flush();
  timeout = true;
  process.env.POSTHOG_CAPTURE_TIMEOUT_MS = '20';
  const slow = chatMetrics(req);
  assert(slow);
  slow.finish('rate_limited');
  await slow.flush();
  delete process.env.POSTHOG_API_KEY;
  assert.equal(chatMetrics(req), undefined);
});

test('redacts bare and labeled IPv4, IPv6 and IPv4-mapped IPv6 addresses', async () => {
  const { sanitizeChatText } = await import('../src/lib/ai-chat-sanitize.ts');
  const pages = new Set<string>();
  const addresses = ['192.168.1.20', '2001:db8::1', '::1', '::ffff:192.168.1.20'];
  for (const prefix of ['', 'client_ip:', 'source:', 'IP: ']) {
    const text = addresses.map((ip) => prefix + ip).join(', ');
    assert.equal(sanitizeChatText(text, pages), addresses.map(() => `${prefix}[ip]`).join(', '));
  }
  assert.equal(sanitizeChatText('Time:12:30 version:1.2.3', pages), 'Time:12:30 version:1.2.3');
});

test('keeps trailing punctuation on docs links and redacted paths', async () => {
  const { sanitizeChatText } = await import('../src/lib/ai-chat-sanitize.ts');
  const pages = new Set(['/docs/editor']);
  const clean = (text: string) => sanitizeChatText(text, pages);
  for (const suffix of ['.', ',', '!', '?', ':', ';', '...']) {
    const expected = `See /docs/editor${suffix}`;
    assert.equal(clean(`See https://tiptap.dev/docs/editor${suffix}`), expected);
    assert.equal(clean(`See /docs/editor${suffix}`), expected);
  }
  assert.equal(clean('/docs/editor?key=secret#section.'), '/docs/editor.');
  assert.equal(clean('/docs/private, /Users/private.'), '[url], [path].');
});

test('redacts private data and keeps short API names and known docs paths', async () => {
  const { sanitizeChatText } = await import('../src/lib/ai-chat-sanitize.ts');
  const longPath = '/docs/editor/extensions/functionality/character-count';
  const pages = new Set(['/docs/editor', longPath]);
  const clean = (text: string) => sanitizeChatText(text, pages);
  const api = 'Next.js 15 with `@tiptap/react`, `editor.isActive()` and `setContent()`';
  assert.equal(clean(api), api);
  assert.equal(clean('My API key is: demo-value'), 'My [credential]');
  assert.equal(clean('Authorization: Token demo-value'), '[credential]');
  assert.equal(clean(longPath), longPath);
  assert.equal(clean('-   ```ts\nsecret\n```'), '[code]');
  assert.equal(clean('Before\n```ts\nsecret\n```\nAfter'), 'Before\n[code]\nAfter');
  assert.equal(clean('> ~~~js\n> secret\n> ~~~'), '[code]');
  assert.equal(clean('Before\n    secret\n    secret\nAfter'), 'Before\n[code]\nAfter');
  assert.equal(clean('Before\n````js\nsecret\n```\nsecret'), 'Before\n[code]');
  assert.equal(clean('before\r\n```\r\nsecret'), 'before\n[code]');
  assert.equal(
    clean('Use [Editor](https://tiptap.dev/docs/editor?token=secret#secret)'),
    'Use [Editor](/docs/editor)',
  );
  for (const url of [
    'https://tiptap.dev/docs/secret',
    'https://tiptap.dev.secret.com/docs/editor',
    'http://user:secret@host.internal/private',
    'https://foo.local/api?a[]=123&b=private',
    'http://[::1]:3000/app?key=secret',
    'localhost:3000/admin',
    'wiki.internal/user?name=secret',
    '//intranet/private',
  ])
    assert.equal(clean(url), '[url]', url);
  assert.equal(clean('dev+test@example.com 127.0.0.1 2001:db8::1 ::1'), '[email] [ip] [ip] [ip]');
  assert.equal(
    clean('/Users/dev/private.txt C:\\Users\\dev\\secret ~/private'),
    '[path] [path] [path]',
  );
  for (const credential of [
    'Authorization: Bearer abc123',
    'OPENAI_API_KEY=secret',
    'SECRET_KEY=private',
    'Cookie: session=secret; another=secret',
    'password="my private phrase"',
    'sk-proj-secret',
    'ghp_secret',
    'eyJabc.xyz.abc',
    'access_token: secret',
  ])
    assert.equal(clean(credential), '[credential]', credential);
  assert.equal(
    clean('-----BEGIN RSA PRIVATE KEY-----\nsecret\n-----END RSA PRIVATE KEY-----'),
    '[key]',
  );
  assert.equal(clean('-----BEGIN CERTIFICATE-----\nsecret'), '[key]');
  assert.equal(clean('YQ'.repeat(48)), '[encoded data]');
});
