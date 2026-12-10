import { CircleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { UiIssue } from '#/lib/issues.ts';

type IssueTextProps = { id: string; issues: UiIssue[] };

export function IssueText({ id, issues }: IssueTextProps) {
  const { t } = useTranslation('mock-data');
  if (issues.length === 0) return null;

  return (
    <ul className="mock-data-issues" id={id}>
      {issues.map((issue) => (
        <li key={`${issue.code}-${issue.field}`}>
          <CircleAlert aria-hidden="true" size={14} />
          {t(`issue.${issue.code}`)}
        </li>
      ))}
    </ul>
  );
}
