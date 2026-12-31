import { Eraser, Upload } from 'lucide-react';
import { useTranslation } from 'react-i18next';

type ToolbarProps = {
  canClear: boolean;
  onFile: (file: File) => void;
  onClear: () => void;
};

export function Toolbar({ canClear, onFile, onClear }: ToolbarProps) {
  const { t } = useTranslation('openapi-slicer');

  return (
    <div className="openapi-slicer-toolbar">
      <label className="openapi-slicer-button openapi-slicer-upload">
        <Upload aria-hidden="true" size={18} />
        {t('openFile')}
        <input
          accept=".json,.yaml,.yml"
          className="common-sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) onFile(file);
          }}
          type="file"
        />
      </label>
      <button
        className="openapi-slicer-button"
        disabled={!canClear}
        onClick={onClear}
        type="button"
      >
        <Eraser aria-hidden="true" size={18} />
        {t('clear')}
      </button>
    </div>
  );
}
