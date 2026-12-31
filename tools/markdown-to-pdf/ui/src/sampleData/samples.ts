import sampleEn from '#/sampleData/SAMPLE_EN.md?raw';
import sampleVi from '#/sampleData/SAMPLE_VI.md?raw';

export function sampleDocument(language: string | undefined) {
  return language?.startsWith('vi') ? sampleVi : sampleEn;
}
