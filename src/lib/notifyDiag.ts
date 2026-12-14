import { Capacitor, registerPlugin } from '@capacitor/core';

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
}

interface NotifyDiagPlugin {
  status(): Promise<NotifyStatus>;
  test(options: { seconds: number }): Promise<NotifyStatus>;
  openSettings(): Promise<void>;
}

const NotifyDiag = registerPlugin<NotifyDiagPlugin>('NotifyDiag');

export const hasNotifyDiag = () => Capacitor.isNativePlatform();
export const notifyStatus = () => NotifyDiag.status();
export const notifyTest = (seconds = 10) => NotifyDiag.test({ seconds });
export const openNotifySettings = () => NotifyDiag.openSettings();
