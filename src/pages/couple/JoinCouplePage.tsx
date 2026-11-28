import { useId, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../features/auth/hooks/useAuth';
import { useCouple } from '../../features/couple/hooks/useCouple';
import Icon from '../../ui/Icon';
import HomeOnboarding, { HomeSetupError, HomeSetupLoading } from './HomeOnboarding';

export default function JoinCouplePage() {
  const navigate = useNavigate();
  const { userId, loading: authLoading } = useAuth();
  const { couple, joinCouple, loading, loadError, error, refetch } = useCouple(userId);
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const codeId = useId();
  const errorId = useId();

  if (authLoading || loading) return <HomeSetupLoading message="Checking your home…" />;
  if (!userId) return <Navigate to="/login" replace />;
  if (loadError) return <HomeSetupError message={loadError} onRetry={() => void refetch()} />;
  if (couple) return <Navigate to="/home" replace />;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!code.trim() || joining) return;

    setJoining(true);
    try {
      if (await joinCouple(code.trim())) navigate('/home', { replace: true });
    } finally {
      setJoining(false);
    }
  }

  return (
    <HomeOnboarding title="Join your home" description="Enter the invitation code your partner copied after creating your home.">
      <form className="onboarding__actions" onSubmit={handleSubmit}>
        <div className="onboarding__field">
          <label htmlFor={codeId}>Invitation code</label>
          <div className="onboarding__input">
            <Icon name="key" size={19} />
            <input
              id={codeId}
              type="text"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="Paste your code"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? errorId : undefined}
              readOnly={joining}
              required
            />
          </div>
        </div>
        {error && <p className="onboarding__error" id={errorId} role="alert">{error}</p>}
        <button className="onboarding__button" type="submit" disabled={joining || !code.trim()} aria-busy={joining}>
          {joining ? 'Joining your home…' : 'Enter Our Home'}
          <Icon name="arrowRight" size={18} />
        </button>
      </form>
      <Link className="onboarding__back" to="/couple/setup">
        <Icon name="arrowLeft" size={17} /> Back to setup
      </Link>
    </HomeOnboarding>
  );
}
