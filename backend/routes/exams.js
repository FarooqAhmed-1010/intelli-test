const express = require('express');
const pool = require('../db');
const { verifyToken, allowRoles } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken, allowRoles('teacher'));

// start_time is returned as YYYY-MM-DDTHH:MM so the edit form can use it directly
const COLUMNS = `id, title, subject, description,
  DATE_FORMAT(start_time, '%Y-%m-%dT%H:%i') AS start_time,
  duration_minutes, total_marks, passing_marks, negative_marking, status, created_at`;

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

function validate(b) {
  const required = ['title', 'subject', 'start_time', 'duration_minutes', 'total_marks', 'passing_marks'];
  for (const f of required) {
    if (b[f] === undefined || b[f] === null || String(b[f]).trim() === '') {
      return 'All fields except description are required';
    }
  }
  if (String(b.title).trim().length < 3) return 'Title must be at least 3 characters';
  if (Number.isNaN(Date.parse(b.start_time))) return 'Enter a valid start date and time';

  const duration = Number(b.duration_minutes);
  const total = Number(b.total_marks);
  const passing = Number(b.passing_marks);
  const negative = Number(b.negative_marking || 0);

  if (!Number.isInteger(duration) || duration < 1 || duration > 600) {
    return 'Duration must be between 1 and 600 minutes';
  }
  if (!Number.isInteger(total) || total < 1) return 'Total marks must be a positive whole number';
  if (!Number.isInteger(passing) || passing < 0 || passing > total) {
    return 'Passing marks must be between 0 and the total marks';
  }
  if (Number.isNaN(negative) || negative < 0) return 'Negative marking cannot be below 0';
  return null;
}

function values(b) {
  return [
    String(b.title).trim(),
    String(b.subject).trim(),
    b.description ? String(b.description).trim() : null,
    String(b.start_time).replace('T', ' '),
    Number(b.duration_minutes),
    Number(b.total_marks),
    Number(b.passing_marks),
    Number(b.negative_marking || 0),
  ];
}

// Find an exam that belongs to the logged-in teacher
async function getOwned(req) {
  const [rows] = await pool.query(
    `SELECT ${COLUMNS} FROM exams WHERE id = ? AND teacher_id = ?`,
    [req.params.id, req.user.id]
  );
  return rows[0] || null;
}

// Create an exam (starts as a draft)
router.post('/', handle(async (req, res) => {
  const problem = validate(req.body);
  if (problem) return res.status(400).json({ message: problem });

  const [result] = await pool.query(
    `INSERT INTO exams
       (teacher_id, title, subject, description, start_time,
        duration_minutes, total_marks, passing_marks, negative_marking)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [req.user.id, ...values(req.body)]
  );
  res.status(201).json({ message: 'Exam created as a draft', id: result.insertId });
}));

// List the teacher's own exams, newest start time first
router.get('/', handle(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT ${COLUMNS} FROM exams WHERE teacher_id = ? ORDER BY start_time DESC`,
    [req.user.id]
  );
  res.json(rows);
}));

// One exam
router.get('/:id', handle(async (req, res) => {
  const exam = await getOwned(req);
  if (!exam) return res.status(404).json({ message: 'Exam not found' });
  res.json(exam);
}));

// Edit an exam (only while it is a draft)
router.put('/:id', handle(async (req, res) => {
  const exam = await getOwned(req);
  if (!exam) return res.status(404).json({ message: 'Exam not found' });
  if (exam.status === 'published') {
    return res.status(409).json({ message: 'Unpublish the exam before editing it' });
  }

  const problem = validate(req.body);
  if (problem) return res.status(400).json({ message: problem });

  await pool.query(
    `UPDATE exams
     SET title = ?, subject = ?, description = ?, start_time = ?,
         duration_minutes = ?, total_marks = ?, passing_marks = ?, negative_marking = ?
     WHERE id = ? AND teacher_id = ?`,
    [...values(req.body), req.params.id, req.user.id]
  );
  res.json({ message: 'Exam updated' });
}));

// Delete an exam (only while it is a draft)
router.delete('/:id', handle(async (req, res) => {
  const exam = await getOwned(req);
  if (!exam) return res.status(404).json({ message: 'Exam not found' });
  if (exam.status === 'published') {
    return res.status(409).json({ message: 'Unpublish the exam before deleting it' });
  }

  await pool.query('DELETE FROM exams WHERE id = ? AND teacher_id = ?', [req.params.id, req.user.id]);
  res.json({ message: 'Exam deleted' });
}));

// Publish and unpublish
router.patch('/:id/publish', handle(async (req, res) => {
  const exam = await getOwned(req);
  if (!exam) return res.status(404).json({ message: 'Exam not found' });

  await pool.query(`UPDATE exams SET status = 'published' WHERE id = ?`, [req.params.id]);
  res.json({ message: 'Exam published' });
}));

router.patch('/:id/unpublish', handle(async (req, res) => {
  const exam = await getOwned(req);
  if (!exam) return res.status(404).json({ message: 'Exam not found' });

  await pool.query(`UPDATE exams SET status = 'draft' WHERE id = ?`, [req.params.id]);
  res.json({ message: 'Exam unpublished' });
}));

module.exports = router;