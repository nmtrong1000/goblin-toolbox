import { z } from 'zod';

export const limits = {
  tables: 20,
  columns: 50,
  fixedRows: 100_000,
  perParentRows: 1_000,
  cells: 100_000,
  outputBytes: 4_400_000,
  previewRows: 100,
  enumValues: 100,
  textLength: 255,
  maxSeed: 2_147_483_647,
} as const;

export const namePattern = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;

export const fakerKinds = [
  'fullName',
  'firstName',
  'lastName',
  'email',
  'phone',
  'username',
  'url',
  'address',
  'city',
  'country',
  'company',
  'productName',
  'sentence',
  'paragraph',
] as const;

export const simpleKinds = ['boolean', 'uuid', ...fakerKinds] as const;

const name = z.string().regex(namePattern);
const int32 = z.number().int().min(-2_147_483_648).max(2_147_483_647);
const text = z.string().max(limits.textLength);

export const columnTypeSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('primaryKey'),
    strategy: z.enum(['increment', 'uuid']),
    start: z.number().int().min(0).max(limits.maxSeed).optional(),
  }),
  z.strictObject({ kind: z.literal('foreignKey'), table: name }),
  z.strictObject({ kind: z.literal('integer'), min: int32, max: int32 }),
  z.strictObject({
    kind: z.literal('decimal'),
    min: z.number().min(-1e9).max(1e9),
    max: z.number().min(-1e9).max(1e9),
    decimals: z.number().int().min(0).max(6),
  }),
  z.strictObject({ kind: z.literal('date'), from: z.iso.date(), to: z.iso.date() }),
  z.strictObject({ kind: z.literal('datetime'), from: z.iso.date(), to: z.iso.date() }),
  z.strictObject({
    kind: z.literal('string'),
    minLength: z.number().int().min(1).max(limits.textLength),
    maxLength: z.number().int().min(1).max(limits.textLength),
  }),
  z.strictObject({
    kind: z.literal('enum'),
    values: z.array(text.min(1)).min(1).max(limits.enumValues),
  }),
  z.strictObject({ kind: z.literal('constant'), value: text }),
  ...simpleKinds.map((kind) => z.strictObject({ kind: z.literal(kind) })),
]);

export const columnSchema = z.strictObject({
  name,
  nullable: z.boolean(),
  nullPercent: z.number().int().min(0).max(100),
  unique: z.boolean(),
  type: columnTypeSchema,
});

export const rowsSchema = z.discriminatedUnion('mode', [
  z.strictObject({
    mode: z.literal('fixed'),
    count: z.number().int().min(0).max(limits.fixedRows),
  }),
  z.strictObject({
    mode: z.literal('perParent'),
    column: name,
    min: z.number().int().min(0).max(limits.perParentRows),
    max: z.number().int().min(0).max(limits.perParentRows),
  }),
]);

export const tableSchema = z.strictObject({
  name,
  rows: rowsSchema,
  columns: z.array(columnSchema).min(1).max(limits.columns),
});

export const outputSchema = z.discriminatedUnion('format', [
  z.strictObject({ format: z.literal('json') }),
  z.strictObject({ format: z.literal('xml'), columns: z.enum(['elements', 'attributes']) }),
  z.strictObject({ format: z.literal('csv') }),
  z.strictObject({ format: z.literal('sql'), dialect: z.enum(['mysql', 'postgresql', 'mssql']) }),
]);

export const optionsSchema = z.strictObject({
  seed: z.number().int().min(0).max(limits.maxSeed).optional(),
  locale: z.enum(['en', 'vi']),
});

export const mockDataRequestSchema = z.strictObject({
  schema: z.strictObject({ tables: z.array(tableSchema).min(1).max(limits.tables) }),
  options: optionsSchema,
  output: outputSchema,
});

export type ColumnType = z.infer<typeof columnTypeSchema>;
export type ColumnKind = ColumnType['kind'];
export type Column = z.infer<typeof columnSchema>;
export type Rows = z.infer<typeof rowsSchema>;
export type Table = z.infer<typeof tableSchema>;
export type Output = z.infer<typeof outputSchema>;
export type OutputFormat = Output['format'];
export type SqlDialect = Extract<Output, { format: 'sql' }>['dialect'];
export type XmlColumns = Extract<Output, { format: 'xml' }>['columns'];
export type Options = z.infer<typeof optionsSchema>;
export type MockDataRequest = z.infer<typeof mockDataRequestSchema>;
export type Schema = MockDataRequest['schema'];
