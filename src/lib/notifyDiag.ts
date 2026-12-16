import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

/** تشخيص الإشعارات من داخل التطبيق: إيه اللي مقفول بالظبط، وزرار إشعار تجريبي بعد ١٠ ثواني. */
export interface NotifyStatus {
  notifications: boolean;
  exact: boolean;
  channel: boolean;
  sdk?: number;
  scheduled?: boolean;
  exactUsed?: boolean;
  seconds?: number;
  reason?: string;
  /** استثناء من ترشيد البطارية */
  batteryExempt?: boolean;
  manufacturer?: string;
  model?: string;
  /** عدد المنبهات المتظبطة على مستوى النظام */
  armed?: number;
  /** المخزّن في التطبيق */
  stored?: number;
  /** الموجود فعلاً في AlarmManager */
  osArmed?: number;
  /** وقت أقرب منبه (ms) */
  nextAt?: number;
  channelSound?: boolean;
  channelImportance?: number;
  /** آخر محاولة جدولة */
  lastAt?: number;
  lastArmed?: number;
  lastFrom?: string;
  lastNote?: string;
}

interface NotifyDiagPlugin {
  status(): Promise<NotifyStatus>;
  diag(): Promise<NotifyStatus>;
  test(options: { seconds: number }): Promise<NotifyStatus>;
  openSettings(): Promise<void>;
  openBattery(): Promise<void>;
  openAutostart(): Promise<void>;
  cancelAll(): Promise<void>;
}

const NotifyDiag = registerPlugin<NotifyDiagPlugin>('NotifyDiag');

export const hasNotifyDiag = () => Capacitor.isNativePlatform();
export const notifyStatus = () => NotifyDiag.diag();
export const openBatterySettings = () => NotifyDiag.openBattery();
export const openAutostart = () => NotifyDiag.openAutostart();
export const notifyTest = (seconds = 10) => NotifyDiag.test({ seconds });
export const openNotifySettings = () => NotifyDiag.openSettings();

/** بيفتح شاشة إذن «المنبهات والتذكيرات الدقيقة» في أندرويد، وبيرجّع الحالة بعدها. */
export const askExactAlarms = async () => {
  try {
    await LocalNotifications.changeExactNotificationSetting();
    return await LocalNotifications.checkExactNotificationSetting();
  } catch {
    return null;
  }
};
