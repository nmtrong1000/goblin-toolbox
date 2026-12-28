import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { FileDropZone } from '@goblin/ui-kit/components/FileDropZone';
import { Toast } from '@goblin/ui-kit/components/Toast';
import { useCopyToClipboard } from '@goblin/ui-kit/hooks/useCopyToClipboard';
import { useToast } from '@goblin/ui-kit/hooks/useToast';
import { saveFile } from '@goblin/ui-kit/lib/saveFile';
import { ResultPanel } from '#/components/ResultPanel.tsx';
import { useConversion } from '#/hooks/useConversion.ts';
import { acceptedExtensions, markdownName } from '#/lib/documentName.ts';

export function ToolPage() {
  const { t } = useTranslation('document-to-markdown');
  const { conversion, convert, clear } = useConversion();
  const { toast, show, dismiss } = useToast();
  const page = useRef<HTMLElement>(null);
  const { copied, copy } = useCopyToClipboard();

  async function handleFile(file: File) {
    dismiss();
    const code = await convert(file);
    if (code) show(t('failedTitle'), t([`errors.${code}`, 'errors.INTERNAL_ERROR']));
  }

  async function handleCopy(markdown: string) {
    if (!(await copy(markdown))) show(t('copyFailedTitle'), t('copyFailed'));
  }

  function handleClear() {
    dismiss();
    clear();
    page.current?.querySelector('input')?.focus();
  }

  function handleDownload(markdown: string, fileName: string) {
    saveFile(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }), fileName);
  }

  function result() {
    if (conversion.status !== 'ready') return null;
    const fileName = markdownName(conversion.fileName);
    return (
      <ResultPanel
        copied={copied}
        fileName={fileName}
        markdown={conversion.markdown}
        onClear={handleClear}
        onCopy={() => void handleCopy(conversion.markdown)}
        onDownload={() => handleDownload(conversion.markdown, fileName)}
      />
    );
  }

  return (
    <section aria-label={t('title')} className="document-to-markdown-tool" ref={page}>
      <FileDropZone
        accept={acceptedExtensions}
        compact={conversion.status !== 'empty'}
        hint={t('formats')}
        onFile={(file) => void handleFile(file)}
        title={t('dropTitle')}
      />
      <p className="document-to-markdown-privacy">{t('privacy')}</p>
      <p className="document-to-markdown-status" role="status">
        {conversion.status === 'converting' && t('converting', { name: conversion.fileName })}
        {conversion.status === 'ready' && t('ready', { name: conversion.fileName })}
      </p>
      {result()}
      {toast && (
        <Toast
          dismissLabel={t('dismiss')}
          key={toast.id}
          message={toast.message}
          onDismiss={dismiss}
          title={toast.title}
        />
      )}
    </section>
  );
}
