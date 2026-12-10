import { Download, Eraser, LoaderCircle, Play, Upload } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { GenerateStatus } from '#/hooks/useGenerate.ts';

type ToolbarProps = {
  runOptions: ReactNode;
  status: GenerateStatus;
  canGenerate: boolean;
  onImport: (file: File) => void;
  onExport: () => void;
  onClear: () => void;
  onGenerate: () => void;
};

export function Toolbar({
  runOptions,
  status,
  canGenerate,
  onImport,
  onExport,
  onClear,
  onGenerate,
}: ToolbarProps) {
  const { t } = useTranslation('mock-data');
  const busy = status === 'busy';

  return (
    <div className="mock-data-toolbar">
      <div className="mock-data-toolbar-group">
        <label className="mock-data-button mock-data-upload">
          <Upload aria-hidden="true" size={18} />
          {t('importSchema')}
          <input
            accept=".json,application/json"
            className="common-sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) onImport(file);
            }}
            type="file"
          />
        </label>
        <button className="mock-data-button" onClick={onExport} type="button">
          <Download aria-hidden="true" size={18} />
          {t('exportSchema')}
        </button>
        <button className="mock-data-button mock-data-clear" onClick={onClear} type="button">
          <Eraser aria-hidden="true" size={18} />
          {t('clearAll')}
        </button>
      </div>
      <div className="mock-data-toolbar-group mock-data-toolbar-run">
        {runOptions}
        <button
          aria-busy={busy}
          className="button-primary mock-data-generate"
          disabled={busy || !canGenerate}
          onClick={onGenerate}
          type="button"
        >
          {busy ? (
            <LoaderCircle aria-hidden="true" className="mock-data-spin" size={18} />
          ) : (
            <Play aria-hidden="true" size={18} />
          )}
          <span aria-live="polite">{busy ? t('generating') : t('generate')}</span>
        </button>
      </div>
    </div>
  );
}
