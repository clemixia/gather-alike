import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../features/auth/hooks/useAuth';
import { useCouple } from '../../features/couple/hooks/useCouple';
import Icon from '../../ui/Icon';
import HomeOnboarding, { HomeSetupError, HomeSetupLoading } from './HomeOnboarding';

export default function InvitePartnerPage() {
  const { state } = useLocation();
  const { userId, loading: authLoading } = useAuth();
  const { couple, inviteCode, createInvite, loading, loadError, inviteError, refetch } = useCouple(userId, true);
  const [creationError, setCreationError] = useState<string | null>(
    () => typeof state?.invitationError === 'string' ? state.invitationError : null
  );
  const [copyStatus, setCopyStatus] = useState('');
  const [generating, setGenerating] = useState(false);

  if (authLoading || loading) return <HomeSetupLoading message="Getting your invitation ready…" />;
  if (!userId) return <Navigate to="/login" replace />;
  if (loadError) return <HomeSetupError message={loadError} onRetry={() => void refetch()} />;
  if (!couple) return <Navigate to="/couple/setup" replace />;

  const code = inviteCode?.toUpperCase();
  const issue = inviteError ?? (!code ? creationError : null);

  async function handleGenerate() {
    if (generating) return;
    setGenerating(true);
    setCopyStatus('');
    setCreationError(null);
    try {
      await createInvite();
    } finally {
      setGenerating(false);
    }
  }

  async function handleCopy() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopyStatus('Code copied');
    } catch {
      setCopyStatus('Select the code to copy it manually.');
    }
  }

  return (
    <HomeOnboarding
      title="Invite your partner"
      description={couple.partner_id ? 'Your partner has already joined your home.' : 'Share this code so your partner can join the same home.'}
    >
      <div className="onboarding__actions">
        {!couple.partner_id && (
          <>
            {code ? (
              <div className="onboarding__code">
                <span>Invitation code</span>
                <code>{code}</code>
                <button type="button" className="onboarding__button onboarding__button--secondary" onClick={() => void handleCopy()} disabled={generating}>
                  <Icon name={copyStatus === 'Code copied' ? 'check' : 'copy'} size={17} />
                  {copyStatus === 'Code copied' ? 'Copied' : 'Copy Code'}
                </button>
              </div>
            ) : (
              <p className="onboarding__hint">Generate a code to invite your partner.</p>
            )}
            {copyStatus && <p className="onboarding__hint" role="status">{copyStatus}</p>}
            {issue && <p className="onboarding__error" role="alert">{issue}</p>}
            <button className="onboarding__back" type="button" onClick={() => void handleGenerate()} disabled={generating} aria-busy={generating}>
              <Icon name="rotate" size={16} />
              {generating ? 'Generating code…' : code ? 'Generate new code' : 'Generate invitation code'}
            </button>
          </>
        )}
        <Link className="onboarding__button" to="/home" replace>
          Continue to Home <Icon name="arrowRight" size={18} />
        </Link>
      </div>
    </HomeOnboarding>
  );
}
