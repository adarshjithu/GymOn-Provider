export const POPULAR_GYM_RULES = [
  'Carry clean indoor shoes',
  'Bring a workout towel',
  'Wipe equipment after use',
  'Re-rack weights after use',
  'Wear proper gym attire',
  'Carry a water bottle',
  'No food on the workout floor',
  'No photography without consent',
  'Follow trainer instructions',
  'Respect personal space',
];

export const DEFAULT_GYM_RULES = [
  'Carry clean indoor shoes',
  'Bring a workout towel',
  'Wipe equipment after use',
];

export function parseGymRules(raw?: string): string[] {
  if (!raw || typeof raw !== 'string') return [];
  const items = raw
    .split(/\r?\n/)
    .flatMap((line) => line.split(','))
    .map((s) => s.replace(/^[\s•✓-]+/, '').trim())
    .filter(Boolean);
  return Array.from(new Set(items));
}

export function formatGymRules(rules: string[]): string {
  return rules
    .map((r) => r.trim())
    .filter(Boolean)
    .join('\n');
}
