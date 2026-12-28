import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatBytes } from '@goblin/ui-kit/lib/formatBytes';

type ImageFigureProps = {
  blob: Blob;
  title: string;
  alt: string;
  note?: string;
};

export function ImageFigure({ blob, title, alt, note }: ImageFigureProps) {
  const { i18n } = useTranslation('image-shrink');
  const image = useRef<HTMLImageElement>(null);
  const [size, setSize] = useState<{ blob: Blob; pixels: string }>();

  useEffect(() => {
    const url = URL.createObjectURL(blob);
    if (image.current) image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);

  return (
    <figure className="image-shrink-figure">
      <h2 className="image-shrink-figure-title">{title}</h2>
      <img
        alt={alt}
        className="image-shrink-image"
        decoding="async"
        onLoad={({ currentTarget }) =>
          setSize({
            blob,
            pixels: `${currentTarget.naturalWidth} × ${currentTarget.naturalHeight}`,
          })
        }
        ref={image}
      />
      <figcaption className="image-shrink-caption">
        {size?.blob === blob && `${size.pixels} px · `}
        {formatBytes(blob.size, i18n.language)}
        {note && <span className="image-shrink-change">{note}</span>}
      </figcaption>
    </figure>
  );
}
