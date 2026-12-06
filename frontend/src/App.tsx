import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { Dashboard } from "./pages/Dashboard";
import { Subjects } from "./pages/Subjects";
import { SubjectDetailPage } from "./pages/SubjectDetail";
import { Analyzer } from "./pages/Analyzer";
import { Teacher } from "./pages/Teacher";
import { LabPage } from "./pages/Lab";
import { MindMapsPage } from "./pages/MindMaps";
import { NotesPage } from "./pages/Notes";
import { PlannerPage } from "./pages/Planner";
import { ExamPage } from "./pages/Exam";
import { ExamAttemptPage } from "./pages/ExamAttempt";
import { CanvaPage } from "./pages/Canva";
import { AnalyticsPage } from "./pages/Analytics";
import { SettingsPage } from "./pages/Settings";

export function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/subjects" element={<Subjects />} />
        <Route path="/subjects/:subjectId" element={<SubjectDetailPage />} />
        <Route path="/analyzer" element={<Analyzer />} />
        <Route path="/teacher" element={<Teacher />} />
        <Route path="/teacher/:topicId" element={<Teacher />} />
        <Route path="/lab" element={<LabPage />} />
        <Route path="/lab/:topicId" element={<LabPage />} />
        <Route path="/mindmaps" element={<MindMapsPage />} />
        <Route path="/notes" element={<NotesPage />} />
        <Route path="/planner" element={<PlannerPage />} />
        <Route path="/exam" element={<ExamPage />} />
        <Route path="/exam/:examId" element={<ExamAttemptPage />} />
        <Route path="/canva" element={<CanvaPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
