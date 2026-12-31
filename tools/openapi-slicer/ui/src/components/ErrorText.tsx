import { CircleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { errorValues, type ErrorDetail } from '@goblin/tool-openapi-slicer-shared/errorMessages';

type ErrorTextProps = {
  detail: ErrorDetail;
  onGoToLine?: (line: number) => void;
};

export function ErrorText({ detail, onGoToLine }: ErrorTextProps) {
  const { t, i18n } = useTranslation('openapi-slicer');
  const values = errorValues(detail, i18n.language);
  const title = t(`errorTitle.${detail.kind}`, values);

  return (
    <>
      <CircleAlert aria-hidden="true" size={18} />
      <span>
        {detail.kind === 'SYNTAX_LINE' && onGoToLine ? (
          <button
            className="openapi-slicer-link-button"
            onClick={() => onGoToLine(detail.line)}
            type="button"
          >
            {title}
          </button>
        ) : (
          <strong>{title}</strong>
        )}{' '}
        {t(`errorHint.${detail.kind}`, values)}
      </span>
    </>
  );
}
