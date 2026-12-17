import { z } from 'zod';
import type { ChatUIMessage } from '@/components/ai/search';

const moderationResponse = z.object({
  results: z.array(z.object({ flagged: z.boolean() })),
});

/** Split on Unicode characters. Overlap keeps context at chunk boundaries. */
function moderationInputs(messages: ChatUIMessage[]) {
  const text = messages
    .map((message) =>
      message.parts
        .map((part) => {
          if (part.type === 'text') return part.text;
          if (part.type === 'data-client') return JSON.stringify(part.data);
          return '';
        })
        .join(''),
    )
    .join('\n');

  // Each character takes at most four UTF-8 bytes.
  const chars = Array.from(text);
  const size = 6000;
  const overlap = 256;
  const inputs: string[] = [];
  for (let start = 0; start < chars.length; start += size - overlap) {
    inputs.push(chars.slice(start, start + size).join(''));
    if (start + size >= chars.length) break;
  }
  return inputs;
}

export async function moderateChat(
  messages: ChatUIMessage[],
  signal: AbortSignal,
): Promise<'safe' | 'flagged' | 'unavailable'> {
  const input = moderationInputs(messages);
  if (!input.length) return 'unavailable';

  try {
    const response = await fetch('https://api.openai.com/v1/moderations', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model: 'omni-moderation-latest', input }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
    });
    if (!response.ok) return 'unavailable';

    const { results } = moderationResponse.parse(await response.json());
    if (results.length !== input.length) return 'unavailable';
    return results.some((result) => result.flagged) ? 'flagged' : 'safe';
  } catch {
    return 'unavailable';
  }
}
