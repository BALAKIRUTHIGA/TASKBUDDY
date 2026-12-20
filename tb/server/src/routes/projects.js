const router = require('express').Router();
const { z } = require('zod');
const pool = require('../config/db');
const validate = require('../middleware/validate');
const { AppError, asyncHandler, idParam, ok } = require('../utils/errors');
const svc = require('../services/projectService');

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date').nullable();
const createSchema = z.object({
  name: z.string().trim().min(1, 'Enter a project name').max(120),
  description: z.string().trim().max(2000).optional().nullable(),
  deadline: date.optional(),
});
const patchSchema = createSchema.partial().extend({ status: z.enum(['active', 'archived']).optional() });
const memberSchema = z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email') });

router.get('/', asyncHandler(async (req, res) => {
  const status = req.query.status === 'archived' ? 'archived' : 'active';
  const [rows] = await pool.query(
    `SELECT p.id, p.name, p.description, p.deadline, p.status, pm.role,
       (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) AS total_tasks,
       (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.status = 'done') AS done_tasks,
       (SELECT COUNT(*) FROM project_members x WHERE x.project_id = p.id) AS member_count
     FROM projects p JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = ?
     WHERE p.status = ? ORDER BY p.created_at DESC`, [req.user.id, status]);
  ok(res, rows.map((r) => ({ id: r.id, name: r.name, description: r.description, deadline: r.deadline, status: r.status,
    role: r.role, totalTasks: Number(r.total_tasks), doneTasks: Number(r.done_tasks), memberCount: Number(r.member_count) })));
}));

router.post('/', validate(createSchema), asyncHandler(async (req, res) => {
  const { name, description = null, deadline = null } = req.body;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [r] = await conn.query('INSERT INTO projects (name, description, owner_id, deadline) VALUES (?,?,?,?)', [name, description, req.user.id, deadline]);
    await conn.query("INSERT INTO project_members (project_id, user_id, role) VALUES (?,?, 'owner')", [r.insertId, req.user.id]);
    await svc.logActivity(r.insertId, req.user.id, null, 'project_created', `Created project "${name}"`, conn);
    await conn.commit();
    ok(res, { id: r.insertId }, 201);
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const role = await svc.requireMember(id, req.user.id);
  const [[p]] = await pool.query('SELECT id, name, description, deadline, status, owner_id FROM projects WHERE id = ?', [id]);
  const [members] = await pool.query(
    `SELECT u.id, u.name, u.email, u.daily_hours, pm.role FROM project_members pm JOIN users u ON u.id = pm.user_id
     WHERE pm.project_id = ? ORDER BY pm.role = 'owner' DESC, u.name`, [id]);
  ok(res, { id: p.id, name: p.name, description: p.description, deadline: p.deadline, status: p.status, myRole: role,
    members: members.map((m) => ({ id: m.id, name: m.name, email: m.email, dailyHours: Number(m.daily_hours), role: m.role })) });
}));

router.patch('/:id', validate(patchSchema), asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  await svc.requireOwner(id, req.user.id);
  const map = { name: 'name', description: 'description', deadline: 'deadline', status: 'status' };
  const sets = []; const vals = [];
  for (const [key, col] of Object.entries(map)) if (key in req.body) { sets.push(`${col} = ?`); vals.push(req.body[key]); }
  if (!sets.length) throw new AppError(400, 'Nothing to update');
  await pool.query(`UPDATE projects SET ${sets.join(', ')} WHERE id = ?`, [...vals, id]);
  await svc.logActivity(id, req.user.id, null, 'project_updated', req.body.status === 'archived' ? 'Archived the project' : 'Updated project details');
  ok(res, { id });
}));

router.post('/:id/members', validate(memberSchema), asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  await svc.requireOwner(id, req.user.id);
  const [[user]] = await pool.query('SELECT id, name FROM users WHERE email = ?', [req.body.email]);
  if (!user) throw new AppError(404, 'No Task Buddy account uses that email. Ask them to sign up first');
  const [exists] = await pool.query('SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ?', [id, user.id]);
  if (exists.length) throw new AppError(409, `${user.name} is already in this project`);
  await pool.query("INSERT INTO project_members (project_id, user_id, role) VALUES (?,?, 'member')", [id, user.id]);
  await svc.logActivity(id, req.user.id, null, 'member_added', `Added ${user.name} to the project`);
  ok(res, { id: user.id }, 201);
}));

router.delete('/:id/members/:userId', asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const userId = idParam(req.params.userId);
  const role = await svc.requireMember(id, req.user.id);
  if (role !== 'owner' && userId !== req.user.id) throw new AppError(403, 'Only the owner can remove other members');
  const [[target]] = await pool.query('SELECT role FROM project_members WHERE project_id = ? AND user_id = ?', [id, userId]);
  if (!target) throw new AppError(404, 'Member not found');
  if (target.role === 'owner') throw new AppError(400, 'The project owner cannot be removed');
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('DELETE FROM project_members WHERE project_id = ? AND user_id = ?', [id, userId]);
    await conn.query('UPDATE tasks SET assignee_id = NULL WHERE project_id = ? AND assignee_id = ?', [id, userId]);
    await svc.logActivity(id, req.user.id, null, 'member_removed', 'Removed a member. Their open tasks are now unassigned', conn);
    await conn.commit();
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
  ok(res, { removed: true });
}));

router.get('/:id/feasibility', asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  await svc.requireMember(id, req.user.id);
  ok(res, await svc.loadFeasibility(id));
}));

router.get('/:id/activity', asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  await svc.requireMember(id, req.user.id);
  const [rows] = await pool.query(
    `SELECT l.id, l.action, l.detail, l.created_at, u.name AS user_name FROM activity_logs l
     LEFT JOIN users u ON u.id = l.user_id WHERE l.project_id = ? ORDER BY l.id DESC LIMIT 50`, [id]);
  ok(res, rows.map((r) => ({ id: r.id, action: r.action, detail: r.detail, createdAt: r.created_at, userName: r.user_name })));
}));

module.exports = router;
