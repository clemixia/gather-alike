import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import LandingPage from '../pages/landing/LandingPage';
import LoginPage from '../pages/auth/LoginPage';
import AuthCallbackPage from '../pages/auth/AuthCallbackPage';
import HomePage from '../pages/home/HomePage';
import CoupleSetupPage from '../pages/couple/CoupleSetupPage';
import InvitePartnerPage from '../pages/couple/InvitePartnerPage';
import JoinCouplePage from '../pages/couple/JoinCouplePage';
import VersionMark from '../ui/VersionMark';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        
        {/* Couple Onboarding */}
        <Route path="/couple/setup" element={<CoupleSetupPage />} />
        <Route path="/couple/invite" element={<InvitePartnerPage />} />
        <Route path="/couple/join" element={<JoinCouplePage />} />
        
        {/* Main App */}
        <Route path="/home" element={<HomePage />} />
        
        <Route path="*" element={<LandingPage />} />
      </Routes>
      <AppVersion />
    </BrowserRouter>
  );
}

function AppVersion() {
  const { pathname } = useLocation();
  return <VersionMark tone={pathname === '/home' ? 'hud' : 'page'} />;
}