/*
 * Every random number comes from the request's seeded Faker instance, and values are drawn in a
 * fixed order (table, row, column). Drawing anything extra, or in another order, changes the data
 * for an existing seed; the UI and API rely on both producing the same bytes for the same request.
 * Faker's vi locale builds full names in Western order; Vietnamese puts the family name first.
 */
import type { Faker } from '@faker-js/faker';
import { daysBetween, valueRange } from '#/checks.ts';
import type { CellKind, Value } from '#/dataset.ts';
import { MockDataError } from '#/errors.ts';
import type { Column, ColumnType } from '#/schema.ts';

export type ValueSource = () => Value;

const uniqueTries = 50;

export function cellKind(type: ColumnType): CellKind {
  switch (type.kind) {
    case 'primaryKey':
      return type.strategy === 'increment' ? 'number' : 'string';
    case 'integer':
      return 'number';
    case 'decimal':
      return 'decimal';
    case 'boolean':
      return 'boolean';
    case 'date':
      return 'date';
    case 'datetime':
      return 'datetime';
    default:
      return 'string';
  }
}

export function columnSource(
  faker: Faker,
  tableName: string,
  column: Column,
  rows: number,
): ValueSource {
  const base = column.unique
    ? uniqueSource(faker, tableName, column, rows)
    : plainSource(faker, column.type);
  if (!column.nullable || column.nullPercent === 0) return base;
  return () => (faker.number.int({ min: 0, max: 99 }) < column.nullPercent ? null : base());
}

export function plainSource(faker: Faker, type: ColumnType): ValueSource {
  const range = rangeSource(type);
  if (range) return () => range.value(faker.number.int({ min: 0, max: range.size - 1 }));
  return textSource(faker, type);
}

class Sampler {
  private readonly swaps = new Map<number, number>();
  private drawn = 0;

  constructor(
    private readonly faker: Faker,
    private readonly size: number,
  ) {}

  next(): number | undefined {
    if (this.drawn >= this.size) return undefined;
    const pick = this.faker.number.int({ min: this.drawn, max: this.size - 1 });
    const value = this.swaps.get(pick) ?? pick;
    this.swaps.set(pick, this.swaps.get(this.drawn) ?? this.drawn);
    this.drawn += 1;
    return value;
  }
}

export function uniqueIndexSource(
  faker: Faker,
  size: number,
  onExhausted: () => never,
): () => number {
  const sampler = new Sampler(faker, size);
  return () => sampler.next() ?? onExhausted();
}

function uniqueSource(faker: Faker, tableName: string, column: Column, rows: number): ValueSource {
  const exhausted = (): never => {
    throw new MockDataError(
      'UNIQUE_EXHAUSTED',
      `Table "${tableName}", column "${column.name}": ran out of unique values after ${rows} rows.`,
    );
  };
  const range = rangeSource(column.type);
  if (range) {
    const next = uniqueIndexSource(faker, range.size, exhausted);
    return () => range.value(next());
  }
  const draw = textSource(faker, column.type);
  const used = new Set<Value>();
  return () => {
    for (let attempt = 0; attempt < uniqueTries; attempt += 1) {
      const value = draw();
      if (!used.has(value)) {
        used.add(value);
        return value;
      }
    }
    return exhausted();
  };
}

type RangeSource = { size: number; value: (index: number) => Value };

function rangeSource(type: ColumnType): RangeSource | undefined {
  const size = valueRange(type);
  if (size === undefined) return undefined;
  switch (type.kind) {
    case 'integer':
      return { size, value: (index) => type.min + index };
    case 'decimal': {
      const scale = 10 ** type.decimals;
      const low = Math.ceil(type.min * scale);
      return { size, value: (index) => (low + index) / scale };
    }
    case 'date': {
      const start = Date.parse(`${type.from}T00:00:00Z`);
      return {
        size,
        value: (index) => new Date(start + index * 86_400_000).toISOString().slice(0, 10),
      };
    }
    case 'datetime': {
      const start = Date.parse(`${type.from}T00:00:00Z`);
      const days = daysBetween(type.from, type.to) + 1;
      return {
        size: days * 86_400,
        value: (index) => `${new Date(start + index * 1000).toISOString().slice(0, 19)}Z`,
      };
    }
    case 'boolean':
      return { size, value: (index) => index === 1 };
    case 'constant':
      return { size, value: () => type.value };
    case 'enum': {
      const values = [...new Set(type.values)];
      return { size, value: (index) => values[index] };
    }
    default:
      return undefined;
  }
}

function textSource(faker: Faker, type: ColumnType): ValueSource {
  switch (type.kind) {
    case 'uuid':
      return () => faker.string.uuid();
    case 'string':
      return () =>
        faker.string.alphanumeric({ length: { min: type.minLength, max: type.maxLength } });
    case 'fullName':
      return familyNameFirst(faker)
        ? () => `${faker.person.lastName()} ${faker.person.firstName()}`
        : () => faker.person.fullName();
    case 'firstName':
      return () => faker.person.firstName();
    case 'lastName':
      return () => faker.person.lastName();
    case 'email':
      return () => faker.internet.email().toLowerCase();
    case 'phone':
      return () => faker.phone.number();
    case 'username':
      return () => faker.internet.username();
    case 'url':
      return () => faker.internet.url();
    case 'address':
      return () => faker.location.streetAddress();
    case 'city':
      return () => faker.location.city();
    case 'country':
      return () => faker.location.country();
    case 'company':
      return () => faker.company.name();
    case 'productName':
      return () => faker.commerce.productName();
    case 'sentence':
      return () => faker.lorem.sentence();
    case 'paragraph':
      return () => faker.lorem.paragraph();
    default:
      throw new Error(`No text source for column kind ${type.kind}`);
  }
}

function familyNameFirst(faker: Faker): boolean {
  return faker.rawDefinitions.metadata?.code === 'vi';
}
