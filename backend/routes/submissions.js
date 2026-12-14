const express = require('express');
const pool = require('../db');
const { verifyToken, allowRoles } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken, allowRoles('teacher'));

const GRACE_MS = 10 * 1000;

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// An exam of this teacher that has closed. Returns { exam } or { error }.
async function getClosedExam(examId, teacherId) {
  const [rows] = await pool.query(
    `SELECT id, title, subject, program, semester, total_marks, passing_marks, status,
            DATE_FORMAT(close_time, '%Y-%m-%dT%H:%i:%s') AS close_time
     FROM exams WHERE id = ? AND teacher_id = ?`,
    [examId, teacherId]
  );
  const exam = rows[0];
  if (!exam) return { error: { status: 404, message: 'Exam not found' } };

  if (exam.status !== 'published' || !exam.close_time || new Date() < new Date(exam.close_time)) {
    return {
      error: {
        status: 409,
        message: 'The exam has not closed yet. You can check the papers after the closing time',
      },
    };
  }

  // Papers whose time ran out are submitted now, with the answers that were saved
  await pool.query(
    `UPDATE student_papers SET status = 'submitted', submitted_at = deadline
     WHERE exam_id = ? AND status = 'in_progress' AND deadline < ?`,
    [exam.id, new Date(Date.now() - GRACE_MS)]
  );
  return { exam };
}

// A paper that belongs to one of this teacher's exams
async function getPaperRow(paperId, teacherId) {
  const [rows] = await pool.query(
    `SELECT p.id, p.exam_id, p.seat_number, p.status, p.submitted_at, p.graded_at,
            u.full_name, u.registration_no, u.email
     FROM student_papers p
     JOIN exams e ON e.id = p.exam_id
     JOIN users u ON u.id = p.student_id
     WHERE p.id = ? AND e.teacher_id = ?`,
    [paperId, teacherId]
  );
  return rows[0] || null;
}

// Loads a paper that is ready to be checked: the exam is closed and the paper is submitted
async function openPaper(req, res) {
  const first = await getPaperRow(req.params.paperId, req.user.id);
  if (!first) {
    res.status(404).json({ message: 'Paper not found' });
    return null;
  }
  const { exam, error } = await getClosedExam(first.exam_id, req.user.id);
  if (error) {
    res.status(error.status).json({ message: error.message });
    return null;
  }
  const paper = await getPaperRow(req.params.paperId, req.user.id); // read again: it may just have been submitted
  if (paper.status !== 'submitted') {
    res.status(409).json({ message: 'This student is still working on the exam' });
    return null;
  }
  return { exam, paper };
}

// The students of the exam's class with the state of their paper, first submitted on top
router.get('/exam/:examId', handle(async (req, res) => {
  const { exam, error } = await getClosedExam(req.params.examId, req.user.id);
  if (error) return res.status(error.status).json({ message: error.message });

  const [rows] = await pool.query(
    `SELECT u.id AS student_id, u.full_name, u.registration_no,
            p.id AS paper_id, p.seat_number, p.status, p.submitted_at, p.graded_at,
            (SELECT SUM(pq.marks_awarded) FROM student_paper_questions pq
              WHERE pq.paper_id = p.id) AS marks_obtained
     FROM users u
     LEFT JOIN student_papers p ON p.student_id = u.id AND p.exam_id = ?
     WHERE u.role = 'student' AND u.status = 'approved' AND u.program = ? AND u.semester = ?
     ORDER BY (p.submitted_at IS NULL), p.submitted_at, u.full_name`,
    [exam.id, exam.program, exam.semester]
  );

  const total = Number(exam.total_marks);
  const students = rows.map((r) => {
    let state = 'not_attempted';
    if (r.paper_id) {
      if (r.status !== 'submitted') state = 'working';
      else state = r.graded_at ? 'marked' : 'pending';
    }
    const marked = state === 'marked';
    const obtained = marked ? Number(r.marks_obtained) : null;
    return {
      student_id: r.student_id,
      full_name: r.full_name,
      registration_no: r.registration_no,
      paper_id: r.paper_id,
      seat_number: r.seat_number,
      submitted_at: r.submitted_at,
      state,
      marks_obtained: obtained,
      percentage: marked ? Math.round((obtained / total) * 1000) / 10 : null,
      passed: marked ? obtained >= Number(exam.passing_marks) : null,
    };
  });

  const count = (s) => students.filter((x) => x.state === s).length;
  res.json({
    exam: {
      id: exam.id,
      title: exam.title,
      subject: exam.subject,
      program: exam.program,
      semester: exam.semester,
      total_marks: exam.total_marks,
      passing_marks: exam.passing_marks,
    },
    stats: {
      students: students.length,
      attempted: students.length - count('not_attempted'),
      not_attempted: count('not_attempted'),
      marked: count('marked'),
      pending: count('pending') + count('working'),
    },
    students,
  });
}));

// One student's paper, with the correct answers, for checking
router.get('/paper/:paperId', handle(async (req, res) => {
  const ctx = await openPaper(req, res);
  if (!ctx) return;
  const { exam, paper } = ctx;

  const [rows] = await pool.query(
    `SELECT pq.id AS pq_id, pq.position, pq.marks, pq.option_order, pq.selected_option,
            pq.answer_text, pq.marks_awarded,
            eq.type, eq.descriptive_style, eq.question_text,
            eq.option_a, eq.option_b, eq.option_c, eq.option_d, eq.correct_option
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
      marks: Number(r.marks),
      type: r.type,
      descriptive_style: r.descriptive_style,
      question_text: r.question_text,
      marks_awarded: r.marks_awarded === null ? null : Number(r.marks_awarded),
    };
    if (r.type === 'objective') {
      const text = { A: r.option_a, B: r.option_b, C: r.option_c, D: r.option_d };
      item.options = r.option_order.split('').map((key) => ({ key, text: text[key] }));
      item.selected_option = r.selected_option;
      item.correct_option = r.correct_option;
      item.answered = Boolean(r.selected_option);
      item.is_correct = Boolean(r.selected_option) && r.selected_option === r.correct_option;
    } else {
      item.answer_text = r.answer_text;
      item.answered = Boolean(r.answer_text && r.answer_text.trim());
    }
    return item;
  });

  // The previous and the next submitted paper of this exam, in submission order
  const [order] = await pool.query(
    `SELECT id FROM student_papers WHERE exam_id = ? AND status = 'submitted'
     ORDER BY submitted_at, id`,
    [exam.id]
  );
  const ids = order.map((o) => o.id);
  const at = ids.indexOf(paper.id);

  res.json({
    exam: {
      id: exam.id,
      title: exam.title,
      subject: exam.subject,
      total_marks: Number(exam.total_marks),
      passing_marks: Number(exam.passing_marks),
    },
    student: {
      full_name: paper.full_name,
      registration_no: paper.registration_no,
      email: paper.email,
      seat_number: paper.seat_number,
    },
    paper_id: paper.id,
    submitted_at: paper.submitted_at,
    graded_at: paper.graded_at,
    prev_paper_id: at > 0 ? ids[at - 1] : null,
    next_paper_id: at >= 0 && at < ids.length - 1 ? ids[at + 1] : null,
    questions,
  });
}));

// Save the marks of one paper (a mark for every question). The student sees the total in Results.
router.put('/paper/:paperId/marks', handle(async (req, res) => {
  const ctx = await openPaper(req, res);
  if (!ctx) return;
  const { paper } = ctx;

  const list = req.body.marks;
  if (!Array.isArray(list)) {
    return res.status(400).json({ message: 'Send the marks as a list' });
  }

  const [rows] = await pool.query(
    'SELECT id, marks FROM student_paper_questions WHERE paper_id = ?',
    [paper.id]
  );
  const max = new Map(rows.map((r) => [r.id, Number(r.marks)]));
  if (list.length !== max.size) {
    return res.status(400).json({ message: 'Enter marks for every question (use 0 for a wrong or empty answer)' });
  }

  const seen = new Set();
  let total = 0;
  for (const item of list) {
    const id = Number(item.pq_id);
    if (!max.has(id) || seen.has(id)) {
      return res.status(400).json({ message: 'One of the marks does not belong to this paper' });
    }
    if (item.marks_awarded === null || item.marks_awarded === undefined || item.marks_awarded === '') {
      return res.status(400).json({ message: 'Enter marks for every question (use 0 for a wrong or empty answer)' });
    }
    const value = Number(item.marks_awarded);
    if (Number.isNaN(value) || value < 0 || value > max.get(id)) {
      return res.status(400).json({ message: `Marks must be between 0 and the question's marks (${max.get(id)})` });
    }
    if ((value * 4) % 1 !== 0) {
      return res.status(400).json({ message: 'Marks can be given in steps of 0.25' });
    }
    seen.add(id);
    total += value;
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const item of list) {
      await conn.query(
        'UPDATE student_paper_questions SET marks_awarded = ? WHERE id = ? AND paper_id = ?',
        [Number(item.marks_awarded), Number(item.pq_id), paper.id]
      );
    }
    await conn.query('UPDATE student_papers SET graded_at = ? WHERE id = ?', [new Date(), paper.id]);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  res.json({ message: 'Marks saved', marks_obtained: total });
}));

module.exports = router;