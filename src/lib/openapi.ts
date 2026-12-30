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
 * else to the reader. Throws when the file does not have an operation or a component.
 */
export async function getOpenAPIDocument(
  name: string,
  operations: OpenAPIOperation[],
): Promise<Document> {
  const { bundled } = await openapi.getSchema(name);
  const source = (bundled.components ?? {}) as Record<string, Record<string, unknown>>;
  const getComponent = (ref: string) => {
    const [, type, id] = componentRef.exec(ref) ?? [];
    if (!type || !Object.hasOwn(source[type] ?? {}, id))
      throw new Error(`${name} has no component for the reference ${ref}`);
    return { type, id, component: source[type][id] };
  };

  const paths: Record<string, Record<string, unknown>> = {};
  const security: Record<string, string[]>[] = [];
  let usesDefaultSecurity = false;
  for (const { path, method } of operations) {
    let pathItem = bundled.paths?.[path];
    if (pathItem?.$ref) pathItem = getComponent(pathItem.$ref).component as typeof pathItem;
    const operation = pathItem?.[method];
    if (!pathItem || !operation)
      throw new Error(`${name} has no operation ${method.toUpperCase()} ${path}`);
    if (!paths[path]) {
      paths[path] = {};
      for (const key of ['summary', 'description', 'servers', 'parameters'] as const)
        if (pathItem[key]) paths[path][key] = pathItem[key];
    }
    paths[path][method] = operation;
    usesDefaultSecurity ||= !operation.security;
    security.push(...(operation.security ?? bundled.security ?? []));
  }

  const components: Record<string, Record<string, unknown>> = {};
  const addReferenced = (value: unknown) => {
    if (typeof value !== 'object' || value === null) return;
    for (const [key, child] of Object.entries(value)) {
      if (key !== '$ref' || typeof child !== 'string') {
        addReferenced(child);
        continue;
      }
      const { type, id, component } = getComponent(child);
      components[type] ??= {};
      if (Object.hasOwn(components[type], id)) continue;
      components[type][id] = component;
      addReferenced(component);
    }
  };
  addReferenced(paths);
  // Operations name their security schemes without a `$ref`
  for (const scheme of new Set(security.flatMap(Object.keys)))
    addReferenced({ $ref: `#/components/securitySchemes/${scheme}` });

  const { openapi: version, info, servers } = bundled;
  return {
    openapi: version,
    info: { title: info?.title, version: info?.version },
    ...(servers && { servers }),
    ...(usesDefaultSecurity && bundled.security && { security: bundled.security }),
    paths,
    components,
  } as Document;
}
