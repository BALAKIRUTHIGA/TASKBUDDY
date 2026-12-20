const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const pool = require('../config/db');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const { AppError, asyncHandler, ok } = require('../utils/errors');

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, dailyHours: Number(u.daily_hours) });
const sign = (id) => jwt.sign({ sub: id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email').max(190),
  password: z.string().min(8, 'Use at least 8 characters').max(72, 'Use at most 72 characters'),
});
const loginSchema = z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email'), password: z.string().min(1, 'Enter your password') });
const profileSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  dailyHours: z.number().min(0.5, 'At least 0.5 hours').max(16, 'At most 16 hours').optional(),
});

router.post('/register', validate(registerSchema), asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
  if (existing.length) throw new AppError(409, 'An account with this email already exists', { email: 'Already registered' });
  const hash = await bcrypt.hash(password, 12);
  const [result] = await pool.query('INSERT INTO users (name, email, password_hash) VALUES (?,?,?)', [name, email, hash]);
  const [[user]] = await pool.query('SELECT * FROM users WHERE id = ?', [result.insertId]);
  ok(res, { token: sign(user.id), user: publicUser(user) }, 201);
}));

router.post('/login', validate(loginSchema), asyncHandler(async (req, res) => {
  const [[user]] = await pool.query('SELECT * FROM users WHERE email = ?', [req.body.email]);
  const valid = user && (await bcrypt.compare(req.body.password, user.password_hash));
  if (!valid) throw new AppError(401, 'Incorrect email or password');
  ok(res, { token: sign(user.id), user: publicUser(user) });
}));

router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const [[user]] = await pool.query('SELECT * FROM users WHERE id = ?', [req.user.id]);
  if (!user) throw new AppError(401, 'Please sign in again');
  ok(res, { user: publicUser(user) });
}));

router.patch('/me', requireAuth, validate(profileSchema), asyncHandler(async (req, res) => {
  const { name, dailyHours } = req.body;
  const sets = []; const vals = [];
  if (name !== undefined) { sets.push('name = ?'); vals.push(name); }
  if (dailyHours !== undefined) { sets.push('daily_hours = ?'); vals.push(dailyHours); }
  if (sets.length) await pool.query(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...vals, req.user.id]);
  const [[user]] = await pool.query('SELECT * FROM users WHERE id = ?', [req.user.id]);
  ok(res, { user: publicUser(user) });
}));

module.exports = router;
