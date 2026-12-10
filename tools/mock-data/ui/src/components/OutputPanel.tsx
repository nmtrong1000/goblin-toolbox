import { useMemo, useState } from 'react';
import { CircleAlert, Database } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Dataset } from '@goblin/tool-mock-data-shared/dataset';
import {
  limits,
  type Output,
  type OutputFormat,
  type SqlDialect,
  type XmlColumns,
} from '@goblin/tool-mock-data-shared/schema';
import { CodeViewer } from '@goblin/ui-kit/components/CodeViewer';
import { OutputControls } from '#/components/OutputControls.tsx';
import { OutputFooter } from '#/components/OutputFooter.tsx';
import { OutputTabs } from '#/components/OutputTabs.tsx';
import { SeedNote } from '#/components/SeedNote.tsx';
import type { OutputView } from '#/hooks/useOutput.ts';
import { languageFor } from '#/lib/languages.ts';

type OutputPanelProps = {
  output: Output;
  view: OutputView;
  dataset: Dataset | undefined;
  stale: boolean;
  hidden: boolean;
  csvTable: number;
  copied: boolean;
  onOutput: (output: Output) => void;
  onCsvTable: (table: number) => void;
  onReuseSeed: (seed: number) => void;
  onCopy: (text: string) => void;
  onDownload: () => void;
};

type Remembered = { xml: XmlColumns; sql: SqlDialect };

const panelId = 'mock-data-output-panel';

export function OutputPanel(props: OutputPanelProps) {
  const { output, view, dataset, stale, hidden, csvTable, copied } = props;
  const { t } = useTranslation('mock-data');
  const [remembered, setRemembered] = useState<Remembered>(() => ({
    xml: output.format === 'xml' ? output.columns : 'elements',
    sql: output.format === 'sql' ? output.dialect : 'mysql',
  }));
  const extensions = useMemo(() => languageFor(output), [output]);

  function choose(next: Output) {
    if (next.format === 'xml') setRemembered((current) => ({ ...current, xml: next.columns }));
    if (next.format === 'sql') setRemembered((current) => ({ ...current, sql: next.dialect }));
    props.onOutput(next);
  }

  function chooseFormat(format: OutputFormat) {
    if (format === 'xml') choose({ format, columns: remembered.xml });
    else if (format === 'sql') choose({ format, dialect: remembered.sql });
    else choose({ format });
  }

  return (
    <section
      aria-label={t('outputTitle')}
      className={`mock-data-pane mock-data-output${hidden ? ' mock-data-mobile-hidden' : ''}`}
    >
      <header className="mock-data-pane-header">
        <h2 className="mock-data-pane-title">{t('outputTitle')}</h2>
        <OutputTabs onChange={chooseFormat} panelId={panelId} value={output.format} />
      </header>
      <div
        aria-labelledby={`mock-data-tab-${output.format}`}
        className="mock-data-output-body"
        id={panelId}
        role="tabpanel"
      >
        {dataset && (
          <OutputControls
            csvTable={csvTable}
            onCsvTable={props.onCsvTable}
            onOutput={choose}
            output={output}
            tableNames={dataset.tables.map((table) => table.name)}
          />
        )}
        {dataset && (
          <SeedNote onReuse={() => props.onReuseSeed(dataset.seed)} seed={dataset.seed} />
        )}
        {stale && view.state !== 'empty' && <p className="mock-data-note">{t('staleNote')}</p>}
        {view.state === 'ready' && view.cut && (
          <p className="mock-data-note">{t('cutNote', { count: limits.previewRows })}</p>
        )}
        {view.state === 'empty' && (
          <div className="mock-data-empty">
            <Database aria-hidden="true" size={32} />
            <p className="mock-data-empty-title">{t('emptyTitle')}</p>
            <p>{t('emptyHint')}</p>
          </div>
        )}
        {view.state === 'tooLarge' && (
          <p className="mock-data-empty mock-data-too-large" role="status">
            <CircleAlert aria-hidden="true" size={24} />
            {t('tooLarge')}
          </p>
        )}
        {view.state === 'ready' && (
          <CodeViewer
            className="mock-data-viewer"
            extensions={extensions}
            label={t('previewLabel', { format: output.format.toUpperCase() })}
            value={view.preview}
          />
        )}
      </div>
      {view.state === 'ready' && (
        <OutputFooter
          bytes={view.bytes}
          copied={copied}
          onCopy={() => props.onCopy(view.copyText)}
          onDownload={props.onDownload}
          rows={view.rows}
        />
      )}
    </section>
  );
}
