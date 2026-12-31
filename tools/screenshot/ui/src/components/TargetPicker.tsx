import { useTranslation } from 'react-i18next';
import { TargetFields } from '#/components/TargetFields.tsx';
import { TargetPicture } from '#/components/TargetPicture.tsx';
import { useFormContext } from '#/hooks/useFormContext.ts';

const targets = ['screen', 'fullPage', 'section', 'area'] as const;

export function TargetPicker() {
  const { t } = useTranslation('screenshot');
  const { form } = useFormContext();

  return (
    <div className="screenshot-targets">
      <fieldset className="common-field">
        <legend className="common-field-label">{t('target')}</legend>
        <div className="screenshot-target-list">
          {targets.map((value) => (
            <label className="screenshot-target" key={value}>
              <input
                checked={form.values.target === value}
                className="common-choice-input"
                name="screenshot-target"
                onChange={() => form.set('target', value)}
                type="radio"
                value={value}
              />
              <span className="screenshot-target-face">
                <TargetPicture target={value} />
                <span>{t(`target.${value}`)}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <TargetFields />
    </div>
  );
}
