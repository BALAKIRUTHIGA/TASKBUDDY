const test = require('node:test');
const assert = require('node:assert');
const { buildPlan, assessFeasibility, taskHealth, workingDays } = require('../src/services/planner');

const T = '2026-12-21'; // a Monday
const task = (o) => ({ id: 1, status: 'todo', priority: 'medium', due_date: null, estimate_hours: 1, open_blockers: 0, dependents_open: 0, ...o });

test('health labels', () => {
  assert.equal(taskHealth(task({ due_date: '2026-12-20' }), T), 'overdue');
  assert.equal(taskHealth(task({ due_date: '2026-12-22' }), T), 'due_soon');
  assert.equal(taskHealth(task({ due_date: '2027-01-30' }), T), 'on_track');
  assert.equal(taskHealth(task({ open_blockers: 1 }), T), 'blocked');
  assert.equal(taskHealth(task({ status: 'done' }), T), 'done');
});

test('plan never includes blocked tasks and explains each pick', () => {
  const plan = buildPlan([
    task({ id: 1, due_date: T, estimate_hours: 2, priority: 'high' }),
    task({ id: 2, open_blockers: 1, due_date: T }),
    task({ id: 3, status: 'waiting' }),
  ], 6, T);
  assert.deepEqual(plan.items.map((i) => i.task.id), [1]);
  assert.ok(plan.items[0].reasons.includes('Due today'));
  assert.equal(plan.blockedCount, 2);
});

test('plan respects capacity and keeps overflow in deferred', () => {
  const plan = buildPlan([task({ id: 1, estimate_hours: 3, due_date: T }), task({ id: 2, estimate_hours: 3 }), task({ id: 3, estimate_hours: 3 })], 6, T);
  assert.equal(plan.plannedHours, 6);
  assert.equal(plan.items.length, 2);
  assert.equal(plan.deferred.length, 1);
});

test('one oversized task is still shown, flagged', () => {
  const plan = buildPlan([task({ id: 1, estimate_hours: 10 })], 4, T);
  assert.equal(plan.items.length, 1);
  assert.equal(plan.items[0].oversize, true);
});

test('working days skip weekends', () => {
  assert.equal(workingDays('2026-12-21', '2026-12-27'), 5);
  assert.equal(workingDays('2026-12-22', '2026-12-21'), 0);
});

test('feasibility statuses', () => {
  const members = [{ daily_hours: 4 }];
  const mk = (h) => [task({ id: 1, estimate_hours: h, assignee_id: 1 })];
  // Mon..Fri = 5 days * 4h = 20h available
  assert.equal(assessFeasibility({ deadline: '2026-12-25', tasks: mk(10), members }, T).status, 'feasible');
  assert.equal(assessFeasibility({ deadline: '2026-12-25', tasks: mk(19), members }, T).status, 'at_risk');
  const bad = assessFeasibility({ deadline: '2026-12-25', tasks: mk(30), members }, T);
  assert.equal(bad.status, 'unlikely');
  assert.equal(bad.shortfallHours, 10);
  assert.equal(assessFeasibility({ deadline: null, tasks: mk(5), members }, T).status, 'unknown');
});
