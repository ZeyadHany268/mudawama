import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import * as store from '../store';
import { activeHabits } from '../stats';

beforeEach(async () => {
  await store.resetEverything();
  await store.initStore();
});

const draft = { name: 'قراءة', kind: 'custom' as const, icon: 'book', color: '#2fbf71', target: 1 };

describe('habit CRUD', () => {
  it('creates a habit at the end of the list', async () => {
    const before = store.getState().habits.length;
    const h = await store.createHabit(draft);
    const state = store.getState();
    expect(state.habits).toHaveLength(before + 1);
    expect(state.habits.find((x) => x.id === h.id)).toMatchObject({ name: 'قراءة', archived: false, deleted: false });
    expect(h.sort).toBe(Math.max(...state.habits.map((x) => x.sort)));
  });

  it('updates a habit in place', async () => {
    const h = await store.createHabit(draft);
    await store.updateHabit(h.id, { name: 'قراءة صفحة', target: 2 });
    const after = store.getState().habits.find((x) => x.id === h.id);
    expect(after).toMatchObject({ id: h.id, name: 'قراءة صفحة', target: 2 });
    expect(after!.updatedAt >= h.updatedAt).toBe(true);
  });

  it('archives without deleting', async () => {
    const h = await store.createHabit(draft);
    await store.archiveHabit(h.id, true);
    const state = store.getState();
    expect(activeHabits(state.habits).some((x) => x.id === h.id)).toBe(false);
    expect(state.habits.some((x) => x.id === h.id)).toBe(true);
    await store.archiveHabit(h.id, false);
    expect(activeHabits(store.getState().habits).some((x) => x.id === h.id)).toBe(true);
  });

  it('deletes a habit and tombstones its entries, keeping other habits', async () => {
    const keep = await store.createHabit({ ...draft, name: 'ذكر' });
    const drop = await store.createHabit(draft);
    await store.setEntryValue(drop.id, '2026-12-15', 1);
    await store.setEntryValue(keep.id, '2026-12-15', 1);
    await store.deleteHabit(drop.id);
    const state = store.getState();
    expect(state.habits.some((x) => x.id === drop.id)).toBe(false);
    expect(state.entries.find((e) => e.habitId === drop.id)?.deleted).toBe(true);
    expect(store.entryValue(keep.id, '2026-12-15')).toBe(1);
  });
});

describe('entries', () => {
  it('toggles a habit to its target and back to zero', async () => {
    const h = await store.createHabit({ ...draft, target: 3 });
    await store.toggleEntry(h, '2026-12-15');
    expect(store.entryValue(h.id, '2026-12-15')).toBe(3);
    await store.toggleEntry(h, '2026-12-15');
    expect(store.entryValue(h.id, '2026-12-15')).toBe(0);
  });

  it('bumps a count without passing the target', async () => {
    const h = await store.createHabit({ ...draft, target: 2 });
    await store.bumpEntry(h, '2026-12-15', 1);
    expect(store.entryValue(h.id, '2026-12-15')).toBe(1);
    await store.bumpEntry(h, '2026-12-15', 1);
    await store.bumpEntry(h, '2026-12-15', 1);
    expect(store.entryValue(h.id, '2026-12-15')).toBe(2);
  });

  it('never stores a negative value', async () => {
    const h = await store.createHabit(draft);
    await store.setEntryValue(h.id, '2026-12-15', -5);
    expect(store.entryValue(h.id, '2026-12-15')).toBe(0);
  });
});

describe('moving habits', () => {
  it('swaps sort order and stops at the edges', async () => {
    const list = activeHabits(store.getState().habits);
    const first = list[0];
    const second = list[1];
    await store.moveHabit(first.id, 1);
    const after = activeHabits(store.getState().habits);
    expect(after[0].id).toBe(second.id);
    expect(after[1].id).toBe(first.id);
    await store.moveHabit(after[0].id, -1);
    expect(activeHabits(store.getState().habits)[0].id).toBe(second.id);
  });
});
