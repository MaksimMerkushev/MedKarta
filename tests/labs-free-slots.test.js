/*
 * © 2026 МедКарта Казань. Все права защищены.
 *
 * Свободные места лабораторий: отбор запросом на филиал (freeSlots, slotSummary)
 * даёт то же, что прямой отбор по расписанию филиала, а окно расписания,
 * которое теперь проверяется раз в сутки, всё равно видит правки филиалов.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { loadSqlite } from '../backend/demo/bookingStore.js';
import { addDays, minutesOf, moscowMoment, weekdayOf } from '../backend/demo/time.js';
import { createLabStore } from '../backend/labs/store.js';

const DatabaseSync = await loadSqlite();
const TODAY = '2026-11-09';
const NOW = moscowMoment(TODAY, '09:00');
const key = (label) => `${label}-${'x'.repeat(20)}`.slice(0, 40);
const makeStore = (now = NOW) => createLabStore({ DatabaseSync, file: ':memory:', now: () => now });
const window30 = Array.from({ length: 30 }, (_, offset) => addDays(TODAY, offset));

/** Эталон — прежнее правило отбора по полному расписанию филиала. */
const expected = (store, branchId, { days, fromTime = null, toTime = null, at }) => {
  const from = fromTime ? minutesOf(fromTime) : 0;
  const to = toTime ? minutesOf(toTime) : 24 * 60;
  return store.branchSchedule({ branchId, fromDay: addDays(TODAY, -1), toDay: addDays(TODAY, 40), at })
    .filter((slot) => slot.bookable && days.includes(slot.day) && minutesOf(slot.start) >= from && minutesOf(slot.start) < to);
};

const CASES = [
  { name: 'все 30 дней', days: window30 },
  { name: 'только сегодня', days: [TODAY] },
  { name: 'завтра утром', days: [addDays(TODAY, 1)], fromTime: '06:00', toTime: '12:00' },
  { name: 'окно 09:30–14:15', days: window30, fromTime: '09:30', toTime: '14:15' },
  { name: 'вечер с 17:00', days: window30, fromTime: '17:00' },
  { name: 'до 23:59', days: window30, toTime: '23:59' },
  { name: 'только субботы', days: window30.filter((day) => weekdayOf(day) === 6) },
  { name: 'сегодня после обеда, время уже позже', days: [TODAY], at: moscowMoment(TODAY, '13:37') },
  { name: 'малый предел на филиал', days: window30, limitPerBranch: 7 },
];

describe('Лаборатории: отбор свободных мест', { skip: !DatabaseSync && 'нужен node:sqlite' }, () => {
  it('freeSlots и slotSummary совпадают с прямым отбором по расписанию', () => {
    const store = makeStore();
    const branches = store.listBranches().map((branch) => branch.id);
    // Записи — чтобы среди слотов были места, занятые нашими пациентами.
    for (const [index, branchId] of branches.slice(0, 6).entries()) {
      const slot = store.freeSlots({ branchIds: [branchId], days: [addDays(TODAY, 1 + index)], at: NOW }).get(branchId)?.[0];
      if (slot) store.book({ branchId, slotId: slot.id, testCodes: ['CBC_DIFF'], idempotencyKey: key(`free-${index}`), at: NOW });
    }
    for (const { name, days, fromTime = null, toTime = null, at = NOW, limitPerBranch = 200 } of CASES) {
      // Повтор и неизвестный филиал во входе не должны ничего менять.
      const branchIds = [...branches, branches[0], 'lab-unknown'];
      const free = store.freeSlots({ branchIds, days, fromTime, toTime, at, limitPerBranch });
      const summary = store.slotSummary({ branchIds, days, fromTime, toTime, at, show: 4, limitPerBranch });
      let nonEmpty = 0;
      for (const branchId of branches) {
        const reference = expected(store, branchId, { days, fromTime, toTime, at });
        if (!reference.length) {
          assert.equal(free.has(branchId), false, `${name}: ${branchId} без мест не попадает в ответ`);
          assert.equal(summary.has(branchId), false, `${name}: ${branchId} без мест не попадает в сводку`);
          continue;
        }
        nonEmpty += 1;
        assert.deepEqual(free.get(branchId), reference.slice(0, limitPerBranch), `${name}: freeSlots ${branchId}`);
        assert.deepEqual(summary.get(branchId), { slots: reference.slice(0, 4), count: Math.min(reference.length, limitPerBranch) }, `${name}: slotSummary ${branchId}`);
      }
      assert.equal(free.has('lab-unknown'), false);
      assert.ok(nonEmpty > 0 || name.includes('сегодня'), `${name}: нашлись места хотя бы у одного филиала`);
      // Порядок филиалов — по первому свободному месту, как раньше.
      const firsts = [...free.values()].map((list) => list[0].startAt);
      assert.deepEqual(firsts, [...firsts].sort(), `${name}: порядок филиалов`);
    }
    store.close();
  });

  it('пустые списки филиалов или дней — пустой ответ', () => {
    const store = makeStore();
    const branchId = store.listBranches()[0].id;
    assert.equal(store.freeSlots({ branchIds: [], days: window30, at: NOW }).size, 0);
    assert.equal(store.slotSummary({ branchIds: [branchId], days: [], at: NOW }).size, 0);
    store.close();
  });
});

describe('Лаборатории: окно расписания раз в сутки', { skip: !DatabaseSync && 'нужен node:sqlite' }, () => {
  it('новый филиал получает расписание в тот же день', () => {
    const store = makeStore();
    store.slotSummary({ branchIds: [store.listBranches()[0].id], days: window30, at: NOW });
    const lab = store.listLabs()[0];
    const tuesday = { 2: [['08:00', '10:00']] };
    const branch = store.createBranch({ labId: lab.id, name: 'Новый филиал', address: 'Казань, условный адрес', lat: 55.79, lng: 49.12, hours: tuesday, collection: tuesday });
    const free = store.freeSlots({ branchIds: [branch.id], days: [addDays(TODAY, 1)], at: NOW }).get(branch.id) || [];
    assert.ok(free.length > 0, 'у нового филиала есть места на завтра (вторник)');
    assert.ok(free.every((slot) => slot.start >= '08:00' && slot.start < '10:00'));
    store.close();
  });

  it('новые часы приёма видны сразу, без явного ensureWindow', () => {
    const store = makeStore();
    const branch = store.listBranches()[0];
    store.slotSummary({ branchIds: [branch.id], days: window30, at: NOW });
    const only = { 1: [['10:00', '11:00']], 2: [['10:00', '11:00']], 3: [['10:00', '11:00']], 4: [['10:00', '11:00']], 5: [['10:00', '11:00']], 6: [], 7: [] };
    store.updateBranch(branch.id, { collection: only });
    const free = store.freeSlots({ branchIds: [branch.id], days: window30.slice(1, 8), at: NOW }).get(branch.id) || [];
    assert.ok(free.length > 0);
    assert.ok(free.every((slot) => slot.start >= '10:00' && slot.start < '11:00'), 'только новые часы');
    store.close();
  });

  it('на следующие сутки окно сдвигается на день вперёд', () => {
    const store = makeStore();
    const branchIds = store.listBranches().map((branch) => branch.id);
    const beyond = addDays(TODAY, 30);
    assert.equal(store.slotSummary({ branchIds, days: [beyond], at: NOW }).size, 0, 'сегодня день +30 ещё вне окна');
    const tomorrow = moscowMoment(addDays(TODAY, 1), '09:00');
    assert.ok(store.slotSummary({ branchIds, days: [beyond], at: tomorrow }).size > 0, 'завтра этот день уже в окне');
    store.close();
  });

  it('после сброса демо расписание снова есть', () => {
    const store = makeStore();
    const branchIds = store.listBranches().map((branch) => branch.id);
    store.slotSummary({ branchIds, days: window30, at: NOW });
    store.reset(NOW);
    const after = store.listBranches().map((branch) => branch.id);
    assert.ok(store.slotSummary({ branchIds: after, days: [addDays(TODAY, 1)], at: NOW }).size > 0);
    store.close();
  });
});
