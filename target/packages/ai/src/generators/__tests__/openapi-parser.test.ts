import { describe, it, expect } from 'vitest';
import {
  parseOpenAPISpec,
  type ParsedEndpoint,
} from '../openapi-parser.js';

const PETSTORE_JSON = JSON.stringify({
  openapi: '3.0.3',
  info: { title: 'Petstore', version: '1.0.0' },
  paths: {
    '/pets': {
      get: {
        operationId: 'listPets',
        summary: 'List all pets',
        parameters: [
          { name: 'limit', in: 'query', schema: { type: 'integer' } },
        ],
        responses: { '200': { description: 'A list of pets' } },
      },
      post: {
        operationId: 'createPet',
        summary: 'Create a pet',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  tag: { type: 'string' },
                },
                required: ['name'],
              },
            },
          },
        },
        responses: { '201': { description: 'Created' } },
      },
    },
    '/pets/{petId}': {
      get: {
        operationId: 'showPetById',
        summary: 'Info for a specific pet',
        parameters: [
          { name: 'petId', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'A pet' } },
      },
    },
  },
});

const PETSTORE_YAML = `
openapi: "3.0.3"
info:
  title: Petstore
  version: "1.0.0"
paths:
  /pets:
    get:
      operationId: listPets
      summary: List all pets
      responses:
        "200":
          description: A list of pets
    post:
      operationId: createPet
      summary: Create a pet
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              properties:
                name:
                  type: string
              required:
                - name
      responses:
        "201":
          description: Created
`;

const WITH_REFS = JSON.stringify({
  openapi: '3.0.3',
  info: { title: 'Refs', version: '1.0.0' },
  paths: {
    '/items': {
      get: {
        responses: {
          '200': {
            description: 'OK',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ItemList' },
              },
            },
          },
        },
      },
    },
  },
  components: {
    schemas: {
      Item: {
        type: 'object',
        properties: { id: { type: 'string' }, name: { type: 'string' } },
      },
      ItemList: {
        type: 'array',
        items: { $ref: '#/components/schemas/Item' },
      },
    },
  },
});

const WITH_SECURITY = JSON.stringify({
  openapi: '3.0.3',
  info: { title: 'Secured', version: '1.0.0' },
  security: [{ bearerAuth: [] }],
  paths: {
    '/data': {
      get: {
        responses: { '200': { description: 'OK' } },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
      apiKey: {
        type: 'apiKey',
        in: 'header',
        name: 'X-API-Key',
      },
    },
  },
});

describe('OpenAPI Parser', () => {
  describe('JSON parsing', () => {
    it('parses endpoints from JSON spec', () => {
      const result = parseOpenAPISpec(PETSTORE_JSON, 'json');
      expect(result.endpoints).toHaveLength(3);
      const paths = result.endpoints.map((e: ParsedEndpoint) => `${e.method} ${e.path}`);
      expect(paths).toContain('GET /pets');
      expect(paths).toContain('POST /pets');
      expect(paths).toContain('GET /pets/{petId}');
    });

    it('extracts request body schema', () => {
      const result = parseOpenAPISpec(PETSTORE_JSON, 'json');
      const createPet = result.endpoints.find(
        (e: ParsedEndpoint) => e.method === 'POST' && e.path === '/pets',
      );
      expect(createPet).toBeDefined();
      expect(createPet!.requestBody).toBeDefined();
      expect(createPet!.requestBody!.required).toEqual(['name']);
    });

    it('extracts path and query parameters', () => {
      const result = parseOpenAPISpec(PETSTORE_JSON, 'json');
      const listPets = result.endpoints.find(
        (e: ParsedEndpoint) => e.method === 'GET' && e.path === '/pets',
      );
      expect(listPets!.parameters).toHaveLength(1);
      expect(listPets!.parameters![0].name).toBe('limit');
      expect(listPets!.parameters![0].in).toBe('query');
    });
  });

  describe('YAML parsing', () => {
    it('parses endpoints from YAML spec', () => {
      const result = parseOpenAPISpec(PETSTORE_YAML, 'yaml');
      expect(result.endpoints.length).toBeGreaterThanOrEqual(2);
      const paths = result.endpoints.map((e: ParsedEndpoint) => `${e.method} ${e.path}`);
      expect(paths).toContain('GET /pets');
      expect(paths).toContain('POST /pets');
    });
  });

  describe('$ref resolution', () => {
    it('resolves local $ref pointers in schemas', () => {
      const result = parseOpenAPISpec(WITH_REFS, 'json');
      expect(result.schemas).toBeDefined();
      expect(result.schemas!['Item']).toBeDefined();
      expect(result.schemas!['ItemList']).toBeDefined();
    });
  });

  describe('security schemes', () => {
    it('extracts security scheme definitions', () => {
      const result = parseOpenAPISpec(WITH_SECURITY, 'json');
      expect(result.securitySchemes).toBeDefined();
      expect(result.securitySchemes!['bearerAuth']).toBeDefined();
      expect(result.securitySchemes!['bearerAuth'].type).toBe('http');
      expect(result.securitySchemes!['bearerAuth'].scheme).toBe('bearer');
    });

    it('extracts global security requirements', () => {
      const result = parseOpenAPISpec(WITH_SECURITY, 'json');
      expect(result.globalSecurity).toBeDefined();
      expect(result.globalSecurity).toContainEqual({ bearerAuth: [] });
    });
  });

  describe('invalid specs', () => {
    it('throws on empty input', () => {
      expect(() => parseOpenAPISpec('', 'json')).toThrow();
    });

    it('throws on missing openapi version', () => {
      const invalid = JSON.stringify({ info: { title: 'No version' }, paths: {} });
      expect(() => parseOpenAPISpec(invalid, 'json')).toThrow(/openapi/i);
    });

    it('throws on malformed JSON', () => {
      expect(() => parseOpenAPISpec('{not json', 'json')).toThrow();
    });

    it('throws on malformed YAML', () => {
      expect(() => parseOpenAPISpec('{{{{', 'yaml')).toThrow();
    });
  });
});
