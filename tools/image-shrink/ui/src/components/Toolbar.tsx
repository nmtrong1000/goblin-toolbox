/* `summary` is the options in short, on the Settings button. */
import type { Ref } from 'react';
import { Eraser, SlidersHorizontal, Upload } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { settingsId } from '#/components/SettingsDrawer.tsx';
import { acceptedTypes } from '#/lib/fileCheck.ts';

type ToolbarProps = {
  canClear: boolean;
  summary: string;
  invalid: boolean;
  settingsOpen: boolean;
  settingsButton: Ref<HTMLButtonElement>;
  onToggleSettings: () => void;
  onFile: (file: File) => void;
  onClear: () => void;
};

export function Toolbar(props: ToolbarProps) {
  const { canClear, summary, invalid, settingsOpen, settingsButton } = props;
  const { onToggleSettings, onFile, onClear } = props;
  const { t } = useTranslation('image-shrink');

  return (
    <div className="image-shrink-toolbar">
      <label className="image-shrink-button image-shrink-upload">
        <Upload aria-hidden="true" size={18} />
        {t('openImage')}
        <input
          accept={acceptedTypes}
          className="common-sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) onFile(file);
          }}
          type="file"
        />
      </label>
      <button className="image-shrink-button" disabled={!canClear} onClick={onClear} type="button">
        <Eraser aria-hidden="true" size={18} />
        {t('clear')}
      </button>
      <button
        aria-controls={settingsOpen ? settingsId : undefined}
        aria-expanded={settingsOpen}
        className="image-shrink-button"
        onClick={onToggleSettings}
        ref={settingsButton}
        type="button"
      >
        <SlidersHorizontal aria-hidden="true" size={18} />
        {t('settings')}
        <span className="image-shrink-summary" data-invalid={invalid}>
          {summary}
        </span>
      </button>
    </div>
  );
}
