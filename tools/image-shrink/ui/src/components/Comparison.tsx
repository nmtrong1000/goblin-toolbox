import { useTranslation } from 'react-i18next';
import { ImageFigure } from '#/components/ImageFigure.tsx';
import type { ShrinkResult, Source } from '#/hooks/useShrink.ts';

type ComparisonProps = {
  source: Source;
  result: ShrinkResult | undefined;
  busy: boolean;
};

export function Comparison({ source, result, busy }: ComparisonProps) {
  const { t, i18n } = useTranslation('image-shrink');
  const { file } = source;
  const percent =
    result &&
    new Intl.NumberFormat(i18n.language, { style: 'percent', signDisplay: 'exceptZero' }).format(
      (result.blob.size - file.size) / file.size,
    );

  return (
    <div aria-busy={busy} className="image-shrink-comparison">
      <ImageFigure alt={t('originalAlt', { name: file.name })} blob={file} title={t('original')} />
      {result ? (
        <ImageFigure
          alt={t('resultAlt', { name: file.name })}
          blob={result.blob}
          note={t('change', { percent })}
          title={t('result')}
        />
      ) : (
        <p className="image-shrink-placeholder">{t(busy ? 'shrinking' : 'noResult')}</p>
      )}
    </div>
  );
}
