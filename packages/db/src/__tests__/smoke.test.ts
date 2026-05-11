import { describe, it, expect } from 'vitest';
import { createDb, organizations, users, projects, scenarios, testRuns } from '../index.js';

describe('@loadtest/db', () => {
  it('exports createDb function', () => {
    expect(typeof createDb).toBe('function');
  });

  it('exports schema tables', () => {
    expect(organizations).toBeDefined();
    expect(users).toBeDefined();
    expect(projects).toBeDefined();
    expect(scenarios).toBeDefined();
    expect(testRuns).toBeDefined();
  });
});
