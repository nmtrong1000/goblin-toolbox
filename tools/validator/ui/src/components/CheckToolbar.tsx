import { ListChecks } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SegmentedControl } from '@goblin/ui-kit/components/SegmentedControl';
import type { CheckKind } from '#/hooks/useCheck.ts';

type CheckToolbarProps = {
  kind: CheckKind;
  busy: boolean;
  onKind: (kind: CheckKind) => void;
  onCheck: () => void;
};

export function CheckToolbar({ kind, busy, onKind, onCheck }: CheckToolbarProps) {
  const { t } = useTranslation('validator');

  return (
    <div className="validator-toolbar">
      <SegmentedControl<CheckKind>
        choices={[
          { value: 'json-schema', label: t('kindJsonSchema') },
          { value: 'openapi', label: t('kindOpenapi') },
        ]}
        legend={t('kindLegend')}
        name="validator-kind"
        onChange={onKind}
        value={kind}
      />
      <button
        aria-busy={busy}
        className="button-primary validator-check"
        onClick={onCheck}
        type="button"
      >
        <ListChecks aria-hidden="true" size={18} />
        {busy ? t('checking') : t('check')}
      </button>
    </div>
  );
}
