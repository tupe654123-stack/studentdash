// All screens of the app and their addresses. Addresses use "#" (HashRouter) so a refresh
// works on GitHub Pages. To add a screen: create a folder in src/features/ and add a Route here.
import { Navigate, Route, Routes } from 'react-router'
import { AdminScreen } from '../features/admin/AdminScreen'
import { ChangesScreen } from '../features/changes/ChangesScreen'
import { CourseDetailScreen } from '../features/courses/CourseDetailScreen'
import { CoursesScreen } from '../features/courses/CoursesScreen'
import { TimetableScreen } from '../features/courses/TimetableScreen'
import { ExamsScreen } from '../features/exams/ExamsScreen'
import { SettingsScreen } from '../features/settings/SettingsScreen'
import { TasksScreen } from '../features/tasks/TasksScreen'
import { TodayScreen } from '../features/today/TodayScreen'

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<TodayScreen />} />
      <Route path="/courses" element={<CoursesScreen />} />
      <Route path="/courses/:id" element={<CourseDetailScreen />} />
      <Route path="/timetable" element={<TimetableScreen />} />
      <Route path="/changes" element={<ChangesScreen />} />
      <Route path="/tasks" element={<TasksScreen />} />
      <Route path="/exams" element={<ExamsScreen />} />
      <Route path="/settings" element={<SettingsScreen />} />
      <Route path="/admin" element={<AdminScreen />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
