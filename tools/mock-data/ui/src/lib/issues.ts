/*
 * The editor can hold values the API would reject (an empty name, a blank number), so Zod issues are
 * shown next to the field as well as the engine's checkSchema() issues. Paths follow the request
 * shape: schema.tables[i].columns[j].<field>. A bad seed is an issue with table -1 and field seed.
 */
import { checkSchema, type IssueCode } from '@goblin/tool-mock-data-shared/checks';
import { mockDataRequestSchema, type MockDataRequest } from '@goblin/tool-mock-data-shared/schema';

export type UiIssueCode = IssueCode | 'INVALID_NAME' | 'INVALID_VALUE';

export type UiIssue = {
  code: UiIssueCode;
  table: number;
  column?: number;
  field?: 'name' | 'rows' | 'type' | 'unique' | 'nullable' | 'seed';
};

const fieldOf: Record<string, UiIssue['field']> = {
  name: 'name',
  rows: 'rows',
  type: 'type',
  unique: 'unique',
  nullable: 'nullable',
  nullPercent: 'nullable',
};

export function collectIssues(request: MockDataRequest): UiIssue[] {
  const parsed = mockDataRequestSchema.safeParse(request);
  const structural: UiIssue[] = [];
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const [root, list, table, part, column, field] = issue.path;
      if (root === 'options' && list === 'seed') {
        structural.push({ code: 'INVALID_VALUE', table: -1, field: 'seed' });
        continue;
      }
      if (root !== 'schema' || list !== 'tables' || typeof table !== 'number') continue;
      const issueField = part === 'columns' ? fieldOf[String(field)] : fieldOf[String(part)];
      structural.push({
        code: issueField === 'name' ? 'INVALID_NAME' : 'INVALID_VALUE',
        table,
        column: part === 'columns' && typeof column === 'number' ? column : undefined,
        field: issueField,
      });
    }
  }
  return dedupe([...structural, ...checkSchema(request.schema)]);
}

export function issuesAt(
  issues: UiIssue[],
  table: number,
  column?: number,
  field?: UiIssue['field'],
): UiIssue[] {
  return issues.filter(
    (issue) =>
      issue.table === table &&
      issue.column === column &&
      (field === undefined || issue.field === field),
  );
}

function dedupe(issues: UiIssue[]): UiIssue[] {
  const seen = new Set<string>();
  return issues.filter((issue) => {
    const key = `${issue.code}|${issue.table}|${issue.column}|${issue.field}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
