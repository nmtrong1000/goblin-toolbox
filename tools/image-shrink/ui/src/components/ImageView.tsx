import { useEffect, useRef } from 'react';

type ImageViewProps = {
  blob: Blob;
  alt: string;
  onSize: (size: { width: number; height: number }) => void;
};

export function ImageView({ blob, alt, onSize }: ImageViewProps) {
  const image = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const url = URL.createObjectURL(blob);
    if (image.current) image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);

  return (
    <img
      alt={alt}
      className="image-shrink-image"
      decoding="sync"
      onLoad={({ currentTarget }) =>
        onSize({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })
      }
      ref={image}
    />
  );
}
