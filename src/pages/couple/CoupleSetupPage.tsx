import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../features/auth/hooks/useAuth';
import { useCouple } from '../../features/couple/hooks/useCouple';
import Icon from '../../ui/Icon';
import HomeOnboarding, { HomeSetupError, HomeSetupLoading } from './HomeOnboarding';

export default function CoupleSetupPage() {
  const navigate = useNavigate();
  const { userId, loading: authLoading } = useAuth();
  const { couple, loading, loadError, createCouple, error, refetch } = useCouple(userId);
  const [creating, setCreating] = useState(false);

  if (authLoading || loading) return <HomeSetupLoading message="Checking your home…" />;
  if (!userId) return <Navigate to="/login" replace />;
  if (loadError) return <HomeSetupError message={loadError} onRetry={() => void refetch()} />;
  if (couple) return <Navigate to="/home" replace />;

  async function handleCreate() {
    if (creating) return;
    setCreating(true);
    try {
      const result = await createCouple('Our Tiny Home');
      if (result) navigate('/couple/invite', { replace: true, state: result });
    } finally {
      setCreating(false);
    }
  }

  return (
    <HomeOnboarding title="Let’s build our home" description="A private place for you and your partner.">
      <div className="onboarding__actions">
        {error && <p className="onboarding__error" role="alert">{error}</p>}
        <button className="onboarding__choice onboarding__choice--primary" type="button" onClick={() => void handleCreate()} disabled={creating} aria-busy={creating}>
          <span className="onboarding__choice-icon"><Icon name="home" size={21} /></span>
          <span>
            <strong>{creating ? 'Creating your home…' : 'Create Our Home'}</strong>
            <small>Get a code to invite your partner.</small>
          </span>
          <Icon name="arrowRight" size={17} />
        </button>

        <button className="onboarding__choice" type="button" onClick={() => navigate('/couple/join')} disabled={creating}>
          <span className="onboarding__choice-icon"><Icon name="key" size={21} /></span>
          <span>
            <strong>Join Our Home</strong>
            <small>Use the code your partner shared.</small>
          </span>
          <Icon name="arrowRight" size={17} />
        </button>
      </div>
    </HomeOnboarding>
  );
}
