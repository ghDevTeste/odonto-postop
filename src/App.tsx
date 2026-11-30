import { Navigate, Route, Routes } from 'react-router'
import { GuestOnly, PatientArea, RequireRole, SurgeonArea } from './components/Areas'
import CarePage from './pages/CarePage'
import CheckInPage from './pages/CheckInPage'
import DentistPage from './pages/DentistPage'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import MedicationsPage from './pages/MedicationsPage'
import PatientDetailPage from './pages/PatientDetailPage'
import PatientFormPage from './pages/PatientFormPage'
import PhotosPage from './pages/PhotosPage'
import ReceivePage from './pages/ReceivePage'
import RegisterPage from './pages/RegisterPage'

export default function App() {
  return (
    <Routes>
      {/* Acesso */}
      <Route path="entrar" element={<GuestOnly><LoginPage /></GuestOnly>} />
      <Route path="receber" element={<ReceivePage />} />
      <Route path="cadastro" element={<GuestOnly><RegisterPage /></GuestOnly>} />

      {/* Conta de paciente */}
      <Route element={<RequireRole role="paciente"><PatientArea /></RequireRole>}>
        <Route index element={<HomePage />} />
        <Route path="checkin" element={<CheckInPage />} />
        <Route path="cuidados" element={<CarePage />} />
        <Route path="fotos" element={<PhotosPage />} />
        <Route path="remedios" element={<MedicationsPage />} />
      </Route>

      {/* Conta de cirurgião */}
      <Route path="dentista" element={<RequireRole role="cirurgiao"><SurgeonArea /></RequireRole>}>
        <Route index element={<DentistPage />} />
        <Route path="novo" element={<PatientFormPage />} />
        <Route path="paciente/:id" element={<PatientDetailPage />} />
        <Route path="paciente/:id/editar" element={<PatientFormPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
