import { useState } from 'react';
import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { saveFile } from '@goblin/ui-kit/lib/saveFile';
import type { Shot } from '#/hooks/useCapture.ts';
import { fileName, formatBytes } from '#/lib/result.ts';

type ShotViewProps = { shot: Shot };

export function ShotView({ shot }: ShotViewProps) {
  const { t, i18n } = useTranslation('screenshot');
  const [size, setSize] = useState('');

  return (
    <>
      <div className="screenshot-toolbar">
        <span className="screenshot-meta">
          {size && `${size} · `}
          {formatBytes(shot.blob.size, i18n.language)}
        </span>
        <button
          className="button-primary screenshot-download"
          onClick={() => saveFile(shot.blob, fileName(shot.format))}
          type="button"
        >
          <Download aria-hidden="true" size={16} />
          {t('download')}
        </button>
      </div>
      <div aria-label={t('imageArea')} className="screenshot-viewport" role="group" tabIndex={0}>
        <img
          alt={t('imageAlt')}
          className="screenshot-image"
          onLoad={({ currentTarget }) =>
            setSize(`${currentTarget.naturalWidth} × ${currentTarget.naturalHeight} px`)
          }
          src={shot.src}
        />
      </div>
    </>
  );
}
