import { describe, it, expect } from 'vitest';
import { parseOpenAPISpec } from '../generators/openapi-parser.js';

const PETSTORE_SPEC = JSON.stringify({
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
      delete: {
        operationId: 'deletePet',
        summary: 'Delete a pet',
        parameters: [
          { name: 'petId', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: { '204': { description: 'Deleted' } },
      },
    },
  },
});

describe('E2E: OpenAPI spec parsing and validation', () => {
  it('parses the bundled petstore spec without errors', () => {
    const result = parseOpenAPISpec(PETSTORE_SPEC, 'json');
    expect(result).toBeDefined();
    expect(result.title).toBe('Petstore');
    expect(result.version).toBe('1.0.0');
  });

  it('extracts all CRUD endpoints', () => {
    const result = parseOpenAPISpec(PETSTORE_SPEC, 'json');
    expect(result.endpoints).toHaveLength(4);

    const methods = result.endpoints.map((e) => `${e.method} ${e.path}`);
    expect(methods).toContain('GET /pets');
    expect(methods).toContain('POST /pets');
    expect(methods).toContain('GET /pets/{petId}');
    expect(methods).toContain('DELETE /pets/{petId}');
  });

  it('extracts operation IDs for all endpoints', () => {
    const result = parseOpenAPISpec(PETSTORE_SPEC, 'json');
    const opIds = result.endpoints.map((e) => e.operationId);
    expect(opIds).toContain('listPets');
    expect(opIds).toContain('createPet');
    expect(opIds).toContain('showPetById');
    expect(opIds).toContain('deletePet');
  });

  it('extracts request body schema with required fields', () => {
    const result = parseOpenAPISpec(PETSTORE_SPEC, 'json');
    const createPet = result.endpoints.find((e) => e.operationId === 'createPet');
    expect(createPet).toBeDefined();
    expect(createPet!.requestBody).toBeDefined();
    expect(createPet!.requestBody!.contentType).toBe('application/json');
    expect(createPet!.requestBody!.required).toEqual(['name']);
    expect(createPet!.requestBody!.properties).toHaveProperty('name');
    expect(createPet!.requestBody!.properties).toHaveProperty('tag');
  });

  it('extracts path and query parameters', () => {
    const result = parseOpenAPISpec(PETSTORE_SPEC, 'json');
    const listPets = result.endpoints.find((e) => e.operationId === 'listPets');
    expect(listPets!.parameters).toHaveLength(1);
    expect(listPets!.parameters![0].name).toBe('limit');

    const showPet = result.endpoints.find((e) => e.operationId === 'showPetById');
    expect(showPet!.parameters).toHaveLength(1);
    expect(showPet!.parameters![0].name).toBe('petId');
    expect(showPet!.parameters![0].in).toBe('path');
    expect(showPet!.parameters![0].required).toBe(true);
  });
});
