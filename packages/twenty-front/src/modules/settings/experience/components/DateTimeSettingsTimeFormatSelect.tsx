import { TimeFormat } from '@/localization/constants/TimeFormat';
import { detectTimeZone } from '@/localization/utils/detection/detectTimeZone';
import { Select } from '@/ui/input/components/Select';
import { formatTimeSettingsOptionPreview } from '@/localization/utils/formatDateTimeSettingsOptionPreview';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { useLingui } from '@lingui/react/macro';
import { dateLocaleState } from '~/localization/states/dateLocaleState';

type DateTimeSettingsTimeFormatSelectProps = {
  value: TimeFormat;
  onChange: (nextValue: TimeFormat) => void;
  timeZone: string;
};

export const DateTimeSettingsTimeFormatSelect = ({
  onChange,
  timeZone,
  value,
}: DateTimeSettingsTimeFormatSelectProps) => {
  const { t, i18n } = useLingui();
  const { localeCatalog } = useAtomStateValue(dateLocaleState);
  const systemTimeZone = detectTimeZone();

  const usedTimeZone = timeZone === 'system' ? systemTimeZone : timeZone;

  const preview = (timeFormat: TimeFormat) =>
    formatTimeSettingsOptionPreview({
      timeFormat,
      timeZone: usedTimeZone,
      locale: i18n.locale,
      localeCatalog,
    });

  const systemTimeFormatLabel = preview(TimeFormat.SYSTEM);
  const hour24Label = preview(TimeFormat.HOUR_24);
  const hour12Label = preview(TimeFormat.HOUR_12);

  return (
    <Select
      dropdownId="datetime-settings-time-format"
      dropdownWidth={218}
      label={t`Time format`}
      dropdownWidthAuto
      fullWidth
      value={value}
      pinnedOption={{
        label: t`System settings`,
        value: TimeFormat.SYSTEM,
        contextualText: systemTimeFormatLabel,
      }}
      options={[
        {
          label: t`24h`,
          value: TimeFormat.HOUR_24,
          contextualText: hour24Label,
        },
        {
          label: t`12h`,
          value: TimeFormat.HOUR_12,
          contextualText: hour12Label,
        },
      ]}
      onChange={onChange}
    />
  );
};
