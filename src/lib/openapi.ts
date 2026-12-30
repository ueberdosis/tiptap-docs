import type { Document } from 'fumadocs-openapi';
import { createOpenAPI } from 'fumadocs-openapi/server';

/**
 * OpenAPI files that pages can show with `<OpenAPIPage>`, by name. Import the file, since pages
 * render after the build, when the repository's files are gone:
 * `'my-api': async () => (await import('../../content/openapi/my-api.json')).default as Document`
 */
const documents: Record<string, () => Promise<Document>> = {};

const openapi = createOpenAPI({ input: documents });

export type OpenAPIOperation = NonNullable<
  import('fumadocs-openapi/ui').OpenAPIPageProps['operations']
>[number];

/** Names in `#/components/<type>/<name>` references. */
const componentRef = /^#\/components\/([^/]+)\/([^/]+)/;

/**
 * The OpenAPI file with only `operations` and the components they use, so a page sends nothing
 * else to the reader. Throws when the file does not have an operation.
 */
export async function getOpenAPIDocument(
  name: string,
  operations: OpenAPIOperation[],
): Promise<Document> {
  const { bundled } = await openapi.getSchema(name);
  const paths: Record<string, Record<string, unknown>> = {};
  for (const { path, method } of operations) {
    const pathItem = bundled.paths?.[path];
    const operation = pathItem?.[method];
    if (!operation) throw new Error(`${name} has no operation ${method.toUpperCase()} ${path}`);
    paths[path] ??= pathItem.parameters ? { parameters: pathItem.parameters } : {};
    paths[path][method] = operation;
  }

  const source = (bundled.components ?? {}) as Record<string, Record<string, unknown>>;
  const components: Record<string, Record<string, unknown>> = {};
  const addReferenced = (value: unknown) => {
    if (typeof value !== 'object' || value === null) return;
    for (const [key, child] of Object.entries(value)) {
      const match = key === '$ref' && typeof child === 'string' ? componentRef.exec(child) : null;
      if (!match) {
        addReferenced(child);
        continue;
      }
      const [, type, id] = match;
      const component = source[type]?.[id];
      if (component === undefined || components[type]?.[id] !== undefined) continue;
      components[type] ??= {};
      components[type][id] = component;
      addReferenced(component);
    }
  };
  addReferenced(paths);
  // Operations name their security schemes without a `$ref`
  if (source.securitySchemes) components.securitySchemes = source.securitySchemes;

  const { openapi: version, info, servers, security } = bundled;
  return {
    openapi: version,
    info: { title: info?.title, version: info?.version },
    ...(servers && { servers }),
    ...(security && { security }),
    paths,
    components,
  } as Document;
}
