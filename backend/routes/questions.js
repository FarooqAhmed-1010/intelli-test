const express = require('express');
const pool = require('../db');
const { verifyToken, allowRoles } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken, allowRoles('teacher'));

// Question fields plus how many exams use the question
const COLUMNS = `q.id, q.type, q.descriptive_style, q.subject, q.question_text,
  q.option_a, q.option_b, q.option_c, q.option_d, q.correct_option,
  q.default_marks, q.created_at,
  (SELECT COUNT(*) FROM exam_questions eq WHERE eq.question_id = q.id) AS used_in_exams,
  (SELECT COUNT(*) FROM exam_questions eq
     JOIN exams e ON e.id = eq.exam_id
     WHERE eq.question_id = q.id AND e.status = 'published') AS used_in_published`;

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const clean = (v) => (v === undefined || v === null ? '' : String(v).trim());

// Checks the data and returns { error } or { data }
function validate(b) {
  if (!['objective', 'descriptive'].includes(b.type)) {
    return { error: 'Question type must be objective or descriptive' };
  }
  const subject = clean(b.subject);
  const text = clean(b.question_text);
  if (!subject) return { error: 'Subject is required' };
  if (text.length < 5) return { error: 'Question text must be at least 5 characters' };

  const marks = Number(b.default_marks);
  if (!Number.isInteger(marks) || marks < 1 || marks > 100) {
    return { error: 'Default marks must be a whole number from 1 to 100' };
  }

  const data = {
    type: b.type, subject, text, marks,
    style: null, options: [null, null, null, null], correct: null,
  };

  if (b.type === 'objective') {
    const options = [b.option_a, b.option_b, b.option_c, b.option_d].map(clean);
    if (options.some((o) => !o)) return { error: 'All four options are required' };
    if (new Set(options.map((o) => o.toLowerCase())).size !== 4) {
      return { error: 'The four options must be different from each other' };
    }
    if (!['A', 'B', 'C', 'D'].includes(b.correct_option)) {
      return { error: 'Choose the correct option' };
    }
    data.options = options;
    data.correct = b.correct_option;
  } else {
    if (!['short', 'long', 'coding'].includes(b.descriptive_style)) {
      return { error: 'Choose the answer style: short, long or coding' };
    }
    data.style = b.descriptive_style;
  }
  return { data };
}

const values = (d) => [
  d.type, d.style, d.subject, d.text, ...d.options, d.correct, d.marks,
];

// Find a question that belongs to the logged-in teacher
async function getOwned(req) {
  const [rows] = await pool.query(
    `SELECT ${COLUMNS} FROM questions q WHERE q.id = ? AND q.teacher_id = ?`,
    [req.params.id, req.user.id]
  );
  return rows[0] || null;
}

// Add a question to the bank
router.post('/', handle(async (req, res) => {
  const { error, data } = validate(req.body);
  if (error) return res.status(400).json({ message: error });

  const [result] = await pool.query(
    `INSERT INTO questions
       (teacher_id, type, descriptive_style, subject, question_text,
        option_a, option_b, option_c, option_d, correct_option, default_marks)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [req.user.id, ...values(data)]
  );
  res.status(201).json({ message: 'Question added to the bank', id: result.insertId });
}));

// List the teacher's questions. Filters: ?type= ?style= ?subject= ?search=
router.get('/', handle(async (req, res) => {
  let sql = `SELECT ${COLUMNS} FROM questions q WHERE q.teacher_id = ?`;
  const params = [req.user.id];

  if (['objective', 'descriptive'].includes(req.query.type)) {
    sql += ' AND q.type = ?';
    params.push(req.query.type);
  }
  if (['short', 'long', 'coding'].includes(req.query.style)) {
    sql += ' AND q.descriptive_style = ?';
    params.push(req.query.style);
  }
  if (req.query.subject) {
    sql += ' AND q.subject = ?';
    params.push(String(req.query.subject));
  }
  if (req.query.search) {
    sql += ' AND q.question_text LIKE ?';
    params.push(`%${String(req.query.search)}%`);
  }
  sql += ' ORDER BY q.id DESC';

  const [rows] = await pool.query(sql, params);
  res.json(rows);
}));

// The subjects the teacher has used (for the filter dropdown)
router.get('/subjects', handle(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT DISTINCT subject FROM questions WHERE teacher_id = ? ORDER BY subject',
    [req.user.id]
  );
  res.json(rows.map((r) => r.subject));
}));

// One question
router.get('/:id', handle(async (req, res) => {
  const q = await getOwned(req);
  if (!q) return res.status(404).json({ message: 'Question not found' });
  res.json(q);
}));

// Edit a question (blocked while a published exam uses it)
router.put('/:id', handle(async (req, res) => {
  const q = await getOwned(req);
  if (!q) return res.status(404).json({ message: 'Question not found' });
  if (Number(q.used_in_published) > 0) {
    return res.status(409).json({
      message: 'This question is used in a published exam. Unpublish that exam before editing it',
    });
  }

  const { error, data } = validate(req.body);
  if (error) return res.status(400).json({ message: error });

  await pool.query(
    `UPDATE questions
     SET type = ?, descriptive_style = ?, subject = ?, question_text = ?,
         option_a = ?, option_b = ?, option_c = ?, option_d = ?,
         correct_option = ?, default_marks = ?
     WHERE id = ? AND teacher_id = ?`,
    [...values(data), req.params.id, req.user.id]
  );
  res.json({ message: 'Question updated' });
}));

// Delete a question (blocked while any exam uses it)
router.delete('/:id', handle(async (req, res) => {
  const q = await getOwned(req);
  if (!q) return res.status(404).json({ message: 'Question not found' });
  if (Number(q.used_in_exams) > 0) {
    return res.status(409).json({
      message: `This question is used in ${q.used_in_exams} exam(s). Remove it from those exams before deleting it`,
    });
  }

  await pool.query('DELETE FROM questions WHERE id = ? AND teacher_id = ?', [req.params.id, req.user.id]);
  res.json({ message: 'Question deleted' });
}));

module.exports = router;
