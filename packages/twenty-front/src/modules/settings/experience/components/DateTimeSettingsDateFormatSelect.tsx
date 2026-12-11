import { DateFormat } from '@/localization/constants/DateFormat';
import { detectTimeZone } from '@/localization/utils/detection/detectTimeZone';
import { formatDateSettingsOptionPreview } from '@/localization/utils/formatDateTimeSettingsOptionPreview';
import { Select } from '@/ui/input/components/Select';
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
  const { t, i18n } = useLingui();
  const { localeCatalog } = useAtomStateValue(dateLocaleState);

  const systemTimeZone = detectTimeZone();

  const usedTimeZone = timeZone === 'system' ? systemTimeZone : timeZone;

  const preview = (dateFormat: DateFormat) =>
    formatDateSettingsOptionPreview({
      dateFormat,
      timeZone: usedTimeZone,
      locale: i18n.locale,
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
        contextualText: preview(DateFormat.SYSTEM),
      }}
      options={[
        {
          label: preview(DateFormat.MONTH_FIRST),
          value: DateFormat.MONTH_FIRST,
        },
        {
          label: preview(DateFormat.DAY_FIRST),
          value: DateFormat.DAY_FIRST,
        },
        {
          label: preview(DateFormat.YEAR_FIRST),
          value: DateFormat.YEAR_FIRST,
        },
      ]}
      onChange={onChange}
    />
  );
};
