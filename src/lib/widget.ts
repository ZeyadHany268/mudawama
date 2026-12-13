import { Capacitor, registerPlugin } from '@capacitor/core';
import { dayStat } from './stats';
import { nextPrayer, timingsFor } from './prayer';
import { todayKey } from './dates';
import type { AppState } from './store';

// ودجت الشاشة الرئيسية على أندرويد. على الويب الدالة بتخرج من غير أي شغل.
interface MudawamaWidgetPlugin {
  setData(options: { json: string }): Promise<void>;
  refresh(): Promise<void>;
}

const plugin = registerPlugin<MudawamaWidgetPlugin>('MudawamaWidget');

export const hasWidget = () => Capacitor.isNativePlatform();

function clock(d: Date): string {
  const h24 = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const suffix = h24 < 12 ? 'ص' : 'م';
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${m} ${suffix}`;
}

export async function pushWidget(state: AppState): Promise<void> {
  if (!hasWidget()) return;
  const today = todayKey();
  const stat = dayStat(state.habits, state.index, today);
  const left = Math.max(0, stat.total - stat.done);
  let nextLabel = '';
  let nextTime = '';
  let nextAt = 0;
  try {
    const { lat, lon, method } = state.settings.prayer;
    const times = await timingsFor(lat, lon, method, today);
    const np = nextPrayer(times.times, new Date());
    if (np) {
      nextLabel = np.isTomorrow ? 'فجر بكرة' : np.label;
      nextTime = clock(np.at);
      nextAt = np.at.getTime();
    }
  } catch {
    /* من غير مواقيت: الودجت بتعرض الحلقة بس */
  }
  try {
    await plugin.setData({
      json: JSON.stringify({
        done: stat.done,
        total: stat.total,
        left,
        nextLabel,
        nextTime,
        nextAt,
        at: new Date().toISOString()
      })
    });
  } catch {
    /* الودجت مش متاحة في النسخة دي */
  }
}
