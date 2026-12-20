require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const requireAuth = require('./middleware/auth');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (req, res) => res.json({ success: true, data: { status: 'ok' } }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 50, standardHeaders: true, legacyHeaders: false,
  message: { success: false, error: { message: 'Too many attempts. Try again in a few minutes' } } }), require('./routes/auth'));
app.use('/api/projects', requireAuth, require('./routes/projects'));
app.use('/api/dashboard', requireAuth, require('./routes/dashboard'));
app.use('/api', requireAuth, require('./routes/tasks'));

app.use(notFound);
app.use(errorHandler);
module.exports = app;
