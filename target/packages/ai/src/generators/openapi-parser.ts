import YAML from 'yaml';

export type ParsedParameter = {
  name: string;
  in: 'path' | 'query' | 'header' | 'cookie';
  required?: boolean;
  schema?: Record<string, unknown>;
};

export type ParsedRequestBody = {
  contentType: string;
  properties?: Record<string, unknown>;
  required?: string[];
  schema?: Record<string, unknown>;
};

export type ParsedEndpoint = {
  method: string;
  path: string;
  operationId?: string;
  summary?: string;
  parameters?: ParsedParameter[];
  requestBody?: ParsedRequestBody;
  responses?: Record<string, { description?: string }>;
  security?: Record<string, string[]>[];
};

export type SecurityScheme = {
  type: string;
  scheme?: string;
  bearerFormat?: string;
  in?: string;
  name?: string;
};

export type ParsedOpenAPI = {
  title: string;
  version: string;
  endpoints: ParsedEndpoint[];
  schemas?: Record<string, Record<string, unknown>>;
  securitySchemes?: Record<string, SecurityScheme>;
  globalSecurity?: Record<string, string[]>[];
};

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'] as const;

function resolveRef(doc: Record<string, unknown>, ref: string): unknown {
  const parts = ref.replace('#/', '').split('/');
  let current: unknown = doc;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in (current as Record<string, unknown>)) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return current;
}

function deepResolveRefs(
  obj: unknown,
  doc: Record<string, unknown>,
  seen = new Set<string>(),
): unknown {
  if (obj === null || obj === undefined || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map((item) => deepResolveRefs(item, doc, seen));

  const record = obj as Record<string, unknown>;
  if (typeof record['$ref'] === 'string') {
    const ref = record['$ref'];
    if (seen.has(ref)) return record;
    seen.add(ref);
    const resolved = resolveRef(doc, ref);
    return deepResolveRefs(resolved, doc, seen);
  }

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    result[key] = deepResolveRefs(value, doc, seen);
  }
  return result;
}

export function parseOpenAPISpec(
  content: string,
  format: 'json' | 'yaml',
): ParsedOpenAPI {
  if (!content || content.trim().length === 0) {
    throw new Error('Empty OpenAPI spec content');
  }

  let doc: Record<string, unknown>;
  if (format === 'json') {
    doc = JSON.parse(content) as Record<string, unknown>;
  } else {
    doc = YAML.parse(content) as Record<string, unknown>;
    if (!doc || typeof doc !== 'object') {
      throw new Error('Failed to parse YAML content');
    }
  }

  if (!doc.openapi || typeof doc.openapi !== 'string') {
    throw new Error('Missing or invalid openapi version field');
  }

  const info = doc.info as Record<string, unknown> | undefined;
  const paths = doc.paths as Record<string, Record<string, unknown>> | undefined;

  const endpoints: ParsedEndpoint[] = [];

  if (paths) {
    for (const [path, pathItem] of Object.entries(paths)) {
      for (const method of HTTP_METHODS) {
        const operation = pathItem[method] as Record<string, unknown> | undefined;
        if (!operation) continue;

        const endpoint: ParsedEndpoint = {
          method: method.toUpperCase(),
          path,
          operationId: operation.operationId as string | undefined,
          summary: operation.summary as string | undefined,
        };

        const params = operation.parameters as Record<string, unknown>[] | undefined;
        if (params) {
          endpoint.parameters = params.map((p) => {
            const resolved = deepResolveRefs(p, doc) as Record<string, unknown>;
            return {
              name: resolved.name as string,
              in: resolved.in as ParsedParameter['in'],
              required: resolved.required as boolean | undefined,
              schema: resolved.schema as Record<string, unknown> | undefined,
            };
          });
        }

        const requestBody = operation.requestBody as Record<string, unknown> | undefined;
        if (requestBody) {
          const resolved = deepResolveRefs(requestBody, doc) as Record<string, unknown>;
          const bodyContent = resolved.content as Record<string, Record<string, unknown>> | undefined;
          if (bodyContent) {
            const contentType = Object.keys(bodyContent)[0] ?? 'application/json';
            const mediaType = bodyContent[contentType];
            const schema = mediaType?.schema as Record<string, unknown> | undefined;
            endpoint.requestBody = {
              contentType,
              properties: schema?.properties as Record<string, unknown> | undefined,
              required: schema?.required as string[] | undefined,
              schema,
            };
          }
        }

        if (operation.security) {
          endpoint.security = operation.security as Record<string, string[]>[];
        }

        endpoints.push(endpoint);
      }
    }
  }

  const result: ParsedOpenAPI = {
    title: (info?.title as string) ?? 'Unknown',
    version: (info?.version as string) ?? '0.0.0',
    endpoints,
  };

  const components = doc.components as Record<string, unknown> | undefined;
  if (components?.schemas) {
    const resolved = deepResolveRefs(components.schemas, doc) as Record<
      string,
      Record<string, unknown>
    >;
    result.schemas = resolved;
  }

  if (components?.securitySchemes) {
    const schemes = components.securitySchemes as Record<string, Record<string, unknown>>;
    result.securitySchemes = {};
    for (const [name, scheme] of Object.entries(schemes)) {
      result.securitySchemes[name] = {
        type: scheme.type as string,
        scheme: scheme.scheme as string | undefined,
        bearerFormat: scheme.bearerFormat as string | undefined,
        in: scheme.in as string | undefined,
        name: scheme.name as string | undefined,
      };
    }
  }

  if (doc.security) {
    result.globalSecurity = doc.security as Record<string, string[]>[];
  }

  return result;
}
