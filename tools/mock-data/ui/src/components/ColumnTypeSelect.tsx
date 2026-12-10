import { useTranslation } from 'react-i18next';
import type { ColumnKind } from '@goblin/tool-mock-data-shared/schema';
import { kindGroups } from '#/lib/defaults.ts';

const allKinds = kindGroups.flatMap(({ kinds }) => kinds);

type ColumnTypeSelectProps = {
  label: string;
  value: ColumnKind;
  onChange: (kind: ColumnKind) => void;
};

export function ColumnTypeSelect({ label, value, onChange }: ColumnTypeSelectProps) {
  const { t } = useTranslation('mock-data');

  return (
    <select
      aria-label={label}
      className="mock-data-input mock-data-type-select"
      onChange={(event) => {
        const kind = allKinds.find((item) => item === event.target.value);
        if (kind) onChange(kind);
      }}
      value={value}
    >
      {kindGroups.map(({ group, kinds }) => (
        <optgroup key={group} label={t(`group.${group}`)}>
          {kinds.map((kind) => (
            <option key={kind} value={kind}>
              {t(`kind.${kind}`)}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
