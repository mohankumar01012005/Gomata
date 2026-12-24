import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing, touch } from '@/theme';
import { pressKey, showTyped, type PadKey } from '@/utils/numberInput';
import { AppButton } from './AppButton';
import { AppText } from './AppText';
import { BottomSheet } from './BottomSheet';
import { Icon } from './Icon';
import { Row, Stack } from './layout';

const KEYS: PadKey[][] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['.', '0', 'del'],
];

/** Big on-screen number keys, used for every number in the app. */
export function BigNumberPad({
  value,
  onChange,
  decimal,
  maxLength = 7,
  keepZeros,
  replace,
}: {
  value: string;
  onChange: (value: string) => void;
  decimal?: boolean;
  maxLength?: number;
  /** For phone numbers and OTP, where a leading 0 counts. */
  keepZeros?: boolean;
  /** The next digit starts a new number. */
  replace?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Stack>
      {KEYS.map(row => (
        <Row key={row.join('')}>
          {row.map(key =>
            key === '.' && !decimal ? (
              <View key={key} style={styles.blankKey} />
            ) : (
              <Pressable
                key={key}
                testID={`key-${key}`}
                accessibilityRole="button"
                accessibilityLabel={
                  key === 'del' ? t('common.deleteDigit') : key === '.' ? t('common.point') : key
                }
                onPress={() => {
                  const before = replace && key !== 'del' ? '' : value;
                  onChange(pressKey(before, key, { decimal, maxLength, keepZeros }));
                }}
                style={({ pressed }) => [styles.key, pressed && styles.keyPressed]}
              >
                {key === 'del' ? (
                  <Icon name="backspace-outline" size={30} color={colors.textPrimary} />
                ) : (
                  <AppText variant="title">{key}</AppText>
                )}
              </Pressable>
            ),
          )}
        </Row>
      ))}
    </Stack>
  );
}

export interface NumberFormat {
  /** Shown before the number, e.g. ₹ */
  prefix?: string;
  /** Shown after the number, e.g. L or kg */
  unit?: string;
  decimal?: boolean;
  maxLength?: number;
}

/**
 * Number pad in a bottom sheet. A number that is already there is marked, and the first digit
 * replaces it: 2 typed over a 1 is 2, not 12.
 */
export function NumberSheet({
  visible,
  onClose,
  title,
  subtitle,
  value,
  onChange,
  onDone,
  doneLabel,
  prefix,
  unit,
  decimal,
  maxLength,
}: NumberFormat & {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  value: string;
  onChange: (value: string) => void;
  onDone?: () => void;
  doneLabel?: string;
}) {
  const { t } = useTranslation();
  // The title tells which number this is: the sheet stays open from one animal to the next.
  const [touched, setTouched] = useState<string | null>(null);
  if (!visible && touched !== null) setTouched(null);
  // A full number, such as a phone number, is not wiped by one tap.
  const marked = touched !== title && !!value && value.length < (maxLength ?? 7);
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      footer={
        <AppButton
          testID="number-done"
          label={doneLabel ?? t('common.done')}
          onPress={onDone ?? onClose}
        />
      }
    >
      <NumberDisplay value={value} prefix={prefix} unit={unit} marked={marked} />
      <BigNumberPad
        value={value}
        replace={marked}
        onChange={v => {
          setTouched(title);
          onChange(v);
        }}
        decimal={decimal}
        maxLength={maxLength}
      />
    </BottomSheet>
  );
}

export function NumberDisplay({
  value,
  prefix,
  unit,
  marked,
}: { value: string; marked?: boolean } & NumberFormat) {
  return (
    <Row style={[styles.display, marked && styles.marked]}>
      <AppText variant="numberLg" color={value ? 'textPrimary' : 'textSecondary'}>
        {prefix ?? ''}
        {showTyped(value, prefix) || '0'}
        {unit ? ` ${unit}` : ''}
      </AppText>
    </Row>
  );
}

/** Form field that opens the number pad. */
export function NumberField({
  label,
  hint,
  value,
  onChange,
  placeholder = '0',
  error,
  testID,
  ...format
}: NumberFormat & {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string | null;
  testID?: string;
}) {
  const [open, setOpen] = useState(false);
  const text = `${format.prefix ?? ''}${showTyped(value, format.prefix) || placeholder}${
    format.unit ? ` ${format.unit}` : ''
  }`;
  return (
    <Stack gap="xs">
      <AppText variant="bold">{label}</AppText>
      {hint ? <AppText variant="caption">{hint}</AppText> : null}
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${text}`}
        onPress={() => setOpen(true)}
        style={[styles.field, !!error && styles.fieldError]}
      >
        <AppText
          variant="heading"
          color={value ? 'textPrimary' : 'textSecondary'}
          style={styles.flex}
        >
          {text}
        </AppText>
        <Icon name="dialpad" size={24} color={colors.textSecondary} />
      </Pressable>
      {error ? <FieldError text={error} /> : null}
      <NumberSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={label}
        value={value}
        onChange={onChange}
        {...format}
      />
    </Stack>
  );
}

export function FieldError({ text }: { text: string }) {
  return (
    <Row gap="xs">
      <Icon name="alert-circle" size={20} color={colors.danger} />
      <AppText color="danger" style={styles.flex}>
        {text}
      </AppText>
    </Row>
  );
}

/** Minus / number / plus. */
export function NumberStepper({
  label,
  value,
  onChange,
  step = 1,
  min = 0,
  max = 999,
  unit,
  left,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  max?: number;
  unit?: string;
  left?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const change = (delta: number) =>
    onChange(Math.min(max, Math.max(min, Math.round((value + delta) * 100) / 100)));
  return (
    <Row wrap between>
      <Row flex style={[styles.stepperLabel, !!left && styles.stepperLabelIcon]}>
        {left}
        <AppText variant="subheading" style={styles.shrink}>
          {label}
        </AppText>
      </Row>
      <Row>
        <StepButton
          icon="minus"
          label={t('common.less', { name: label })}
          onPress={() => change(-step)}
          disabled={value <= min}
        />
        <AppText variant="title" center style={styles.stepperValue}>
          {value}
          {unit ? ` ${unit}` : ''}
        </AppText>
        <StepButton
          icon="plus"
          label={t('common.more', { name: label })}
          onPress={() => change(step)}
          disabled={value >= max}
        />
      </Row>
    </Row>
  );
}

function StepButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: 'plus' | 'minus';
  label: string;
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.step,
        pressed && styles.keyPressed,
        disabled && styles.stepDisabled,
      ]}
    >
      <Icon name={icon} size={30} color={disabled ? colors.textSecondary : colors.primaryPressed} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  key: {
    flex: 1,
    minHeight: touch.key,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  blankKey: { flex: 1 },
  keyPressed: { backgroundColor: colors.primaryTint },
  display: {
    justifyContent: 'center',
    minHeight: 68,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  marked: { backgroundColor: colors.primaryTint },
  field: {
    minHeight: touch.button,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  fieldError: { borderColor: colors.danger },
  stepperLabel: { minWidth: 120 },
  stepperLabelIcon: { minWidth: 148 },
  stepperValue: { minWidth: 48 },
  step: {
    width: touch.button,
    height: touch.button,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  stepDisabled: { borderColor: colors.border, backgroundColor: colors.neutralTint },
});
