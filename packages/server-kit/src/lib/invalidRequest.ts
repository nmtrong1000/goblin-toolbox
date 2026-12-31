/*
 * The rule text comes from Zod. It names expected values and the received type, never the received
 * value. The exception is an unknown key: Zod quotes its name, so that text is replaced. A tool's own
 * rule text may end with a period.
 */
export type RequestIssue = { code: string; path: readonly PropertyKey[]; message: string };

export function invalidRequestMessage([issue]: readonly RequestIssue[], root = 'body'): string {
  const path = issue.path
    .map((key) => (typeof key === 'number' ? `[${key}]` : `.${String(key)}`))
    .join('')
    .replace(/^\./, '');
  const rule = issue.code === 'unrecognized_keys' ? 'Unknown field' : issue.message;
  return `The request is invalid. ${path || root}: ${rule.replace(/\.$/, '')}.`;
}
