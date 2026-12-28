import { useTranslation } from 'react-i18next';
import { useFormContext } from '#/hooks/useFormContext.ts';

export function DeviceSelect() {
  const { t } = useTranslation('screenshot');
  const { form, deviceList } = useFormContext();
  const { devices, failed, retry } = deviceList;
  const invalid = form.shows('otherDevice');

  if (failed) {
    return (
      <p className="screenshot-field-error" role="alert">
        {t('devicesFailed')}{' '}
        <button className="screenshot-link" onClick={retry} type="button">
          {t('retry')}
        </button>
      </p>
    );
  }

  return (
    <div className="screenshot-field">
      <label className="common-field-label" htmlFor="screenshot-otherDevice">
        {t('deviceName')}
      </label>
      <select
        aria-busy={!devices}
        aria-describedby={invalid ? 'screenshot-otherDevice-error' : undefined}
        aria-invalid={invalid || undefined}
        className="screenshot-input"
        id="screenshot-otherDevice"
        onBlur={() => form.touch('otherDevice')}
        onChange={(event) => form.set('otherDevice', event.target.value)}
        value={form.values.otherDevice}
      >
        <option value="">{devices ? t('chooseDevice') : t('loadingDevices')}</option>
        {devices?.map(({ name, width, height, scale }) => (
          <option key={name} value={name}>
            {`${name} (${width} × ${height}, ${scale}x)`}
          </option>
        ))}
      </select>
      {invalid && (
        <p className="screenshot-field-error" id="screenshot-otherDevice-error">
          {t('invalid.otherDevice')}
        </p>
      )}
    </div>
  );
}
