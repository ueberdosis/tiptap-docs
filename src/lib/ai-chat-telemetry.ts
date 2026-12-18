import { OpenTelemetry } from '@ai-sdk/otel';
import { context, ROOT_CONTEXT, trace } from '@opentelemetry/api';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { PostHogSpanProcessor } from '@posthog/ai/otel';
import type { PostHogConfig } from './posthog-server.ts';

let processor: PostHogSpanProcessor | undefined;

function startTracing(config: PostHogConfig) {
  if (processor) return processor;
  const posthog = new PostHogSpanProcessor({
    projectToken: config.apiKey,
    host: config.host,
    privacyMode: true,
  });
  const sdk = new NodeSDK({
    autoDetectResources: false,
    resource: resourceFromAttributes({ 'service.name': 'docs-chat' }),
    metricReaders: [],
    logRecordProcessors: [],
    textMapPropagator: null,
    spanProcessors: [
      {
        onStart() {},
        onEnd(span) {
          if (span.instrumentationScope.name === 'docs-chat') posthog.onEnd(span);
        },
        shutdown: () => posthog.shutdown(),
        forceFlush: () => posthog.forceFlush(),
      },
    ],
  });
  sdk.start();
  processor = posthog;
  return processor;
}

export function startChatTrace(
  config: PostHogConfig,
  attributes: Record<string, string | boolean | number | undefined>,
  startTime: Date,
) {
  try {
    const exporter = startTracing(config);
    const tracer = trace.getTracer('docs-chat');
    const integration = new OpenTelemetry({ tracer, enrichSpan: () => attributes });
    const root = tracer.startSpan('ai.chat', { attributes, startTime }, ROOT_CONTEXT);
    const parent = trace.setSpan(ROOT_CONTEXT, root);
    return {
      id: root.spanContext().traceId,
      telemetry: { integrations: [integration], recordInputs: false, recordOutputs: false },
      run<T>(fn: () => T) {
        return context.with(parent, fn);
      },
      async finish(outcome: string, duration: number) {
        root.setAttribute('outcome', outcome);
        root.end(startTime.getTime() + duration);
        await exporter.forceFlush();
      },
    };
  } catch {
    return undefined;
  }
}
