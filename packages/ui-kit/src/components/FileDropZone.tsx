import { Upload } from 'lucide-react';
import { useFileDrop } from '#/hooks/useFileDrop.ts';

type FileDropZoneProps = {
  accept: string;
  title: string;
  hint: string;
  compact?: boolean;
  onFile: (file: File) => void;
};

export function FileDropZone({ accept, title, hint, compact, onFile }: FileDropZoneProps) {
  const { dragging, dropProps } = useFileDrop(onFile);

  return (
    <label
      {...dropProps}
      className={compact ? 'common-file-drop common-file-drop-compact' : 'common-file-drop'}
      data-dragging={dragging}
    >
      <span aria-hidden="true" className="common-drop-icon">
        <Upload size={compact ? 18 : 26} />
      </span>
      <span className="common-drop-title">{title}</span>
      <span className="common-drop-hint">{hint}</span>
      <input
        accept={accept}
        className="common-sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onFile(file);
        }}
        type="file"
      />
    </label>
  );
}
