import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';
import { AppButton, Notice, Row } from '@/components';
import { useAppStore } from '@/store/appStore';
import { askPermission, isAllowed } from './phone';

/** Asks to turn notifications on, in words first, before Android shows its own question. */
export function NotifyNotice({ canHide }: { canHide?: boolean }) {
  const { t } = useTranslation();
  const on = useAppStore(s => s.notify.on);
  const hidden = useAppStore(s => s.notifyNoticeHidden);
  const hide = useAppStore(s => s.hideNotifyNotice);
  const [allowed, setAllowed] = useState(true);
  const check = useCallback(() => {
    isAllowed()
      .then(setAllowed)
      .catch(() => {});
  }, []);
  useEffect(() => {
    check();
    // Back from the phone's settings page.
    const sub = AppState.addEventListener('change', s => s === 'active' && check());
    return () => sub.remove();
  }, [check]);
  if (allowed || !on || (canHide && hidden)) return null;
  return (
    <Notice icon="bell-ring-outline" title={t('notify.askTitle')} text={t('notify.askText')}>
      <Row wrap>
        <AppButton
          compact
          testID="notify-allow"
          label={t('notify.allow')}
          onPress={() =>
            askPermission()
              .then(setAllowed)
              .catch(() => {})
          }
        />
        {canHide ? (
          <AppButton
            compact
            testID="notify-later"
            variant="text"
            label={t('notify.notNow')}
            onPress={hide}
          />
        ) : null}
      </Row>
    </Notice>
  );
}
