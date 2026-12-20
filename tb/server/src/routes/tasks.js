const router = require('express').Router();
const { z } = require('zod');
const pool = require('../config/db');
const validate = require('../middleware/validate');
const { AppError, asyncHandler, idParam, ok } = require('../utils/errors');
const svc = require('../services/projectService');

const { TASK_SELECT, shapeTask } = svc;
const STATUSES = ['todo', 'in_progress', 'waiting', 'review', 'done'];
const STATUS_LABEL = { todo: 'To Do', in_progress: 'In Progress', waiting: 'Waiting On', review: 'In Review', done: 'Done' };
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date');

const createSchema = z.object({
  title: z.string().trim().min(1, 'Enter a task title').max(200),
  description: z.string().trim().max(5000).nullable().optional(),
  status: z.enum(STATUSES).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  dueDate: date.nullable().optional(),
  estimateHours: z.number().positive('Must be more than 0').max(999).nullable().optional(),
  nextAction: z.string().trim().max(255).nullable().optional(),
  assigneeId: z.number().int().positive().nullable().optional(),
});
const patchSchema = createSchema.partial().extend({ updatedAt: z.string().optional() });

async function assertAssignee(projectId, assigneeId) {
  if (assigneeId == null) return;
  const [r] = await pool.query('SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ?', [projectId, assigneeId]);
  if (!r.length) throw new AppError(400, 'You can only assign tasks to project members', { assigneeId: 'Not a project member' });
}

// ---- list tasks in a project (board/list). Supports q, status, assignee, sort, page, limit
router.get('/projects/:pid/tasks', asyncHandler(async (req, res) => {
  const pid = idParam(req.params.pid);
  await svc.requireMember(pid, req.user.id);
  const where = ['t.project_id = ?']; const vals = [pid];
  if (req.query.q) { where.push('t.title LIKE ?'); vals.push(`%${String(req.query.q).slice(0, 100)}%`); }
  if (STATUSES.includes(req.query.status)) { where.push('t.status = ?'); vals.push(req.query.status); }
  if (req.query.assignee === 'me') { where.push('t.assignee_id = ?'); vals.push(req.user.id); }
  else if (Number.isInteger(Number(req.query.assignee)) && Number(req.query.assignee) > 0) { where.push('t.assignee_id = ?'); vals.push(Number(req.query.assignee)); }
  const orders = {
    due: 't.due_date IS NULL, t.due_date ASC, t.id ASC',
    priority: "FIELD(t.priority, 'high','medium','low'), t.due_date IS NULL, t.due_date ASC",
    created: 't.created_at DESC, t.id DESC',
    estimate: 't.estimate_hours DESC',
  };
  const order = orders[req.query.sort] || orders.created;
  const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 200);
  const page = Math.max(Number(req.query.page) || 1, 1);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM tasks t WHERE ${where.join(' AND ')}`, vals);
  const [rows] = await pool.query(`${TASK_SELECT} WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ? OFFSET ?`, [...vals, limit, (page - 1) * limit]);
  ok(res, { tasks: rows.map((r) => shapeTask(r)), meta: { page, limit, total: Number(total) } });
}));

router.post('/projects/:pid/tasks', validate(createSchema), asyncHandler(async (req, res) => {
  const pid = idParam(req.params.pid);
  await svc.requireMember(pid, req.user.id);
  const b = req.body;
  await assertAssignee(pid, b.assigneeId);
  const [r] = await pool.query(
    `INSERT INTO tasks (project_id, title, description, status, priority, due_date, estimate_hours, next_action, assignee_id, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [pid, b.title, b.description ?? null, b.status || 'todo', b.priority || 'medium', b.dueDate ?? null, b.estimateHours ?? null, b.nextAction ?? null, b.assigneeId ?? null, req.user.id]);
  await svc.logActivity(pid, req.user.id, r.insertId, 'task_created', `Created task "${b.title}"`);
  ok(res, { id: r.insertId }, 201);
}));

// ---- tasks assigned to me (must be declared before /tasks/:id)
router.get('/tasks/mine', asyncHandler(async (req, res) => {
  const show = ['open', 'done', 'all'].includes(req.query.show) ? req.query.show : 'open';
  const cond = show === 'open' ? "AND t.status <> 'done'" : show === 'done' ? "AND t.status = 'done'" : '';
  const [rows] = await pool.query(
    `${TASK_SELECT} JOIN project_members pm ON pm.project_id = t.project_id AND pm.user_id = ?
     WHERE t.assignee_id = ? AND p.status = 'active' ${cond}
     ORDER BY t.due_date IS NULL, t.due_date ASC, t.id ASC LIMIT 300`, [req.user.id, req.user.id]);
  ok(res, rows.map((r) => shapeTask(r)));
}));

router.get('/tasks/:id', asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const row = await svc.getTaskForUser(id, req.user.id);
  const [deps] = await pool.query(
    `SELECT t.id, t.title, t.status FROM task_dependencies d JOIN tasks t ON t.id = d.depends_on_id WHERE d.task_id = ?`, [id]);
  const [dependents] = await pool.query(
    `SELECT t.id, t.title, t.status FROM task_dependencies d JOIN tasks t ON t.id = d.task_id WHERE d.depends_on_id = ?`, [id]);
  const [comments] = await pool.query(
    `SELECT c.id, c.body, c.created_at, u.name AS user_name FROM comments c JOIN users u ON u.id = c.user_id
     WHERE c.task_id = ? ORDER BY c.id ASC`, [id]);
  ok(res, { ...shapeTask(row), dependsOn: deps, blocks: dependents,
    comments: comments.map((c) => ({ id: c.id, body: c.body, createdAt: c.created_at, userName: c.user_name })) });
}));

router.patch('/tasks/:id', validate(patchSchema), asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const task = await svc.getTaskForUser(id, req.user.id);
  const b = req.body;
  if (b.updatedAt && b.updatedAt !== task.updated_at) {
    throw new AppError(409, 'Someone changed this task while you were editing. Refresh and try again');
  }
  if ('assigneeId' in b) await assertAssignee(task.project_id, b.assigneeId);

  const statusChanged = b.status && b.status !== task.status;
  if (statusChanged && ['in_progress', 'review', 'done'].includes(b.status) && Number(task.open_blockers) > 0) {
    const [blockers] = await pool.query(
      `SELECT b.title FROM task_dependencies d JOIN tasks b ON b.id = d.depends_on_id WHERE d.task_id = ? AND b.status <> 'done'`, [id]);
    throw new AppError(409, `Blocked by: ${blockers.map((x) => x.title).join(', ')}. Finish those first`);
  }

  const map = { title: 'title', description: 'description', priority: 'priority', dueDate: 'due_date',
    estimateHours: 'estimate_hours', nextAction: 'next_action', assigneeId: 'assignee_id', status: 'status' };
  const sets = []; const vals = [];
  for (const [key, col] of Object.entries(map)) if (key in b) { sets.push(`${col} = ?`); vals.push(b[key]); }
  if (statusChanged) sets.push(b.status === 'done' ? 'completed_at = NOW()' : 'completed_at = NULL');
  if (!sets.length) throw new AppError(400, 'Nothing to update');

  await pool.query(`UPDATE tasks SET ${sets.join(', ')} WHERE id = ?`, [...vals, id]);
  if (statusChanged) {
    await svc.logActivity(task.project_id, req.user.id, id, 'task_status', `Moved "${task.title}" from ${STATUS_LABEL[task.status]} to ${STATUS_LABEL[b.status]}`);
  } else {
    await svc.logActivity(task.project_id, req.user.id, id, 'task_updated', `Updated task "${task.title}"`);
  }
  ok(res, shapeTask(await svc.getTaskForUser(id, req.user.id)));
}));

router.delete('/tasks/:id', asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const task = await svc.getTaskForUser(id, req.user.id);
  const role = await svc.requireMember(task.project_id, req.user.id);
  if (role !== 'owner' && task.created_by !== req.user.id) throw new AppError(403, 'Only the task creator or project owner can delete this task');
  await pool.query('DELETE FROM tasks WHERE id = ?', [id]);
  await svc.logActivity(task.project_id, req.user.id, null, 'task_deleted', `Deleted task "${task.title}"`);
  ok(res, { deleted: true });
}));

// ---- dependencies
const depSchema = z.object({ dependsOnId: z.number().int().positive() });

router.post('/tasks/:id/dependencies', validate(depSchema), asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const task = await svc.getTaskForUser(id, req.user.id);
  const depId = req.body.dependsOnId;
  if (depId === id) throw new AppError(400, 'A task cannot depend on itself');
  const [[dep]] = await pool.query('SELECT id, title, project_id FROM tasks WHERE id = ?', [depId]);
  if (!dep || dep.project_id !== task.project_id) throw new AppError(400, 'Choose a task from the same project');

  // Circular check: walk the chain of tasks that `dep` depends on. If we reach `id`, adding this edge makes a loop.
  const seen = new Set([depId]); let frontier = [depId];
  while (frontier.length) {
    const [rows] = await pool.query('SELECT depends_on_id FROM task_dependencies WHERE task_id IN (?)', [frontier]);
    frontier = [];
    for (const r of rows) {
      if (r.depends_on_id === id) throw new AppError(400, 'That would create a circular dependency');
      if (!seen.has(r.depends_on_id)) { seen.add(r.depends_on_id); frontier.push(r.depends_on_id); }
    }
  }
  const [dup] = await pool.query('SELECT 1 FROM task_dependencies WHERE task_id = ? AND depends_on_id = ?', [id, depId]);
  if (dup.length) throw new AppError(409, 'That dependency already exists');
  await pool.query('INSERT INTO task_dependencies (task_id, depends_on_id) VALUES (?,?)', [id, depId]);
  await svc.logActivity(task.project_id, req.user.id, id, 'dependency_added', `"${task.title}" now waits on "${dep.title}"`);
  ok(res, { added: true }, 201);
}));

router.delete('/tasks/:id/dependencies/:depId', asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const depId = idParam(req.params.depId);
  const task = await svc.getTaskForUser(id, req.user.id);
  const [r] = await pool.query('DELETE FROM task_dependencies WHERE task_id = ? AND depends_on_id = ?', [id, depId]);
  if (!r.affectedRows) throw new AppError(404, 'Dependency not found');
  await svc.logActivity(task.project_id, req.user.id, id, 'dependency_removed', `Removed a dependency from "${task.title}"`);
  ok(res, { removed: true });
}));

// ---- comments
router.post('/tasks/:id/comments', validate(z.object({ body: z.string().trim().min(1, 'Write a comment').max(2000) })), asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const task = await svc.getTaskForUser(id, req.user.id);
  const [r] = await pool.query('INSERT INTO comments (task_id, user_id, body) VALUES (?,?,?)', [id, req.user.id, req.body.body]);
  await svc.logActivity(task.project_id, req.user.id, id, 'comment', `Commented on "${task.title}"`);
  ok(res, { id: r.insertId }, 201);
}));

module.exports = router;
