import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { CodeEditor } from '@goblin/ui-kit/components/CodeEditor';
import type { ErrorDetail } from '@goblin/tool-openapi-slicer-shared/errorMessages';
import { ErrorText } from '#/components/ErrorText.tsx';
import { editorExtensions } from '#/lib/editorExtensions.ts';

type SpecInputProps = {
  value: string;
  detail: ErrorDetail | undefined;
  target: { offset: number } | undefined;
  onChange: (value: string) => void;
  onGoToLine: (line: number) => void;
};

const errorId = 'openapi-slicer-text-error';

export function SpecInput({ value, detail, target, onChange, onGoToLine }: SpecInputProps) {
  const { t } = useTranslation('openapi-slicer');
  const placeholder = t('textPlaceholder');
  const extensions = useMemo(() => editorExtensions(placeholder, errorId), [placeholder]);

  return (
    <>
      <p className="openapi-slicer-error openapi-slicer-editor-error" id={errorId} role="status">
        {detail && <ErrorText onGoToLine={onGoToLine} detail={detail} />}
      </p>
      <CodeEditor
        className="openapi-slicer-editor"
        extensions={extensions}
        invalid={detail !== undefined}
        label={t('textLabel')}
        onChange={onChange}
        target={target}
        value={value}
      />
    </>
  );
}
