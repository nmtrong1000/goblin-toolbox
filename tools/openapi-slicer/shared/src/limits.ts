export const limits = {
  specLength: 4_000_000,
  operations: 50,
  outputBytes: 4_400_000,
} as const;

export function utf8Length(text: string): number {
  return new TextEncoder().encode(text).length;
}
