/*
 * The starting text. A slice of one order operation keeps Order and Product, which Order refers to,
 * and drops Customer. This is checked in tests/samples.test.ts.
 */
import shopApi from '#/sampleData/shopApi.yaml?raw';

export const sampleSpec = shopApi;
