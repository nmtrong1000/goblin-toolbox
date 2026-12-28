import { describe, expect, it } from 'vitest';
import { englishRules } from '@goblin/tool-validator-shared/rules';
import en from '#/i18n/en.ts';
import { rulesVi } from '#/i18n/rulesVi.ts';
import vi from '#/i18n/vi.ts';

describe('locale resources', () => {
  it('provides every English key in Vietnamese', () => {
    expect(Object.keys(vi).sort()).toEqual(Object.keys(en).sort());
  });

  it('has no empty strings', () => {
    for (const value of [...Object.values(en), ...Object.values(vi)]) {
      expect(value.trim()).not.toBe('');
    }
  });
});

describe('Vietnamese rule messages', () => {
  it('cover every rule and keep the placeholder', () => {
    expect(Object.keys(rulesVi).sort()).toEqual(Object.keys(englishRules).sort());
    for (const [rule, english] of Object.entries<string>(englishRules)) {
      const vietnamese = Object.entries<string>(rulesVi).find(([key]) => key === rule)?.[1] ?? '';
      expect(vietnamese.trim()).not.toBe('');
      expect(vietnamese.split('{{expected}}')).toHaveLength(english.split('{{expected}}').length);
    }
  });
});
