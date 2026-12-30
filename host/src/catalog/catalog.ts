import type { Catalog } from '#/catalog/types.ts';
import generated from '#/catalog/catalog.json';

export const { tools, vaults }: Catalog = generated;
