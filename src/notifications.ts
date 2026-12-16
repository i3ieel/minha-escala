import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { UserData, addDays, dayKind, fmtDateLong, scaleById, toMin } from './lib';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/** Agenda lembretes locais na véspera (próximos 30 dias) dizendo se amanhã é trabalho ou folga. */
export async function syncReminders(data: UserData): Promise<boolean> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!data.notif.enabled) return true;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('lembretes', {
        name: 'Lembretes da escala',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    const perm = await Notifications.getPermissionsAsync();
    let status = perm.status;
    if (status !== 'granted') {
      status = (await Notifications.requestPermissionsAsync()).status;
    }
    if (status !== 'granted') return false;
    const mins = toMin(data.notif.time || '20:00');
    const now = new Date();
    for (let i = 0; i < 30; i++) {
      const eve = addDays(now, i);
      eve.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
      if (eve <= now) continue;
      const tomorrow = addDays(eve, 1);
      const kind = dayKind(tomorrow, data);
      if (kind === 'before') continue;
      const sc = scaleById(data.scaleId);
      await Notifications.scheduleNotificationAsync({
        content: {
          title: kind === 'work' ? 'Amanhã é dia de trabalho' : 'Amanhã é folga 🎉',
          body: `${fmtDateLong(tomorrow)} · escala ${sc.label}` +
            (kind === 'work' ? ` · entrada às ${data.hours.start}` : ''),
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: eve,
          channelId: 'lembretes',
        },
      });
    }
    return true;
  } catch {
    return false;
  }
}
