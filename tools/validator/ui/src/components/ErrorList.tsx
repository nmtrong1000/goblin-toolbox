import { useTranslation } from 'react-i18next';
import type { CheckError } from '@goblin/tool-validator-shared/check';

type ErrorListProps = {
  errors: CheckError[];
  onSelect: (error: CheckError) => void;
};

export function ErrorList({ errors, onSelect }: ErrorListProps) {
  const { t } = useTranslation('validator');

  return (
    <ul className="validator-errors">
      {errors.map((error) => (
        <li key={`${error.path} ${error.rule} ${error.message}`}>
          <button className="validator-error" onClick={() => onSelect(error)} type="button">
            <code className="validator-path">{error.path || t('root')}</code>
            <code className="validator-rule">{error.rule}</code>
            <span className="validator-message">{error.message}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
