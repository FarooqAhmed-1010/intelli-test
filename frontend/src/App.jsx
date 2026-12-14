import { Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import AdminDashboard from './pages/AdminDashboard';
import ProtectedRoute from './components/ProtectedRoute';
import TeacherLayout from './components/TeacherLayout';
import StudentLayout from './components/StudentLayout';
import TeacherHome from './pages/teacher/TeacherHome';
import MyExams from './pages/teacher/MyExams';
import ExamForm from './pages/teacher/ExamForm';
import SelectQuestions from './pages/teacher/SelectQuestions';
import Submissions from './pages/teacher/Submissions';
import MarkPaper from './pages/teacher/MarkPaper';
import QuestionBank from './pages/teacher/QuestionBank';
import QuestionForm from './pages/teacher/QuestionForm';
import ComingSoon from './pages/teacher/ComingSoon';
import StudentHome from './pages/student/StudentHome';
import StudentProfile from './pages/student/StudentProfile';
import StudentExams from './pages/student/StudentExams';
import TakeExam from './pages/student/TakeExam';

function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password/:token" element={<ResetPassword />} />

      <Route
        path="/student"
        element={<ProtectedRoute role="student"><StudentLayout /></ProtectedRoute>}
      >
        <Route index element={<StudentHome />} />
        <Route path="exams" element={<StudentExams />} />
        <Route path="exams/:id/take" element={<TakeExam />} />
        <Route path="profile" element={<StudentProfile />} />
        <Route path=":section" element={<ComingSoon />} />
      </Route>

      <Route
        path="/teacher"
        element={<ProtectedRoute role="teacher"><TeacherLayout /></ProtectedRoute>}
      >
        <Route index element={<TeacherHome />} />
        <Route path="exams" element={<MyExams />} />
        <Route path="create-exam" element={<ExamForm key="new" />} />
        <Route path="exams/:id/edit" element={<ExamForm key="edit" />} />
        <Route path="exams/:id/questions" element={<SelectQuestions />} />
        <Route path="exams/:id/submissions" element={<Submissions />} />
        <Route path="exams/:id/submissions/:paperId" element={<MarkPaper />} />
        <Route path="question-bank" element={<QuestionBank />} />
        <Route path="question-bank/new" element={<QuestionForm key="new" />} />
        <Route path="question-bank/:id/edit" element={<QuestionForm key="edit" />} />
        <Route path=":section" element={<ComingSoon />} />
      </Route>

      <Route
        path="/admin"
        element={<ProtectedRoute role="admin"><AdminDashboard /></ProtectedRoute>}
      />
    </Routes>
  );
}

export default App;