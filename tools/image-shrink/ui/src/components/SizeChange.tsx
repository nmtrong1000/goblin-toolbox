import { useTranslation } from 'react-i18next';
import type { SizeComparison } from '#/lib/compareSizes.ts';

export function SizeChange({ change: { kind, percent } }: { change: SizeComparison }) {
  const { t } = useTranslation('image-shrink');

  return (
    <p className="image-shrink-change" data-larger={kind === 'larger'}>
      {t(`change.${kind}`, { percent })}
    </p>
  );
}
