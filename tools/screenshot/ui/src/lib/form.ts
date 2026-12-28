export type FormValues = {
  url: string;
  device: 'desktop' | 'tablet' | 'mobile' | 'other' | 'custom';
  otherDevice: string;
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
  otherDevice: '',
  width: '1280',
  height: '800',
  scale: '1',
  target: 'screen',
  selector: '',
  x: '0',
  y: '0',
  clipWidth: '600',
  clipHeight: '400',
  format: 'png',
  quality: '80',
  delay: '',
};
