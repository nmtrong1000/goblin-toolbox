import { useTranslation } from 'react-i18next';
import { limits } from '@goblin/tool-validator-shared/schema';
import { Toast } from '@goblin/ui-kit/components/Toast';
import { useToast } from '@goblin/ui-kit/hooks/useToast';
import { CheckToolbar } from '#/components/CheckToolbar.tsx';
import { EditorPane } from '#/components/EditorPane.tsx';
import { ResultsPanel } from '#/components/ResultsPanel.tsx';
import { useCheck } from '#/hooks/useCheck.ts';
import { useErrorTarget } from '#/hooks/useErrorTarget.ts';
import { jsonExtensions, yamlExtensions } from '#/lib/editorExtensions.ts';

export function ToolPage() {
  const { t, i18n } = useTranslation('validator');
  const { kind, documentText, schemaText, outcome, busy, run, ...set } = useCheck(
    i18n.resolvedLanguage,
  );
  const { target, select } = useErrorTarget(documentText, kind, outcome);
  const { toast, show, dismiss } = useToast();

  function openFile(file: File, apply: (text: string) => void) {
    file.text().then(apply, () => show(t('readFailedTitle'), t('readFailed')));
  }

  return (
    <section aria-label={t('title')} className="validator-tool">
      <CheckToolbar busy={busy} kind={kind} onCheck={() => void run()} onKind={set.setKind} />
      <div className="validator-editors">
        <EditorPane
          extensions={kind === 'openapi' ? yamlExtensions : jsonExtensions}
          id="validator-document-title"
          label={t('documentEditor')}
          limit={limits.document}
          onChange={set.setDocumentText}
          onFile={(file) => openFile(file, set.setDocumentText)}
          target={target}
          title={t('documentTitle')}
          value={documentText}
        />
        {kind === 'json-schema' && (
          <EditorPane
            extensions={jsonExtensions}
            id="validator-schema-title"
            label={t('schemaEditor')}
            limit={limits.schema}
            onChange={set.setSchemaText}
            onFile={(file) => openFile(file, set.setSchemaText)}
            title={t('schemaTitle')}
            value={schemaText}
          />
        )}
      </div>
      <ResultsPanel busy={busy} onSelect={(error) => void select(error)} outcome={outcome} />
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
