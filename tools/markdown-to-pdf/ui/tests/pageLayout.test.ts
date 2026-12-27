import { describe, expect, it } from 'vitest';
import { defaultOptions } from '@goblin/tool-markdown-to-pdf-shared/options';
import { pageLayout, previewCss } from '#/lib/pageLayout.ts';

describe('previewCss', () => {
  it('turns off the same font feature as the PDF', () => {
    expect(previewCss(defaultOptions, pageLayout(defaultOptions))).toContain(
      'font-feature-settings:"ccmp" 0',
    );
  });
});
