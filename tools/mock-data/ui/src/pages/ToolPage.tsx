import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Toast } from '@goblin/ui-kit/components/Toast';
import { useCopyToClipboard } from '@goblin/ui-kit/hooks/useCopyToClipboard';
import { useToast } from '@goblin/ui-kit/hooks/useToast';
import { saveFile } from '@goblin/ui-kit/lib/saveFile';
import { ClearConfirm } from '#/components/ClearConfirm.tsx';
import { type MobileView, MobileViewSwitch } from '#/components/MobileViewSwitch.tsx';
import { OutputPanel } from '#/components/OutputPanel.tsx';
import { RunOptions } from '#/components/RunOptions.tsx';
import { SchemaPanel } from '#/components/SchemaPanel.tsx';
import { Toolbar } from '#/components/Toolbar.tsx';
import { generateKey, useGenerate } from '#/hooks/useGenerate.ts';
import { useOutput } from '#/hooks/useOutput.ts';
import { useRequestState } from '#/hooks/useRequestState.ts';
import { useSampleDataset } from '#/hooks/useSampleDataset.ts';
import { SchemaContext } from '#/hooks/useSchemaContext.ts';

export function ToolPage() {
  const { t } = useTranslation('mock-data');
  const { request, keys, dispatch, issues, importFile, exportFile, clearAll } = useRequestState();
  const { status, dataset, key, run, preset } = useGenerate();
  useSampleDataset(request, preset);
  const { toast, show, dismiss } = useToast();
  const { copied, copy } = useCopyToClipboard();
  const [csvTable, setCsvTable] = useState(0);
  const [mobileView, setMobileView] = useState<MobileView>('schema');
  const [confirmClear, setConfirmClear] = useState(false);
  const toolbar = useRef<HTMLDivElement>(null);
  const tableIndex = dataset && csvTable < dataset.tables.length ? csvTable : 0;
  const view = useOutput(dataset, request.output, tableIndex);
  const context = useMemo(
    () => ({ dispatch, issues, tables: request.schema.tables }),
    [dispatch, issues, request.schema.tables],
  );

  async function handleImport(file: File) {
    if (!(await importFile(file))) show(t('importFailedTitle'), t('invalidImport'));
  }

  async function handleGenerate() {
    dismiss();
    const code = await run(request);
    if (code) show(t('generateFailedTitle'), t(`errors.${code}`));
    else setMobileView('output');
  }

  async function handleCopy(text: string) {
    if (!(await copy(text))) show(t('copyFailedTitle'), t('copyFailed'));
  }

  function handleDownload() {
    if (view.state !== 'ready') return;
    const file = view.file();
    const body = typeof file.body === 'string' ? file.body : file.body.slice();
    saveFile(new Blob([body], { type: file.contentType }), file.fileName);
  }

  function closeConfirm() {
    setConfirmClear(false);
    toolbar.current?.querySelector<HTMLButtonElement>('.mock-data-clear')?.focus();
  }

  return (
    <SchemaContext.Provider value={context}>
      <section className="mock-data-tool" aria-label={t('title')}>
        <div ref={toolbar}>
          <Toolbar
            canGenerate={issues.length === 0}
            onClear={() => setConfirmClear(true)}
            onExport={exportFile}
            onGenerate={() => void handleGenerate()}
            onImport={(file) => void handleImport(file)}
            runOptions={
              <RunOptions
                onOptions={(patch) => dispatch({ type: 'setOptions', patch })}
                options={request.options}
                seedInvalid={issues.some((issue) => issue.field === 'seed')}
              />
            }
            status={status}
          />
        </div>
        {confirmClear && (
          <ClearConfirm
            onCancel={closeConfirm}
            onConfirm={() => {
              clearAll();
              closeConfirm();
            }}
          />
        )}
        <p aria-live="polite" className="mock-data-issue-count">
          {issues.length > 0 ? t('issueCount', { count: issues.length }) : ''}
        </p>
        <MobileViewSwitch onChange={setMobileView} view={mobileView} />
        <div className="mock-data-workspace">
          <SchemaPanel
            keys={keys}
            hidden={mobileView === 'output'}
            onImport={(file) => void handleImport(file)}
            tables={request.schema.tables}
          />
          <OutputPanel
            copied={copied}
            csvTable={tableIndex}
            dataset={dataset}
            hidden={mobileView === 'schema'}
            onCopy={(text) => void handleCopy(text)}
            onCsvTable={setCsvTable}
            onDownload={handleDownload}
            onOutput={(output) => dispatch({ type: 'setOutput', output })}
            onReuseSeed={(seed) => dispatch({ type: 'setOptions', patch: { seed } })}
            output={request.output}
            stale={key !== undefined && key !== generateKey(request)}
            view={view}
          />
        </div>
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
    </SchemaContext.Provider>
  );
}
