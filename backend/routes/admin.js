const express = require('express');
const path = require('path');
const pool = require('../db');
const { verifyToken, allowRoles } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken, allowRoles('admin'));

// Numbers for the dashboard cards
router.get('/stats', async (req, res) => {
  try {
    const [[s]] = await pool.query(
      `SELECT
         COUNT(*) AS total_users,
         COALESCE(SUM(status = 'pending'), 0) AS pending,
         COALESCE(SUM(status = 'approved'), 0) AS approved,
         COALESCE(SUM(status = 'approved' AND role = 'teacher'), 0) AS teachers,
         COALESCE(SUM(status = 'approved' AND role = 'student'), 0) AS students,
         COALESCE(SUM(status = 'rejected'), 0) AS rejected
       FROM users WHERE role <> 'admin'`
    );
    res.json({
      total_users: Number(s.total_users),
      pending: Number(s.pending),
      approved: Number(s.approved),
      teachers: Number(s.teachers),
      students: Number(s.students),
      rejected: Number(s.rejected),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// List users, optionally filtered by ?status=...&role=...
router.get('/users', async (req, res) => {
  try {
    let sql = `SELECT id, full_name, email, role, registration_no, id_card_path,
                      status, rejection_reason, created_at
               FROM users WHERE role <> 'admin'`;
    const params = [];

    if (['pending', 'approved', 'rejected'].includes(req.query.status)) {
      sql += ' AND status = ?';
      params.push(req.query.status);
    }
    if (['student', 'teacher'].includes(req.query.role)) {
      sql += ' AND role = ?';
      params.push(req.query.role);
    }
    sql += ' ORDER BY created_at DESC';

    const [rows] = await pool.query(sql, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Approve a user
router.patch('/users/:id/approve', async (req, res) => {
  await pool.query(
    `UPDATE users SET status = 'approved', rejection_reason = NULL WHERE id = ?`,
    [req.params.id]
  );
  res.json({ message: 'User approved' });
});

// Reject a user with a reason
router.patch('/users/:id/reject', async (req, res) => {
  const reason = req.body.reason || 'Details did not match the ID card';
  await pool.query(
    `UPDATE users SET status = 'rejected', rejection_reason = ? WHERE id = ?`,
    [reason, req.params.id]
  );
  res.json({ message: 'User rejected' });
});

// View an uploaded ID card (Admin only)
router.get('/id-card/:filename', (req, res) => {
  const file = path.resolve('uploads', path.basename(req.params.filename));
  res.sendFile(file);
});

module.exports = router;