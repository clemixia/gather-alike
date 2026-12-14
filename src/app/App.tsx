import { BrowserRouter, Route, Routes } from 'react-router-dom';
import LandingPage from '../pages/landing/LandingPage';
import LoginPage from '../pages/auth/LoginPage';
import AuthCallbackPage from '../pages/auth/AuthCallbackPage';
import HomeRoute from './HomeRoute';
import CoupleSetupPage from '../pages/couple/CoupleSetupPage';
import InvitePartnerPage from '../pages/couple/InvitePartnerPage';
import JoinCouplePage from '../pages/couple/JoinCouplePage';
import ReleaseNotesPage from '../pages/releases/ReleaseNotesPage';
import NotFoundPage from '../pages/NotFoundPage';
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage';
import ResetPasswordPage from '../pages/auth/ResetPasswordPage';
import AdminPage from '../pages/admin/AdminPage';
import { ADMIN_PATH, AUTH_CALLBACK_PATH, FORGOT_PASSWORD_PATH, RELEASE_NOTES_PATH, RESET_PASSWORD_PATH } from './paths';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path={FORGOT_PASSWORD_PATH} element={<ForgotPasswordPage />} />
        <Route path={RESET_PASSWORD_PATH} element={<ResetPasswordPage />} />
        <Route path={`${RELEASE_NOTES_PATH}/:version?`} element={<ReleaseNotesPage />} />
        <Route path={AUTH_CALLBACK_PATH} element={<AuthCallbackPage />} />
        <Route path={ADMIN_PATH} element={<AdminPage />} />
        
        {/* Couple Onboarding */}
        <Route path="/couple/setup" element={<CoupleSetupPage />} />
        <Route path="/couple/invite" element={<InvitePartnerPage />} />
        <Route path="/couple/join" element={<JoinCouplePage />} />
        
        {/* Main App */}
        <Route path="/home" element={<HomeRoute />} />
        
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
