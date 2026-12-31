/* `device` is a preset, `custom` or a name from the device list. */
export type FormValues = {
  url: string;
  device: string;
  width: string;
  height: string;
  scale: string;
  target: 'screen' | 'fullPage' | 'section' | 'area';
  selector: string;
  x: string;
  y: string;
  clipWidth: string;
  clipHeight: string;
  format: 'png' | 'jpeg' | 'webp';
  quality: string;
  delay: string;
};

export type FieldName = keyof FormValues;

export const initialValues: FormValues = {
  url: '',
  device: 'desktop',
  width: '1280',
  height: '800',
  scale: '1',
  target: 'screen',
  selector: '',
  x: '0',
  y: '0',
  clipWidth: '390',
  clipHeight: '400',
  format: 'webp',
  quality: '80',
  delay: '',
};
