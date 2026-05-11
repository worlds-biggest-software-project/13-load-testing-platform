import { describe, it, expect } from 'vitest';
import { VERSION } from '../index.js';

describe('@loadtest/web', () => {
  it('exports version', () => {
    expect(VERSION).toBeDefined();
  });
});
