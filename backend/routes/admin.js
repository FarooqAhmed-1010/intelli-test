const express = require('express');
const path = require('path');
const pool = require('../db');
const { verifyToken, allowRoles } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken, allowRoles('admin'));

// List users waiting for approval
router.get('/pending', async (req, res) => {
  const [rows] = await pool.query(
    `SELECT id, full_name, email, role, registration_no, id_card_path, created_at
     FROM users WHERE status = 'pending' ORDER BY created_at`
  );
  res.json(rows);
});

// Approve a user
router.patch('/users/:id/approve', async (req, res) => {
  await pool.query(`UPDATE users SET status = 'approved' WHERE id = ?`, [req.params.id]);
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