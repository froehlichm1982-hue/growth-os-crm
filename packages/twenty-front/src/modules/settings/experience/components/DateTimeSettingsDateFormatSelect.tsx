import { DateFormat } from '@/localization/constants/DateFormat';
import { detectDateFormat } from '@/localization/utils/detection/detectDateFormat';
import { detectTimeZone } from '@/localization/utils/detection/detectTimeZone';
import { Select } from '@/ui/input/components/Select';
import { formatDateTimeSettingsPreview } from '@/localization/utils/formatDateTimeSettingsPreview';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { useLingui } from '@lingui/react/macro';
import { dateLocaleState } from '~/localization/states/dateLocaleState';

type DateTimeSettingsDateFormatSelectProps = {
  value: DateFormat;
  onChange: (nextValue: DateFormat) => void;
  timeZone: string;
};

export const DateTimeSettingsDateFormatSelect = ({
  onChange,
  timeZone,
  value,
}: DateTimeSettingsDateFormatSelectProps) => {
  const { t } = useLingui();
  const { localeCatalog } = useAtomStateValue(dateLocaleState);

  const systemTimeZone = detectTimeZone();

  const usedTimeZone = timeZone === 'system' ? systemTimeZone : timeZone;

  const systemDateFormat = DateFormat[detectDateFormat()];

  const systemDateFormatLabel = formatDateTimeSettingsPreview({
    format: systemDateFormat,
    timeZone: usedTimeZone,
    localeCatalog,
  });

  return (
    <Select
      dropdownId="datetime-settings-date-format"
      dropdownWidth={320}
      label={t`Date format`}
      fullWidth
      value={value}
      pinnedOption={{
        label: t`System settings`,
        value: DateFormat.SYSTEM,
        contextualText: systemDateFormatLabel,
      }}
      options={[
        {
          label: formatDateTimeSettingsPreview({
            format: DateFormat.MONTH_FIRST,
            timeZone: usedTimeZone,
            localeCatalog,
          }),
          value: DateFormat.MONTH_FIRST,
        },
        {
          label: formatDateTimeSettingsPreview({
            format: DateFormat.DAY_FIRST,
            timeZone: usedTimeZone,
            localeCatalog,
          }),
          value: DateFormat.DAY_FIRST,
        },
        {
          label: formatDateTimeSettingsPreview({
            format: DateFormat.YEAR_FIRST,
            timeZone: usedTimeZone,
            localeCatalog,
          }),
          value: DateFormat.YEAR_FIRST,
        },
      ]}
      onChange={onChange}
    />
  );
};
