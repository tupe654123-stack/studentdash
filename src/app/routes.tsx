// All screens of the app and their addresses. Addresses use "#" (HashRouter) so a refresh
// works on GitHub Pages. To add a screen: create a folder in src/features/ and add a Route here.
import { Navigate, Route, Routes } from 'react-router'
import { CourseDetailScreen } from '../features/courses/CourseDetailScreen'
import { CoursesScreen } from '../features/courses/CoursesScreen'
import { ExamsScreen } from '../features/exams/ExamsScreen'
import { TasksScreen } from '../features/tasks/TasksScreen'
import { TodayScreen } from '../features/today/TodayScreen'

// Temporary: replaced by the real screens in the next tasks.
function Placeholder({ title }: { title: string }) {
  return <h1 style={{ margin: 0, padding: 'var(--header-top) var(--space-screen) 0' }}>{title}</h1>
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<TodayScreen />} />
      <Route path="/courses" element={<CoursesScreen />} />
      <Route path="/courses/:id" element={<CourseDetailScreen />} />
      <Route path="/tasks" element={<TasksScreen />} />
      <Route path="/exams" element={<ExamsScreen />} />
      <Route path="/settings" element={<Placeholder title="הגדרות" />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
