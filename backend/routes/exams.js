const express = require('express');
const pool = require('../db');
const { verifyToken, allowRoles } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken, allowRoles('teacher'));

const PROGRAMS = ['BSCS', 'BSAI', 'BSIT'];
const MINUTE = 60 * 1000;

// Dates are returned as YYYY-MM-DDTHH:MM so the edit form can use them directly.
// question_count and questions_marks show what is already selected for the exam.
const COLUMNS = `id, title, subject, description, program, semester,
  DATE_FORMAT(start_time, '%Y-%m-%dT%H:%i') AS start_time,
  DATE_FORMAT(close_time, '%Y-%m-%dT%H:%i') AS close_time,
  duration_minutes, total_marks, passing_marks, negative_marking, status, created_at,
  (SELECT COUNT(*) FROM exam_questions eq WHERE eq.exam_id = exams.id) AS question_count,
  (SELECT COALESCE(SUM(eq.marks), 0) FROM exam_questions eq WHERE eq.exam_id = exams.id) AS questions_marks`;

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

function validate(b) {
  const required = [
    'title', 'subject', 'program', 'semester', 'start_time', 'close_time',
    'duration_minutes', 'total_marks', 'passing_marks',
  ];
  for (const f of required) {
    if (b[f] === undefined || b[f] === null || String(b[f]).trim() === '') {
      return 'All fields except description are required';
    }
  }
  if (String(b.title).trim().length < 3) return 'Title must be at least 3 characters';
  if (!PROGRAMS.includes(b.program)) return 'Choose a valid program';

  const semester = Number(b.semester);
  if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
    return 'Semester must be from 1 to 8';
  }

  const start = Date.parse(b.start_time);
  const close = Date.parse(b.close_time);
  if (Number.isNaN(start)) return 'Enter a valid start date and time';
  if (Number.isNaN(close)) return 'Enter a valid closing date and time';

  const duration = Number(b.duration_minutes);
  const total = Number(b.total_marks);
  const passing = Number(b.passing_marks);
  const negative = Number(b.negative_marking || 0);

  if (!Number.isInteger(duration) || duration < 1 || duration > 600) {
    return 'Duration must be between 1 and 600 minutes';
  }
  if (close - start < duration * MINUTE) {
    return `The closing time must be at least ${duration} minutes after the start time (the exam duration)`;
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
    b.program,
    Number(b.semester),
    String(b.start_time).replace('T', ' '),
    String(b.close_time).replace('T', ' '),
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
       (teacher_id, title, subject, description, program, semester, start_time, close_time,
        duration_minutes, total_marks, passing_marks, negative_marking)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
     SET title = ?, subject = ?, description = ?, program = ?, semester = ?,
         start_time = ?, close_time = ?, duration_minutes = ?, total_marks = ?,
         passing_marks = ?, negative_marking = ?
     WHERE id = ? AND teacher_id = ?`,
    [...values(req.body), req.params.id, req.user.id]
  );
  res.json({ message: 'Exam updated' });
}));

// Delete an exam (only while it is a draft). Its question links are removed automatically.
router.delete('/:id', handle(async (req, res) => {
  const exam = await getOwned(req);
  if (!exam) return res.status(404).json({ message: 'Exam not found' });
  if (exam.status === 'published') {
    return res.status(409).json({ message: 'Unpublish the exam before deleting it' });
  }

  await pool.query('DELETE FROM exams WHERE id = ? AND teacher_id = ?', [req.params.id, req.user.id]);
  res.json({ message: 'Exam deleted' });
}));

// Publish: the exam needs a class, a closing time, and questions whose marks match the total
router.patch('/:id/publish', handle(async (req, res) => {
  const exam = await getOwned(req);
  if (!exam) return res.status(404).json({ message: 'Exam not found' });

  if (!exam.program || !exam.semester || !exam.close_time) {
    return res.status(400).json({
      message: 'Edit the exam and choose its program, semester and closing time before publishing it',
    });
  }
  if (Number(exam.question_count) === 0) {
    return res.status(400).json({ message: 'Add questions to the exam before publishing it' });
  }
  if (Number(exam.questions_marks) !== Number(exam.total_marks)) {
    return res.status(400).json({
      message: `The selected questions add up to ${exam.questions_marks} marks, but the exam total is ${exam.total_marks}`,
    });
  }

  await pool.query(`UPDATE exams SET status = 'published' WHERE id = ?`, [req.params.id]);
  res.json({ message: 'Exam published' });
}));

// Unpublish: not possible once a student has opened the exam
router.patch('/:id/unpublish', handle(async (req, res) => {
  const exam = await getOwned(req);
  if (!exam) return res.status(404).json({ message: 'Exam not found' });

  const [[papers]] = await pool.query(
    'SELECT COUNT(*) AS n FROM student_papers WHERE exam_id = ?',
    [req.params.id]
  );
  if (Number(papers.n) > 0) {
    return res.status(409).json({
      message: 'Students have already opened this exam, so it cannot be unpublished',
    });
  }

  await pool.query(`UPDATE exams SET status = 'draft' WHERE id = ?`, [req.params.id]);
  res.json({ message: 'Exam unpublished' });
}));

// The questions chosen for an exam, in order, with the marks each one carries
router.get('/:id/questions', handle(async (req, res) => {
  const exam = await getOwned(req);
  if (!exam) return res.status(404).json({ message: 'Exam not found' });

  const [rows] = await pool.query(
    `SELECT q.id AS question_id, q.type, q.descriptive_style, q.subject, q.question_text,
            q.option_a, q.option_b, q.option_c, q.option_d, q.correct_option, eq.marks
     FROM exam_questions eq
     JOIN questions q ON q.id = eq.question_id
     WHERE eq.exam_id = ?
     ORDER BY eq.position, eq.id`,
    [req.params.id]
  );
  const questionsMarks = rows.reduce((sum, r) => sum + Number(r.marks), 0);
  res.json({
    exam_total_marks: exam.total_marks,
    questions_marks: questionsMarks,
    questions: rows,
  });
}));

// Save the whole selection for an exam in one go (replaces the old selection)
router.put('/:id/questions', handle(async (req, res) => {
  const exam = await getOwned(req);
  if (!exam) return res.status(404).json({ message: 'Exam not found' });
  if (exam.status === 'published') {
    return res.status(409).json({ message: 'Unpublish the exam before changing its questions' });
  }

  const list = req.body.questions;
  if (!Array.isArray(list)) {
    return res.status(400).json({ message: 'Send the questions as a list' });
  }

  const seen = new Set();
  for (const item of list) {
    const questionId = Number(item.question_id);
    const marks = Number(item.marks);
    if (!Number.isInteger(questionId) || questionId < 1) {
      return res.status(400).json({ message: 'Invalid question in the list' });
    }
    if (!Number.isInteger(marks) || marks < 1 || marks > 100) {
      return res.status(400).json({ message: 'Marks for each question must be a whole number from 1 to 100' });
    }
    if (seen.has(questionId)) {
      return res.status(400).json({ message: 'A question can be added to an exam only once' });
    }
    seen.add(questionId);
  }

  if (list.length > 0) {
    const ids = [...seen];
    const [owned] = await pool.query(
      'SELECT id FROM questions WHERE teacher_id = ? AND id IN (?)',
      [req.user.id, ids]
    );
    if (owned.length !== ids.length) {
      return res.status(400).json({ message: 'One or more questions were not found in your bank' });
    }
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('DELETE FROM exam_questions WHERE exam_id = ?', [req.params.id]);
    for (let i = 0; i < list.length; i++) {
      await conn.query(
        'INSERT INTO exam_questions (exam_id, question_id, marks, position) VALUES (?, ?, ?, ?)',
        [req.params.id, Number(list[i].question_id), Number(list[i].marks), i + 1]
      );
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  const total = list.reduce((sum, item) => sum + Number(item.marks), 0);
  res.json({
    message: 'Exam questions saved',
    question_count: list.length,
    questions_marks: total,
  });
}));

module.exports = router;