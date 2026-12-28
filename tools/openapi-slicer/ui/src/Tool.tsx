import i18n from 'i18next';
import '@goblin/ui-kit/styles/common.css';
import en from '#/i18n/en.ts';
import vi from '#/i18n/vi.ts';
import { ToolPage } from '#/pages/ToolPage.tsx';
import '#/styles/layout.css';
import '#/styles/input.css';
import '#/styles/operations.css';
import '#/styles/output.css';

i18n.addResourceBundle('en', 'openapi-slicer', en, true, true);
i18n.addResourceBundle('vi', 'openapi-slicer', vi, true, true);

export default function Tool() {
  return <ToolPage />;
}
