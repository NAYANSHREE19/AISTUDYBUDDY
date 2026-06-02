import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import './index.css';
import AuthPage      from './pages/AuthPage';
import Dashboard     from './pages/Dashboard';
import ChatPage      from './pages/ChatPage';
import ExplainPage   from './pages/ExplainPage';
import QuizPage      from './pages/QuizPage';
import MoodPage      from './pages/MoodPage';
import RevisionPage  from './pages/RevisionPage';
import ProtectedRoute from './components/ProtectedRoute';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/auth" element={<AuthPage />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard"       element={<Dashboard />} />
          <Route path="/chat/:pdfId"     element={<ChatPage />} />
          <Route path="/explain/:pdfId"  element={<ExplainPage />} />
          <Route path="/quiz/:pdfId"     element={<QuizPage />} />
          <Route path="/mood/:pdfId"     element={<MoodPage />} />
          <Route path="/revise/:pdfId"   element={<RevisionPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/auth" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
