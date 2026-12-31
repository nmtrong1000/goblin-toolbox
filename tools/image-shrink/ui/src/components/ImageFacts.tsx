import { useTranslation } from 'react-i18next';
import { formatBytes } from '@goblin/ui-kit/lib/formatBytes';
import type { MeasuredImage } from '#/hooks/useImageSize.ts';

export function ImageFacts({ image: { blob, size } }: { image: MeasuredImage }) {
  const { i18n } = useTranslation('image-shrink');

  return (
    <p className="image-shrink-facts">
      {size && `${size.width} × ${size.height} px · `}
      {formatBytes(blob.size, i18n.language)}
    </p>
  );
}
