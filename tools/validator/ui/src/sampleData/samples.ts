/*
 * The starting texts. Each document has mistakes on purpose, so the first Check shows what the tool
 * does. The number of mistakes is checked in tests/samples.test.ts.
 */
import usersApi from '#/sampleData/usersApi.yaml?raw';
import user from '#/sampleData/user.json?raw';
import userSchema from '#/sampleData/userSchema.json?raw';

export const sampleDocuments = { 'json-schema': user, openapi: usersApi };
export const sampleSchema = userSchema;
