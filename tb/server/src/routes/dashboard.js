const router = require('express').Router();
const pool = require('../config/db');
const { asyncHandler, ok } = require('../utils/errors');
const { TASK_SELECT, shapeTask, loadFeasibility } = require('../services/projectService');
const { buildPlan, todayString } = require('../services/planner');

router.get('/', asyncHandler(async (req, res) => {
  const today = todayString();
  const [[me]] = await pool.query('SELECT daily_hours FROM users WHERE id = ?', [req.user.id]);
  const [rows] = await pool.query(
    `${TASK_SELECT} JOIN project_members pm ON pm.project_id = t.project_id AND pm.user_id = ?
     WHERE t.assignee_id = ? AND t.status <> 'done' AND p.status = 'active'`, [req.user.id, req.user.id]);

  const plan = buildPlan(rows, Number(me.daily_hours), today);
  const shaped = rows.map((r) => shapeTask(r, today));
  const stats = {
    openTasks: shaped.length,
    dueSoon: shaped.filter((t) => t.health === 'due_soon').length,
    overdue: shaped.filter((t) => t.health === 'overdue').length,
    blocked: shaped.filter((t) => t.health === 'blocked').length,
  };
  const fmt = (i) => ({ ...i, task: shapeTask(i.task, today) });
  plan.items = plan.items.map(fmt);
  plan.deferred = plan.deferred.map(fmt);

  const [projects] = await pool.query(
    `SELECT p.id FROM projects p JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = ?
     WHERE p.status = 'active' AND p.deadline IS NOT NULL`, [req.user.id]);
  const alerts = [];
  for (const p of projects) {
    const f = await loadFeasibility(p.id);
    if (f.status === 'at_risk' || f.status === 'unlikely') {
      alerts.push({ projectId: f.projectId, projectName: f.projectName, status: f.status, shortfallHours: f.shortfallHours || 0, reason: f.reasons[0] });
    }
  }
  const [[{ projectCount }]] = await pool.query('SELECT COUNT(*) AS projectCount FROM project_members pm JOIN projects p ON p.id = pm.project_id WHERE pm.user_id = ? AND p.status = \'active\'', [req.user.id]);
  ok(res, { stats, plan, alerts, hasProjects: projectCount > 0 });
}));

module.exports = router;
