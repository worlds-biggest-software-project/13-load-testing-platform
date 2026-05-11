import { describe, it, expect } from 'vitest';
import { VERSION } from '../index.js';

describe('@loadtest/engine', () => {
  it('exports version', () => {
    expect(VERSION).toBe('0.1.0');
  });
});
