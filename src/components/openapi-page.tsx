import { OpenAPIPageClient } from '@/components/openapi-page-client';
import { getOpenAPIDocument, type OpenAPIOperation } from '@/lib/openapi';

export type OpenAPIPageProps = {
  /** Name of the OpenAPI file in `src/lib/openapi.ts`. */
  document: string;
  /** Endpoints to show, for example `[{ path: '/api/documents', method: 'get' }]`. */
  operations: OpenAPIOperation[];
};

/** Endpoints of an OpenAPI file in Fumadocs' API view. The page writes the headings. */
export async function OpenAPIPage({ document, operations }: OpenAPIPageProps) {
  const bundled = await getOpenAPIDocument(document, operations);
  return <OpenAPIPageClient payload={{ bundled }} operations={operations} showDescription />;
}
