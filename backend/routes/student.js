const express = require('express');
const pool = require('../db');
const { verifyToken, allowRoles } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken, allowRoles('student'));

const PROGRAMS = ['BSCS', 'BSAI', 'BSIT'];

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// The student's own profile
router.get('/profile', handle(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT full_name, email, registration_no, program, semester FROM users WHERE id = ?',
    [req.user.id]
  );
  const u = rows[0];
  if (!u) return res.status(404).json({ message: 'User not found' });
  res.json({ ...u, profile_complete: Boolean(u.program && u.semester) });
}));

// Save program and semester. This can be done only once.
router.put('/profile', handle(async (req, res) => {
  const { program, semester } = req.body;

  if (!PROGRAMS.includes(program)) {
    return res.status(400).json({ message: 'Choose a valid program' });
  }
  const sem = Number(semester);
  if (!Number.isInteger(sem) || sem < 1 || sem > 8) {
    return res.status(400).json({ message: 'Semester must be from 1 to 8' });
  }

  const [rows] = await pool.query('SELECT program, semester FROM users WHERE id = ?', [req.user.id]);
  if (rows[0] && (rows[0].program || rows[0].semester)) {
    return res.status(409).json({
      message: 'Your program and semester are already saved. Ask the Admin to change them',
    });
  }

  await pool.query(
    'UPDATE users SET program = ?, semester = ? WHERE id = ? AND program IS NULL',
    [program, sem, req.user.id]
  );
  res.json({ message: 'Profile saved' });
}));

module.exports = router;