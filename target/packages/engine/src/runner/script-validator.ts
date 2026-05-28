const FORBIDDEN_PATTERNS = [
  /require\s*\(\s*['"]fs['"]\s*\)/,
  /require\s*\(\s*['"]child_process['"]\s*\)/,
  /require\s*\(\s*['"]net['"]\s*\)/,
  /require\s*\(\s*['"]dgram['"]\s*\)/,
  /require\s*\(\s*['"]cluster['"]\s*\)/,
  /import\s+.*from\s+['"]fs['"]/,
  /import\s+.*from\s+['"]child_process['"]/,
  /import\s+.*from\s+['"]net['"]/,
  /process\.env/,
  /eval\s*\(/,
  /Function\s*\(/,
];

export type ValidationResult = {
  valid: boolean;
  errors: string[];
};

export function validateScript(content: string): ValidationResult {
  const errors: string[] = [];

  for (const pattern of FORBIDDEN_PATTERNS) {
    if (pattern.test(content)) {
      errors.push(`Forbidden pattern detected: ${pattern.source}`);
    }
  }

  return { valid: errors.length === 0, errors };
}
