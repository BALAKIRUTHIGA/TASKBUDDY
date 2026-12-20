// Pure logic (no database) so it can be unit-tested. All dates are 'YYYY-MM-DD' strings.

const MAX_PLAN_TASKS = 5;
const DEFAULT_ESTIMATE = 1; // hours, used only when a task has no estimate

function todayString(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
const toUTC = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const daysBetween = (from, to) => Math.round((toUTC(to) - toUTC(from)) / 86400000);
const hoursOf = (t) => (t.estimate_hours == null ? DEFAULT_ESTIMATE : Number(t.estimate_hours));
const round1 = (n) => Math.round(n * 10) / 10;

function isBlocked(t) {
  return t.status === 'waiting' || Number(t.open_blockers || 0) > 0;
}

function taskHealth(t, today) {
  if (t.status === 'done') return 'done';
  if (isBlocked(t)) return 'blocked';
  if (t.due_date) {
    const d = daysBetween(today, t.due_date);
    if (d < 0) return 'overdue';
    if (d <= 2) return 'due_soon';
  }
  return 'on_track';
}

function scoreTask(t, today) {
  let score = 0;
  const reasons = [];
  if (t.due_date) {
    const d = daysBetween(today, t.due_date);
    if (d < 0) { score += 100 + Math.min(-d, 10); reasons.push(`Overdue by ${-d} day${-d === 1 ? '' : 's'}`); }
    else if (d === 0) { score += 80; reasons.push('Due today'); }
    else if (d === 1) { score += 65; reasons.push('Due tomorrow'); }
    else if (d <= 7) { score += 50 - d * 4; reasons.push(`Due in ${d} days`); }
  }
  if (t.priority === 'high') { score += 30; reasons.push('High priority'); }
  else if (t.priority === 'medium') score += 15;
  const unblocks = Number(t.dependents_open || 0);
  if (unblocks > 0) { score += 10 * Math.min(unblocks, 3); reasons.push(`Unblocks ${unblocks} task${unblocks === 1 ? '' : 's'}`); }
  if (t.status === 'in_progress') { score += 12; reasons.push('Already in progress'); }
  if (!reasons.length) reasons.push('Next up by priority');
  return { score, reasons };
}

/**
 * Build today's plan from the user's open tasks.
 * Blocked tasks are never planned. Anything that does not fit is returned in `deferred`
 * with a reason, so nothing is silently dropped.
 */
function buildPlan(tasks, capacityHours, today) {
  const open = tasks.filter((t) => t.status !== 'done');
  const blocked = open.filter(isBlocked);
  const ranked = open
    .filter((t) => !isBlocked(t))
    .map((t) => ({ task: t, hours: hoursOf(t), ...scoreTask(t, today) }))
    .sort((a, b) => b.score - a.score || a.task.id - b.task.id);

  const items = [];
  const deferred = [];
  let used = 0;
  for (const r of ranked) {
    if (items.length >= MAX_PLAN_TASKS) deferred.push({ ...r, why: `Plan is limited to ${MAX_PLAN_TASKS} tasks a day` });
    else if (used + r.hours <= capacityHours) { items.push({ ...r, estimated: r.task.estimate_hours != null }); used += r.hours; }
    else deferred.push({ ...r, why: `Needs ${r.hours}h but only ${round1(Math.max(0, capacityHours - used))}h is left today` });
  }
  // Nothing fits (one big task): still show the top task, flagged, rather than an empty plan.
  if (!items.length && deferred.length) {
    const first = deferred.shift();
    items.push({ ...first, estimated: first.task.estimate_hours != null, oversize: true, reasons: [...first.reasons, 'Bigger than one day. Make a start today'] });
    used = first.hours;
  }
  return {
    capacityHours: Number(capacityHours),
    plannedHours: round1(used),
    remainingHours: round1(Math.max(0, capacityHours - used)),
    items: items.map(({ task, hours, reasons, estimated, oversize }) => ({ task, hours, reasons, estimated, oversize: !!oversize })),
    deferred: deferred.map(({ task, hours, why }) => ({ task, hours, why })),
    blockedCount: blocked.length,
  };
}

function workingDays(from, to) {
  if (daysBetween(from, to) < 0) return 0;
  let count = 0;
  for (let t = toUTC(from); t <= toUTC(to); t += 86400000) {
    const dow = new Date(t).getUTCDay();
    if (dow !== 0 && dow !== 6) count++;
  }
  return count;
}

/** Compare remaining estimated work with the team's available hours before the deadline. */
function assessFeasibility({ deadline, tasks, members }, today) {
  const open = tasks.filter((t) => t.status !== 'done');
  const remaining = round1(open.reduce((s, t) => s + hoursOf(t), 0));
  const unestimated = open.filter((t) => t.estimate_hours == null).length;
  const unassigned = open.filter((t) => !t.assignee_id).length;
  const teamDaily = members.reduce((s, m) => s + Number(m.daily_hours), 0);
  const caveat = 'This is an estimate based on task estimates and each member\'s daily hours. It assumes members give those hours to this project. It is not a guarantee.';
  const base = { remainingHours: remaining, unestimatedTasks: unestimated, unassignedTasks: unassigned, teamDailyHours: round1(teamDaily), caveat };

  if (!deadline) return { ...base, status: 'unknown', availableHours: null, workingDays: null, reasons: ['Set a project deadline to check feasibility.'], suggestions: [] };
  if (!open.length) return { ...base, status: 'feasible', availableHours: null, workingDays: null, reasons: ['All tasks are complete.'], suggestions: [] };

  const days = workingDays(today, deadline);
  const available = round1(days * teamDaily);
  const ratio = available > 0 ? remaining / available : Infinity;
  const status = ratio <= 0.8 ? 'feasible' : ratio <= 1 ? 'at_risk' : 'unlikely';
  const shortfall = round1(Math.max(0, remaining - available));

  const reasons = [
    days === 0 && daysBetween(today, deadline) < 0
      ? `The deadline has passed and ${remaining}h of work is still open.`
      : `${remaining}h of work is left and about ${available}h is available in ${days} working day${days === 1 ? '' : 's'}.`,
  ];
  if (unestimated) reasons.push(`${unestimated} open task${unestimated === 1 ? ' has' : 's have'} no estimate and counted as ${DEFAULT_ESTIMATE}h each.`);
  if (unassigned) reasons.push(`${unassigned} open task${unassigned === 1 ? ' is' : 's are'} not assigned to anyone.`);

  const suggestions = [];
  if (status !== 'feasible') {
    if (shortfall > 0) suggestions.push(`Cut or move about ${Math.ceil(shortfall)}h of work out of this project.`);
    if (shortfall > 0 && teamDaily > 0) suggestions.push(`Or extend the deadline by about ${Math.ceil(shortfall / teamDaily)} working day${Math.ceil(shortfall / teamDaily) === 1 ? '' : 's'}.`);
    if (status === 'at_risk') suggestions.push('There is little buffer left. Finish the riskiest tasks first.');
    if (unassigned) suggestions.push('Assign the open tasks so the work is shared.');
    if (members.length < 2) suggestions.push('Invite a teammate to share the load.');
  }
  return { ...base, status, availableHours: available, workingDays: days, shortfallHours: shortfall, reasons, suggestions };
}

module.exports = { todayString, daysBetween, taskHealth, isBlocked, buildPlan, workingDays, assessFeasibility };
