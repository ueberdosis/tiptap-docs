'use client';

import dynamic from 'next/dynamic';

/** Fumadocs' API view, loaded only on pages that use it. */
export const OpenAPIPageClient = dynamic(async () => {
  const { createOpenAPIPage } = await import('fumadocs-openapi/ui');
  return createOpenAPIPage({
    // Readers would have to paste an API secret into the docs to send a request
    playground: { enabled: false },
  });
});
