import { memo, useState, type ReactNode, type Ref } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useDictation } from '@/speech/useSpeech';
import { colors, fontSizes, MAX_FONT_SCALE, radius, spacing, touch } from '@/theme';
import {
  addDays,
  addMonths,
  dayNumber,
  daysInMonth,
  formatDate,
  formatDay,
  formatMonth,
  monthOf,
  today,
  weekday,
} from '@/utils/date';
import { AppText, useFontFamily } from './AppText';
import { BottomSheet } from './BottomSheet';
import { ChipGroup } from './chips';
import { Icon, type IconName } from './Icon';
import { Row, Stack } from './layout';
import { FieldError } from './numbers';

export interface FormFieldProps extends TextInputProps {
  ref?: Ref<TextInputInstance>;
  label: string;
  hint?: string;
  error?: string | null;
  /** Show the button that writes what is said. Adds to what is already there. */
  voice?: boolean;
}

/** Text input with its label always visible above it. */
export function FormField({
  label,
  hint,
  error,
  voice,
  style,
  multiline,
  ...rest
}: FormFieldProps) {
  const fontFamily = useFontFamily();
  const { t } = useTranslation();
  const dictate = useDictation();
  const speak = async () => {
    const words = await dictate(label);
    if (words) rest.onChangeText?.([rest.value?.trim(), words].filter(Boolean).join(' '));
  };
  return (
    <Stack gap="xs">
      <AppText variant="bold">{label}</AppText>
      {hint ? <AppText variant="caption">{hint}</AppText> : null}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textSecondary}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        multiline={multiline}
        {...rest}
        style={[
          styles.input,
          { fontFamily },
          multiline && styles.multiline,
          !!error && styles.error,
          style,
        ]}
      />
      {voice ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.speak')}
          testID={rest.testID && `${rest.testID}-speak`}
          onPress={() => speak()}
          style={styles.voice}
        >
          <Icon name="microphone" size={24} color={colors.primaryPressed} />
          <AppText variant="bold" color="primaryPressed">
            {t('common.speak')}
          </AppText>
        </Pressable>
      ) : null}
      {error ? <FieldError text={error} /> : null}
    </Stack>
  );
}

export function SearchBar({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  const fontFamily = useFontFamily();
  const { t } = useTranslation();
  return (
    <View style={styles.search}>
      <Icon name="magnify" size={26} color={colors.textSecondary} />
      <TextInput
        testID="search-input"
        accessibilityLabel={placeholder}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        value={value}
        onChangeText={onChange}
        returnKeyType="search"
        style={[styles.searchInput, { fontFamily }]}
      />
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.clear')}
          onPress={() => onChange('')}
          style={styles.clear}
        >
          <AppText variant="bold" color="primaryPressed">
            {t('common.clear')}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Month calendar. Each day can show extra content (litres, skipped mark). */
export function MonthGrid({
  month,
  onMonth,
  selected,
  onDay,
  renderDay,
  minDate,
  maxDate,
}: {
  month: string;
  onMonth: (month: string) => void;
  selected?: string | null;
  onDay?: (date: string) => void;
  renderDay?: (date: string) => ReactNode;
  minDate?: string;
  maxDate?: string;
}) {
  const { t } = useTranslation();
  const first = `${month}-01`;
  const cells: (string | null)[] = [
    ...Array.from({ length: weekday(first) }, () => null),
    ...Array.from({ length: daysInMonth(month) }, (_, i) => addDays(first, i)),
  ];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  return (
    <Stack>
      <MonthSelector month={month} onChange={onMonth} />
      <Row gap="xs">
        {(['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6'] as const).map(d => (
          <AppText key={d} variant="tiny" color="textSecondary" center style={styles.flex}>
            {t(`weekdays.${d}`)}
          </AppText>
        ))}
      </Row>
      {weeks.map((week, i) => (
        <Row key={i} gap="xs">
          {week.map((date, j) => {
            if (!date) return <View key={j} style={styles.flex} />;
            const off = !!((minDate && date < minDate) || (maxDate && date > maxDate));
            const active = date === selected;
            return (
              <Pressable
                key={j}
                accessibilityRole="button"
                accessibilityLabel={formatDate(date)}
                accessibilityState={{ selected: active, disabled: off || !onDay }}
                disabled={off || !onDay}
                onPress={() => onDay?.(date)}
                style={[
                  styles.day,
                  date === today() && styles.dayToday,
                  active && styles.dayActive,
                ]}
              >
                <AppText
                  variant={active ? 'bold' : 'body'}
                  color={off ? 'borderStrong' : 'textPrimary'}
                >
                  {dayNumber(date)}
                </AppText>
                {renderDay?.(date)}
              </Pressable>
            );
          })}
        </Row>
      ))}
    </Stack>
  );
}

export function MonthSelector({
  month,
  onChange,
  maxMonth,
}: {
  month: string;
  onChange: (month: string) => void;
  maxMonth?: string;
}) {
  const { t } = useTranslation();
  const atEnd = !!maxMonth && month >= maxMonth;
  const arrow = (icon: IconName, label: string, delta: number, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => onChange(addMonths(month, delta))}
      style={styles.arrow}
    >
      <Icon name={icon} size={32} color={disabled ? colors.border : colors.primaryPressed} />
    </Pressable>
  );
  return (
    <Row between>
      {arrow('chevron-left', t('common.previousMonth'), -1)}
      <AppText variant="subheading">{formatMonth(month)}</AppText>
      {arrow('chevron-right', t('common.nextMonth'), 1, atEnd)}
    </Row>
  );
}

/** Today / Yesterday chips, plus a calendar for any other day. */
export const DatePickerField = memo(function DatePickerFieldView({
  label,
  value,
  onChange,
  optional,
  future,
  noQuick,
}: {
  label?: string;
  value: string | null;
  onChange: (date: string) => void;
  optional?: boolean;
  /** Allow dates after today (due dates). */
  future?: boolean;
  /** Hide Today / Yesterday, for birth dates and due dates. */
  noQuick?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const now = today();
  const yesterday = addDays(now, -1);
  const [month, setMonth] = useState(monthOf(value ?? now));
  const isQuick = !noQuick && (value === now || value === yesterday);
  const other = value && !isQuick ? formatDate(value) : t('common.pickDate');
  const options = [
    ...(noQuick
      ? []
      : [
          { value: 'today', label: t('common.today') },
          { value: 'yesterday', label: t('common.yesterday') },
        ]),
    { value: 'pick', label: other, icon: 'calendar' as const },
  ];
  const selected =
    value === now && !noQuick ? 'today' : isQuick ? 'yesterday' : value ? 'pick' : null;
  return (
    <>
      <ChipGroup
        label={label && optional ? `${label} (${t('common.optional')})` : label}
        options={options}
        selected={[selected]}
        onPress={v => {
          if (v === 'today') onChange(now);
          else if (v === 'yesterday') onChange(yesterday);
          else {
            setMonth(monthOf(value ?? now));
            setOpen(true);
          }
        }}
      />
      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={label ?? t('common.pickDate')}
        subtitle={value ? formatDay(value) : undefined}
      >
        {noQuick && !future ? (
          <Row wrap>
            {[-1, 1].map(d => (
              <Pressable
                key={d}
                accessibilityRole="button"
                onPress={() => setMonth(addMonths(month, d * 12))}
                style={styles.yearButton}
              >
                <AppText variant="bold" color="primaryPressed">
                  {d < 0 ? t('common.yearBack') : t('common.yearForward')}
                </AppText>
              </Pressable>
            ))}
          </Row>
        ) : null}
        <MonthGrid
          month={month}
          onMonth={setMonth}
          selected={value}
          minDate={future ? now : undefined}
          maxDate={future ? undefined : now}
          onDay={d => {
            onChange(d);
            setOpen(false);
          }}
        />
      </BottomSheet>
    </>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  input: {
    minHeight: touch.button,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: fontSizes.lg,
    color: colors.textPrimary,
  },
  multiline: { minHeight: 112, textAlignVertical: 'top' },
  error: { borderColor: colors.danger },
  voice: { minHeight: touch.min, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  search: {
    minHeight: touch.button,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  searchInput: { flex: 1, minWidth: 0, fontSize: fontSizes.md, color: colors.textPrimary },
  clear: { minHeight: touch.min, justifyContent: 'center', paddingHorizontal: spacing.md },
  arrow: { width: touch.button, height: touch.min, alignItems: 'center', justifyContent: 'center' },
  day: {
    flex: 1,
    minHeight: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  dayToday: { borderColor: colors.border },
  dayActive: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
  yearButton: { minHeight: touch.min, justifyContent: 'center', paddingHorizontal: spacing.md },
});
