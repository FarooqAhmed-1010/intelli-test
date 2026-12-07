const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const pool = require('../db');
const upload = require('../middleware/upload');

const router = express.Router();

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
    const user = rows[0];
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (user.status === 'pending') {
      return res.status(403).json({ message: 'Your account is waiting for Admin approval' });
    }
    if (user.status === 'rejected') {
      return res.status(403).json({ message: 'Your registration was rejected' });
    }

    const token = jwt.sign(
      { id: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    );

    res.json({
      token,
      user: { id: user.id, full_name: user.full_name, email: user.email, role: user.role },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/register', upload.single('id_card'), async (req, res) => {
  try {
    const { full_name, email, password, role, registration_no } = req.body;

    if (!full_name || !email || !password || !role || !registration_no) {
      return res.status(400).json({ message: 'All fields are required' });
    }
    if (full_name.trim().length < 3) {
      return res.status(400).json({ message: 'Name must be at least 3 characters' });
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ message: 'Enter a valid email address' });
    }
    if (registration_no.trim().length < 3) {
      return res.status(400).json({ message: 'Enter a valid registration number' });
    }
    if (!['student', 'teacher'].includes(role)) {
      return res.status(400).json({ message: 'Role must be student or teacher' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }
    if (!req.file) {
      return res.status(400).json({ message: 'Institution ID card is required' });
    }

    const hash = await bcrypt.hash(password, 10);
    await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role, registration_no, id_card_path)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [full_name.trim(), email, hash, role, registration_no.trim(), req.file.filename]
    );

    res.status(201).json({ message: 'Registered successfully. Please wait for Admin approval.' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'This email is already registered' });
    }
    res.status(500).json({ message: err.message });
  }
});

// Step 1 of password reset: create a one-time link
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: 'Email is required' });
    }

    const [rows] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (rows[0]) {
      const token = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      await pool.query(
        `UPDATE users
         SET reset_token_hash = ?, reset_token_expires = DATE_ADD(NOW(), INTERVAL 15 MINUTE)
         WHERE id = ?`,
        [tokenHash, rows[0].id]
      );
      // No email service yet: the link is printed in this terminal
      console.log(`\nPASSWORD RESET LINK for ${email}:\nhttp://localhost:5173/reset-password/${token}\n`);
    }

    // Same answer whether or not the email exists, so nobody can test which emails are registered
    res.json({ message: 'If this email is registered, a reset link has been sent.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Step 2 of password reset: set the new password
router.post('/reset-password', async (req, res) => {
  try {
    const { token, password } = req.body;
    if (!token || !password) {
      return res.status(400).json({ message: 'Token and new password are required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const [rows] = await pool.query(
      'SELECT id FROM users WHERE reset_token_hash = ? AND reset_token_expires > NOW()',
      [tokenHash]
    );
    if (!rows[0]) {
      return res.status(400).json({ message: 'This reset link is invalid or has expired' });
    }

    const hash = await bcrypt.hash(password, 10);
    await pool.query(
      `UPDATE users
       SET password_hash = ?, reset_token_hash = NULL, reset_token_expires = NULL
       WHERE id = ?`,
      [hash, rows[0].id]
    );

    res.json({ message: 'Password updated. You can now sign in.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;