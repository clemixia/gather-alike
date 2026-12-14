import { lazy, Suspense } from 'react';
import { BrowserRouter, Outlet, Route, Routes } from 'react-router-dom';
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
import SupportPage from '../pages/support/SupportPage';
import { ADMIN_LOGIN_PATH, ADMIN_PATH, AUTH_CALLBACK_PATH, FEEDBACK_PATH, FORGOT_PASSWORD_PATH, HELP_PATH, RELEASE_NOTES_PATH, REPORT_PROBLEM_PATH, RESET_PASSWORD_PATH } from './paths';

const AdminPage = lazy(() => import('../pages/admin/AdminPage'));
const AdminLoginPage = lazy(() => import('../pages/admin/AdminLoginPage'));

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
        <Route path={FEEDBACK_PATH} element={<SupportPage key="feedback" kind="feedback" />} />
        <Route path={HELP_PATH} element={<SupportPage key="help" kind="help" />} />
        <Route path={REPORT_PROBLEM_PATH} element={<SupportPage key="report" kind="report" />} />
        <Route path={ADMIN_PATH} element={(
          <Suspense fallback={<main className="page"><p role="status">Loading…</p></main>}>
            <Outlet />
          </Suspense>
        )}>
          <Route index element={<AdminPage />} />
          <Route path={ADMIN_LOGIN_PATH} element={<AdminLoginPage />} />
        </Route>
        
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
