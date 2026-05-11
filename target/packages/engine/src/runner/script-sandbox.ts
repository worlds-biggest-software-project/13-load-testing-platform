import type { Stage } from '@loadtest/core';
import { pathToFileURL } from 'node:url';

/**
 * Options that can be exported from a user test script.
 */
export type ScriptOptions = {
  stages?: Stage[];
  thresholds?: Record<string, string[]>;
  duration?: string;
  vus?: number;
};

/**
 * The result of loading a test script.
 */
export type ScriptExports = {
  options: ScriptOptions;
  iterationFn: () => Promise<void>;
};

/**
 * Loads a user-provided test script and extracts its exports.
 * For MVP, uses dynamic import(). vm.Module can be added later for production hardening.
 *
 * The script must have:
 * - A default export that is an async function (the iteration function)
 * - An optional `options` named export with configuration
 */
export async function loadScript(scriptPath: string): Promise<ScriptExports> {
  // Convert to file URL for dynamic import compatibility
  const fileUrl = pathToFileURL(scriptPath).href;
  const mod = await import(fileUrl);

  // Extract default export (iteration function)
  const iterationFn = mod.default;
  if (typeof iterationFn !== 'function') {
    throw new Error(
      `Script "${scriptPath}" must have a default export that is a function. ` +
      `Got: ${typeof iterationFn}`
    );
  }

  // Extract options (optional)
  const options: ScriptOptions = mod.options ?? {};

  return { options, iterationFn };
}
