import { Capacitor, registerPlugin } from '@capacitor/core';
import { buildRows, loadSession, syncConfig } from './sync';
import type { AppState } from './store';

// مزامنة في الخلفية على أندرويد: الويب بيسيب نسخة كاملة من البيانات في التطبيق،
// وWorkManager بيرفعها لما يكون فيه نت، حتى لو التطبيق مقفول.
interface MudawamaSyncPlugin {
  configure(options: {
    url: string;
    anonKey: string;
    accessToken: string;
    refreshToken: string;
    userId: string;
  }): Promise<void>;
  push(options: { json: string }): Promise<void>;
  stop(): Promise<void>;
}

const plugin = registerPlugin<MudawamaSyncPlugin>('MudawamaSync');

export const hasBackgroundSync = () => Capacitor.isNativePlatform();

export async function configureBackgroundSync(): Promise<void> {
  if (!hasBackgroundSync()) return;
  const session = loadSession();
  const cfg = syncConfig();
  if (!session || !cfg.url || !cfg.anonKey) return;
  try {
    await plugin.configure({
      url: cfg.url,
      anonKey: cfg.anonKey,
      accessToken: session.access_token,
      refreshToken: session.refresh_token ?? '',
      userId: session.user_id
    });
  } catch {
    /* مش متاح في النسخة دي */
  }
}

export async function pushBackgroundSnapshot(state: AppState): Promise<void> {
  if (!hasBackgroundSync()) return;
  const session = loadSession();
  if (!session) return;
  const rows = buildRows(state.habits, state.entries, session);
  try {
    await plugin.push({
      json: JSON.stringify({
        habits: rows.habitRows,
        entries: rows.entryRows,
        quran: rows.quranRow ? [rows.quranRow] : []
      })
    });
  } catch {
    /* مش متاح في النسخة دي */
  }
}

export async function stopBackgroundSync(): Promise<void> {
  if (!hasBackgroundSync()) return;
  try {
    await plugin.stop();
  } catch {
    /* ignore */
  }
}
