/*
 * The engine loads on the first Check (dynamic import), so the YAML parser and the official
 * schemas are not part of the tool's first download. An edit drops the result and also a check
 * that is still running, because both belong to the old text. A result is also hidden after a
 * language switch, because its messages are in the old language. Both kinds share the document, so
 * a switch of the kind changes it only while it is still the untouched sample.
 */
import { useCallback, useRef, useState } from 'react';
import type { CheckResult } from '@goblin/tool-validator-shared/check';
import { ValidatorError } from '@goblin/tool-validator-shared/errors';
import { checkRequestSchema, type CheckRequest } from '@goblin/tool-validator-shared/schema';
import { rulesVi } from '#/i18n/rulesVi.ts';
import { sampleDocuments, sampleSchema } from '#/sampleData/samples.ts';

export type CheckKind = CheckRequest['kind'];

export type Outcome =
  | { status: 'done'; result: CheckResult }
  | { status: 'invalidSchema'; message: string }
  | { status: 'checkFailed' | 'tooLong' };

export function useCheck(language: string | undefined) {
  const [kind, setKind] = useState<CheckKind>('json-schema');
  const [documentText, setDocumentText] = useState(sampleDocuments['json-schema']);
  const [schemaText, setSchemaText] = useState(sampleSchema);
  const [made, setMade] = useState<{ outcome: Outcome; language: string | undefined }>();
  const [busy, setBusy] = useState(false);
  const version = useRef(0);

  const edit = useCallback((apply: () => void) => {
    version.current += 1;
    apply();
    setMade(undefined);
    setBusy(false);
  }, []);

  async function run() {
    const started = ++version.current;
    const request = checkRequestSchema.safeParse(
      kind === 'openapi'
        ? { kind, document: documentText }
        : { kind, document: documentText, schema: schemaText },
    );
    if (!request.success) return setMade({ outcome: { status: 'tooLong' }, language });
    setBusy(true);
    let next: Outcome;
    try {
      const { check } = await import('@goblin/tool-validator-shared/check');
      await new Promise((resolve) => window.setTimeout(resolve, 0));
      const templates = language === 'vi' ? rulesVi : undefined;
      next = { status: 'done', result: check(request.data, templates) };
    } catch (error) {
      next =
        error instanceof ValidatorError && error.code === 'INVALID_SCHEMA'
          ? { status: 'invalidSchema', message: error.message }
          : { status: 'checkFailed' };
    }
    if (started !== version.current) return;
    setMade({ outcome: next, language });
    setBusy(false);
  }

  return {
    kind,
    documentText,
    schemaText,
    outcome: made?.language === language ? made?.outcome : undefined,
    busy,
    run,
    setKind: (value: CheckKind) =>
      edit(() => {
        setKind(value);
        if (documentText === sampleDocuments[kind]) setDocumentText(sampleDocuments[value]);
      }),
    setDocumentText: useCallback((v: string) => edit(() => setDocumentText(v)), [edit]),
    setSchemaText: useCallback((v: string) => edit(() => setSchemaText(v)), [edit]),
  };
}
