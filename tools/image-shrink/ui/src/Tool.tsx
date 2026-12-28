import i18n from 'i18next';
import '@goblin/ui-kit/styles/common.css';
import en from '#/i18n/en.ts';
import vi from '#/i18n/vi.ts';
import { ToolPage } from '#/pages/ToolPage.tsx';
import '#/styles/layout.css';

i18n.addResourceBundle('en', 'image-shrink', en, true, true);
i18n.addResourceBundle('vi', 'image-shrink', vi, true, true);

export default function Tool() {
  return <ToolPage />;
}
