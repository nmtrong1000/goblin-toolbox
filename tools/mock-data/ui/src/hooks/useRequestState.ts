import { useCallback, useEffect, useMemo, useReducer } from 'react';
import { useTranslation } from 'react-i18next';
import { checkSchema } from '@goblin/tool-mock-data-shared/checks';
import { sampleRequest } from '@goblin/tool-mock-data-shared/sample';
import type { MockDataRequest } from '@goblin/tool-mock-data-shared/schema';
import { saveFile } from '@goblin/ui-kit/lib/saveFile';
import { newTable } from '#/lib/defaults.ts';
import { collectIssues } from '#/lib/issues.ts';
import { keyedReducer, keysFor } from '#/lib/keys.ts';
import { loadRequest, parseRequest, saveRequest } from '#/lib/storage.ts';

const saveDelay = 500;

export function useRequestState() {
  const { i18n } = useTranslation();
  const [{ request, keys }, dispatch] = useReducer(keyedReducer, undefined, () => {
    const request = loadRequest() ?? sampleRequest(i18n.language.startsWith('vi') ? 'vi' : 'en');
    return { request, keys: keysFor(request) };
  });
  const issues = useMemo(() => collectIssues(request), [request]);

  useEffect(() => {
    const timer = window.setTimeout(() => saveRequest(request), saveDelay);
    return () => window.clearTimeout(timer);
  }, [request]);

  const importFile = useCallback(async (file: File) => {
    const imported = parseRequest(await file.text());
    if (!imported || checkSchema(imported.schema).length > 0) return false;
    dispatch({ type: 'replace', request: imported });
    return true;
  }, []);

  const exportFile = useCallback(() => {
    const blob = new Blob([`${JSON.stringify(request, null, 2)}\n`], {
      type: 'application/json',
    });
    saveFile(blob, 'mock-data-schema.json');
  }, [request]);

  const clearAll = useCallback(() => {
    const cleared: MockDataRequest = { ...request, schema: { tables: [newTable([])] } };
    dispatch({ type: 'replace', request: cleared });
  }, [request]);

  return { request, keys, dispatch, issues, importFile, exportFile, clearAll };
}
