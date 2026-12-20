const pool = require('../config/db');
const { AppError } = require('../utils/errors');
const { assessFeasibility, taskHealth, todayString } = require('./planner');

const TASK_SELECT = `SELECT t.id, t.project_id, t.title, t.description, t.status, t.priority, t.due_date,
  t.estimate_hours, t.next_action, t.assignee_id, t.created_by, t.completed_at, t.created_at, t.updated_at,
  a.name AS assignee_name, p.name AS project_name,
  (SELECT COUNT(*) FROM task_dependencies d JOIN tasks b ON b.id = d.depends_on_id
     WHERE d.task_id = t.id AND b.status <> 'done') AS open_blockers,
  (SELECT COUNT(*) FROM task_dependencies d JOIN tasks c ON c.id = d.task_id
     WHERE d.depends_on_id = t.id AND c.status <> 'done') AS dependents_open
  FROM tasks t JOIN projects p ON p.id = t.project_id LEFT JOIN users a ON a.id = t.assignee_id`;

function shapeTask(r, today = todayString()) {
  return {
    id: r.id, projectId: r.project_id, projectName: r.project_name, title: r.title, description: r.description,
    status: r.status, priority: r.priority, dueDate: r.due_date,
    estimateHours: r.estimate_hours == null ? null : Number(r.estimate_hours),
    nextAction: r.next_action, assigneeId: r.assignee_id, assigneeName: r.assignee_name,
    createdBy: r.created_by, completedAt: r.completed_at, createdAt: r.created_at, updatedAt: r.updated_at,
    openBlockers: Number(r.open_blockers || 0), unblocksCount: Number(r.dependents_open || 0),
    health: taskHealth(r, today),
  };
}

/** Returns the member's role, or throws 404 (not 403) so project ids are not leaked. */
async function requireMember(projectId, userId) {
  const [rows] = await pool.query('SELECT role FROM project_members WHERE project_id = ? AND user_id = ?', [projectId, userId]);
  if (!rows.length) throw new AppError(404, 'Project not found');
  return rows[0].role;
}

async function requireOwner(projectId, userId) {
  const role = await requireMember(projectId, userId);
  if (role !== 'owner') throw new AppError(403, 'Only the project owner can do that');
}

async function getTaskForUser(taskId, userId) {
  const [rows] = await pool.query(
    `${TASK_SELECT} JOIN project_members pm ON pm.project_id = t.project_id AND pm.user_id = ? WHERE t.id = ?`, [userId, taskId]);
  if (!rows.length) throw new AppError(404, 'Task not found');
  return rows[0];
}

async function logActivity(projectId, userId, taskId, action, detail, conn = pool) {
  await conn.query('INSERT INTO activity_logs (project_id, user_id, task_id, action, detail) VALUES (?,?,?,?,?)',
    [projectId, userId, taskId || null, action, String(detail).slice(0, 300)]);
}

async function loadFeasibility(projectId) {
  const [[project]] = await pool.query('SELECT id, name, deadline FROM projects WHERE id = ?', [projectId]);
  const [tasks] = await pool.query(`${TASK_SELECT} WHERE t.project_id = ?`, [projectId]);
  const [members] = await pool.query(
    'SELECT u.id, u.name, u.daily_hours FROM project_members pm JOIN users u ON u.id = pm.user_id WHERE pm.project_id = ?', [projectId]);
  return { projectId, projectName: project.name, deadline: project.deadline,
    ...assessFeasibility({ deadline: project.deadline, tasks, members }, todayString()) };
}

module.exports = { TASK_SELECT, shapeTask, requireMember, requireOwner, getTaskForUser, logActivity, loadFeasibility };
