/*
 * The form fields are three levels below the page, so the form and the device list reach them
 * through this context instead of props.
 */
import { createContext, useContext } from 'react';
import type { DeviceList } from '#/hooks/useDevices.ts';
import type { ScreenshotForm } from '#/hooks/useScreenshotForm.ts';

export type FormContextValue = { form: ScreenshotForm; deviceList: DeviceList };

export const FormContext = createContext<FormContextValue | null>(null);

export function useFormContext(): FormContextValue {
  const value = useContext(FormContext);
  if (!value) throw new Error('useFormContext needs a FormContext provider');
  return value;
}
