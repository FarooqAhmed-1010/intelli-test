const express = require('express');
const crypto = require('crypto');
const pool = require('../db');
const { verifyToken, allowRoles } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken, allowRoles('student'));

const PROGRAMS = ['BSCS', 'BSAI', 'BSIT'];
const LETTERS = ['A', 'B', 'C', 'D'];
const MINUTE = 60 * 1000;
const GRACE_MS = 10 * 1000; // a few seconds of slack for slow networks at the deadline

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ---------------------------------------------------------------- profile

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

// ---------------------------------------------------------------- helpers

async function getProfile(userId) {
  const [rows] = await pool.query('SELECT program, semester FROM users WHERE id = ?', [userId]);
  return rows[0] || null;
}

// An exam the student may open: published, and for the student's own program and semester
async function getExamForStudent(examId, userId) {
  const profile = await getProfile(userId);
  if (!profile || !profile.program || !profile.semester) {
    return { error: { status: 403, message: 'Complete your profile before opening exams' } };
  }
  const [rows] = await pool.query(
    `SELECT id, title, subject, description, program, semester,
            DATE_FORMAT(start_time, '%Y-%m-%dT%H:%i:%s') AS start_time,
            DATE_FORMAT(close_time, '%Y-%m-%dT%H:%i:%s') AS close_time,
            duration_minutes, total_marks
     FROM exams
     WHERE id = ? AND status = 'published' AND program = ? AND semester = ?`,
    [examId, profile.program, profile.semester]
  );
  if (!rows[0]) return { error: { status: 404, message: 'Exam not found' } };
  return { exam: rows[0] };
}

// upcoming | open | closed (based on the server clock only)
function examState(exam, now) {
  if (now < new Date(exam.start_time)) return 'upcoming';
  if (now >= new Date(exam.close_time)) return 'closed';
  return 'open';
}

async function getPaper(examId, studentId) {
  const [rows] = await pool.query(
    'SELECT * FROM student_papers WHERE exam_id = ? AND student_id = ?',
    [examId, studentId]
  );
  return rows[0] || null;
}

// When the deadline has passed, the paper is submitted automatically with what was saved
async function finalizeIfExpired(paper) {
  if (
    paper &&
    paper.status === 'in_progress' &&
    Date.now() > new Date(paper.deadline).getTime() + GRACE_MS
  ) {
    await pool.query(
      `UPDATE student_papers SET status = 'submitted', submitted_at = deadline
       WHERE id = ? AND status = 'in_progress'`,
      [paper.id]
    );
    paper.status = 'submitted';
    paper.submitted_at = paper.deadline;
  }
  return paper;
}

// Random order, using a secure random number generator (Fisher-Yates)
function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Student number 1 starts at the first question, number 2 at the second, and so on.
// After the last question the list wraps around to the beginning.
function rotate(list, seat) {
  if (list.length === 0) return list;
  const k = (seat - 1) % list.length;
  return list.slice(k).concat(list.slice(0, k));
}

// Section order: objective, short, long, coding. Each section is rotated by the student number.
function buildOrder(questions, seat) {
  const groups = [
    questions.filter((q) => q.type === 'objective'),
    questions.filter((q) => q.type === 'descriptive' && q.descriptive_style === 'short'),
    questions.filter((q) => q.type === 'descriptive' && q.descriptive_style === 'long'),
    questions.filter((q) => q.type === 'descriptive' && q.descriptive_style === 'coding'),
  ];
  return groups.flatMap((g) => rotate(g, seat));
}

// Creates the student's paper the first time they open the exam
async function createPaper(exam, studentId) {
  const [questions] = await pool.query(
    `SELECT eq.id AS exam_question_id, eq.question_id, eq.type, eq.descriptive_style, eq.marks
     FROM exam_questions eq
     WHERE eq.exam_id = ?
     ORDER BY eq.position, eq.id`,
    [exam.id]
  );

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Lock, so two students opening at the same moment get different numbers
    await conn.query('SELECT id FROM exams WHERE id = ? FOR UPDATE', [exam.id]);
    const [[count]] = await conn.query(
      'SELECT COUNT(*) AS n FROM student_papers WHERE exam_id = ? FOR UPDATE',
      [exam.id]
    );
    const seat = Number(count.n) + 1;

    // Personal deadline: the earlier of (now + duration) and the closing time
    const byDuration = new Date(Date.now() + exam.duration_minutes * MINUTE);
    const closeAt = new Date(exam.close_time);
    const deadline = byDuration < closeAt ? byDuration : closeAt;

    const [paper] = await conn.query(
      'INSERT INTO student_papers (exam_id, student_id, seat_number, deadline) VALUES (?, ?, ?, ?)',
      [exam.id, studentId, seat, deadline]
    );

    const ordered = buildOrder(questions, seat);
    for (let i = 0; i < ordered.length; i++) {
      const q = ordered[i];
      const optionOrder = q.type === 'objective' ? shuffle(LETTERS).join('') : null;
      await conn.query(
        `INSERT INTO student_paper_questions
           (paper_id, question_id, exam_question_id, marks, position, option_order)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [paper.insertId, q.question_id, q.exam_question_id, q.marks, i + 1, optionOrder]
      );
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// What the student is allowed to see. The correct answers are never included.
async function paperView(exam, paper) {
  const [rows] = await pool.query(
    `SELECT pq.id AS pq_id, pq.position, pq.marks, pq.option_order,
            pq.selected_option, pq.answer_text,
            eq.type, eq.descriptive_style, eq.question_text,
            eq.option_a, eq.option_b, eq.option_c, eq.option_d
     FROM student_paper_questions pq
     JOIN exam_questions eq ON eq.id = pq.exam_question_id
     WHERE pq.paper_id = ?
     ORDER BY pq.position`,
    [paper.id]
  );

  const questions = rows.map((r) => {
    const item = {
      pq_id: r.pq_id,
      position: r.position,
      marks: r.marks,
      type: r.type,
      descriptive_style: r.descriptive_style,
      question_text: r.question_text,
      selected_option: r.selected_option,
      answer_text: r.answer_text,
    };
    if (r.type === 'objective') {
      const text = { A: r.option_a, B: r.option_b, C: r.option_c, D: r.option_d };
      item.options = r.option_order.split('').map((key) => ({ key, text: text[key] }));
    }
    return item;
  });

  return {
    exam: {
      id: exam.id,
      title: exam.title,
      subject: exam.subject,
      description: exam.description,
      duration_minutes: exam.duration_minutes,
      total_marks: exam.total_marks,
    },
    status: paper.status,
    deadline: new Date(paper.deadline).toISOString(),
    submitted_at: paper.submitted_at ? new Date(paper.submitted_at).toISOString() : null,
    server_now: new Date().toISOString(),
    questions,
  };
}

// Checks and saves answers. Returns an error message, or null when everything was saved.
async function saveAnswers(paperId, answers) {
  if (!Array.isArray(answers)) return 'Send the answers as a list';

  const [rows] = await pool.query(
    `SELECT pq.id, eq.type
     FROM student_paper_questions pq
     JOIN exam_questions eq ON eq.id = pq.exam_question_id
     WHERE pq.paper_id = ?`,
    [paperId]
  );
  const types = new Map(rows.map((r) => [r.id, r.type]));

  for (const a of answers) {
    const id = Number(a.pq_id);
    if (!types.has(id)) return 'One of the answers does not belong to your paper';
    if (types.get(id) === 'objective') {
      const o = a.selected_option;
      if (o !== null && o !== undefined && !LETTERS.includes(o)) return 'Invalid option selected';
    } else if (a.answer_text && String(a.answer_text).length > 20000) {
      return 'An answer is too long (maximum 20000 characters)';
    }
  }

  for (const a of answers) {
    const id = Number(a.pq_id);
    if (types.get(id) === 'objective') {
      await pool.query(
        'UPDATE student_paper_questions SET selected_option = ? WHERE id = ? AND paper_id = ?',
        [a.selected_option || null, id, paperId]
      );
    } else {
      await pool.query(
        'UPDATE student_paper_questions SET answer_text = ? WHERE id = ? AND paper_id = ?',
        [a.answer_text ? String(a.answer_text) : null, id, paperId]
      );
    }
  }
  return null;
}

// Loads the exam and the student's paper for an action that changes it
async function openPaperForWriting(req, res) {
  const { exam, error } = await getExamForStudent(req.params.id, req.user.id);
  if (error) {
    res.status(error.status).json({ message: error.message });
    return null;
  }
  const paper = await finalizeIfExpired(await getPaper(exam.id, req.user.id));
  if (!paper) {
    res.status(404).json({ message: 'You have not started this exam' });
    return null;
  }
  if (paper.status === 'submitted') {
    res.status(409).json({ message: 'This exam is already submitted, or the time is over' });
    return null;
  }
  return { exam, paper };
}

// ---------------------------------------------------------------- exams

// The exams for the student's own program and semester
router.get('/exams', handle(async (req, res) => {
  const profile = await getProfile(req.user.id);
  if (!profile || !profile.program || !profile.semester) {
    return res.json({ profile_complete: false, exams: [] });
  }

  // Submit any paper whose time ran out
  await pool.query(
    `UPDATE student_papers SET status = 'submitted', submitted_at = deadline
     WHERE student_id = ? AND status = 'in_progress' AND deadline < ?`,
    [req.user.id, new Date(Date.now() - GRACE_MS)]
  );

  const [rows] = await pool.query(
    `SELECT e.id, e.title, e.subject, e.description,
            DATE_FORMAT(e.start_time, '%Y-%m-%dT%H:%i:%s') AS start_time,
            DATE_FORMAT(e.close_time, '%Y-%m-%dT%H:%i:%s') AS close_time,
            e.duration_minutes, e.total_marks, e.passing_marks,
            p.status AS paper_status, p.deadline, p.graded_at,
            (SELECT SUM(pq.marks_awarded) FROM student_paper_questions pq
              WHERE pq.paper_id = p.id) AS marks_obtained
     FROM exams e
     LEFT JOIN student_papers p ON p.exam_id = e.id AND p.student_id = ?
     WHERE e.status = 'published' AND e.program = ? AND e.semester = ?
     ORDER BY e.start_time DESC`,
    [req.user.id, profile.program, profile.semester]
  );

  const now = new Date();
  const exams = rows.map((r) => ({
    id: r.id,
    title: r.title,
    subject: r.subject,
    description: r.description,
    start_time: r.start_time,
    close_time: r.close_time,
    duration_minutes: r.duration_minutes,
    total_marks: r.total_marks,
    passing_marks: r.passing_marks,
    state: r.paper_status || examState(r, now), // upcoming | open | closed | in_progress | submitted
    deadline: r.deadline ? new Date(r.deadline).toISOString() : null,
    graded: Boolean(r.graded_at),
    marks_obtained: r.graded_at ? Number(r.marks_obtained) : null,
  }));

  res.json({ profile_complete: true, server_now: now.toISOString(), exams });
}));

// Open the exam. The first time, the student's own paper is made and saved.
router.post('/exams/:id/start', handle(async (req, res) => {
  const { exam, error } = await getExamForStudent(req.params.id, req.user.id);
  if (error) return res.status(error.status).json({ message: error.message });

  let paper = await finalizeIfExpired(await getPaper(exam.id, req.user.id));
  if (!paper) {
    const now = new Date();
    if (now < new Date(exam.start_time)) {
      return res.status(403).json({ message: 'The exam has not started yet' });
    }
    if (now >= new Date(exam.close_time)) {
      return res.status(403).json({ message: 'The exam is closed' });
    }
    try {
      await createPaper(exam, req.user.id);
    } catch (err) {
      if (err.code !== 'ER_DUP_ENTRY') throw err; // a double click: the paper already exists
    }
    paper = await getPaper(exam.id, req.user.id);
  }

  res.json(await paperView(exam, paper));
}));

// The student's paper, to view again (for example after submitting)
router.get('/exams/:id/paper', handle(async (req, res) => {
  const { exam, error } = await getExamForStudent(req.params.id, req.user.id);
  if (error) return res.status(error.status).json({ message: error.message });

  const paper = await finalizeIfExpired(await getPaper(exam.id, req.user.id));
  if (!paper) return res.status(404).json({ message: 'You have not started this exam' });

  res.json(await paperView(exam, paper));
}));

// Save answers while the student works (the page calls this every few seconds)
router.put('/exams/:id/answers', handle(async (req, res) => {
  const ctx = await openPaperForWriting(req, res);
  if (!ctx) return;

  const problem = await saveAnswers(ctx.paper.id, req.body.answers);
  if (problem) return res.status(400).json({ message: problem });

  res.json({ message: 'Answers saved', saved_at: new Date().toISOString() });
}));

// Final submit. The last answers can be sent with it.
router.post('/exams/:id/submit', handle(async (req, res) => {
  const ctx = await openPaperForWriting(req, res);
  if (!ctx) return;

  if (req.body.answers !== undefined) {
    const problem = await saveAnswers(ctx.paper.id, req.body.answers);
    if (problem) return res.status(400).json({ message: problem });
  }

  await pool.query(
    `UPDATE student_papers SET status = 'submitted', submitted_at = ? WHERE id = ?`,
    [new Date(), ctx.paper.id]
  );
  res.json({ message: 'Exam submitted' });
}));

module.exports = router;