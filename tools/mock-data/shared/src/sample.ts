import type { Column, ColumnType, MockDataRequest, Options } from '#/schema.ts';

export function newColumn(name: string, type: ColumnType, flags: Partial<Column> = {}): Column {
  return { name, nullable: false, nullPercent: 0, unique: false, ...flags, type };
}

export function sampleRequest(locale: Options['locale']): MockDataRequest {
  const id = () => newColumn('id', { kind: 'primaryKey', strategy: 'increment', start: 1 });
  return {
    schema: {
      tables: [
        {
          name: 'users',
          rows: { mode: 'fixed', count: 50 },
          columns: [
            id(),
            newColumn('full_name', { kind: 'fullName' }),
            newColumn('email', { kind: 'email' }, { unique: true }),
            newColumn('phone', { kind: 'phone' }, { nullable: true, nullPercent: 20 }),
            newColumn('city', { kind: 'city' }),
            newColumn('created_at', { kind: 'datetime', from: '2024-01-01', to: '2025-12-31' }),
            newColumn('is_active', { kind: 'boolean' }),
          ],
        },
        {
          name: 'products',
          rows: { mode: 'fixed', count: 20 },
          columns: [
            id(),
            newColumn('name', { kind: 'productName' }),
            newColumn('price', { kind: 'decimal', min: 1, max: 500, decimals: 2 }),
            newColumn('stock', { kind: 'integer', min: 0, max: 1000 }),
          ],
        },
        {
          name: 'orders',
          rows: { mode: 'perParent', column: 'user_id', min: 0, max: 5 },
          columns: [
            id(),
            newColumn('user_id', { kind: 'foreignKey', table: 'users' }),
            newColumn('product_id', { kind: 'foreignKey', table: 'products' }),
            newColumn('quantity', { kind: 'integer', min: 1, max: 5 }),
            newColumn('status', {
              kind: 'enum',
              values: ['pending', 'paid', 'shipped', 'cancelled'],
            }),
            newColumn('ordered_at', { kind: 'datetime', from: '2025-01-01', to: '2025-12-31' }),
          ],
        },
      ],
    },
    options: { locale },
    output: { format: 'json' },
  };
}
