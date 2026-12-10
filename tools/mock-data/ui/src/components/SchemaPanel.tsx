import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { limits, type Table } from '@goblin/tool-mock-data-shared/schema';
import { DropOverlay } from '@goblin/ui-kit/components/DropOverlay';
import { useFileDrop } from '@goblin/ui-kit/hooks/useFileDrop';
import { TableCard } from '#/components/TableCard.tsx';
import { useSchemaContext } from '#/hooks/useSchemaContext.ts';
import type { Keys } from '#/lib/keys.ts';

type SchemaPanelProps = {
  tables: Table[];
  keys: Keys;
  hidden: boolean;
  onImport: (file: File) => void;
};

export function SchemaPanel({ tables, keys, hidden, onImport }: SchemaPanelProps) {
  const { t } = useTranslation('mock-data');
  const { dispatch } = useSchemaContext();
  const { dragging, dropProps } = useFileDrop(onImport);
  const full = tables.length >= limits.tables;

  return (
    <section
      aria-label={t('schemaTitle')}
      className={`mock-data-pane mock-data-schema${hidden ? ' mock-data-mobile-hidden' : ''}`}
      {...dropProps}
    >
      <header className="mock-data-pane-header">
        <h2 className="mock-data-pane-title">{t('schemaTitle')}</h2>
      </header>
      <div className="mock-data-pane-body">
        {tables.map((table, index) => (
          <TableCard
            canRemove={tables.length > 1}
            columnKeys={keys.columns[index]}
            index={index}
            key={keys.tables[index]}
            table={table}
          />
        ))}
        <button
          className="mock-data-button mock-data-add-table"
          disabled={full}
          onClick={() => dispatch({ type: 'addTable' })}
          title={full ? t('tableLimit', { count: limits.tables }) : undefined}
          type="button"
        >
          <Plus aria-hidden="true" size={18} />
          {t('addTable')}
        </button>
      </div>
      {dragging && <DropOverlay hint={t('dropHint')} title={t('dropTitle')} />}
    </section>
  );
}
