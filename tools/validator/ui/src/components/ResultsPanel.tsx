import { CircleCheck, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { CheckError } from '@goblin/tool-validator-shared/check';
import { limits } from '@goblin/tool-validator-shared/schema';
import { ErrorList } from '#/components/ErrorList.tsx';
import type { Outcome } from '#/hooks/useCheck.ts';

type ResultsPanelProps = {
  outcome?: Outcome;
  busy: boolean;
  onSelect: (error: CheckError) => void;
};

export function ResultsPanel({ outcome, busy, onSelect }: ResultsPanelProps) {
  const { t, i18n } = useTranslation('validator');
  const format = new Intl.NumberFormat(i18n.resolvedLanguage);
  const result = outcome?.status === 'done' ? outcome.result : undefined;
  const failed = outcome !== undefined && !result?.valid;
  let summary = t(busy ? 'checking' : 'hint');
  if (result) {
    summary = result.valid ? t('valid') : t('errorCount', { count: result.errorCount });
  } else if (outcome?.status === 'invalidSchema') {
    summary = t('invalidSchemaTitle');
  } else if (outcome?.status === 'tooLong') {
    summary = t('tooLong', {
      document: format.format(limits.document),
      schema: format.format(limits.schema),
    });
  } else if (outcome) {
    summary = t('checkFailed');
  }

  return (
    <section aria-labelledby="validator-results-title" className="validator-results">
      <h2 className="validator-pane-title" id="validator-results-title">
        {t('resultsTitle')}
      </h2>
      <div
        aria-live="polite"
        className="validator-summary"
        data-state={failed ? 'error' : result && 'valid'}
      >
        {failed && <TriangleAlert aria-hidden="true" size={18} />}
        {result?.valid && <CircleCheck aria-hidden="true" size={18} />}
        <p>{summary}</p>
      </div>
      {outcome?.status === 'invalidSchema' && (
        <p className="validator-schema-message" lang="en">
          {outcome.message}
        </p>
      )}
      {result && result.errorCount > result.errors.length && (
        <p className="validator-note">
          {t('showingFirst', {
            shown: format.format(result.errors.length),
            count: format.format(result.errorCount),
          })}
        </p>
      )}
      {result && !result.valid && <ErrorList errors={result.errors} onSelect={onSelect} />}
    </section>
  );
}
