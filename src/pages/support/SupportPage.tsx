import { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { FORGOT_PASSWORD_PATH, HELP_PATH, REPORT_PROBLEM_PATH } from '../../app/paths';
import { useAuth } from '../../features/auth/hooks/useAuth';
import SupportForm from '../../features/support/SupportForm';
import type { SupportKind } from '../../features/support/support';
import SiteHeader from '../landing/SiteHeader';

const HELP_TOPICS = [
  {
    question: 'How do I get back into my account?',
    answer: <>If you signed up with Google, choose the same Google account when you log in. If you use a password, <Link to={FORGOT_PASSWORD_PATH}>request a reset link</Link> and check the inbox for your sign-in email.</>,
  },
  {
    question: 'What if my partner’s invite code expired?',
    answer: 'The person who created the home can generate a fresh code from the invitation screen. A code expires after seven days and can only be used once.',
  },
  {
    question: 'Why can’t my partner hear or see me?',
    answer: 'Check your microphone and camera permissions, then check their controls in the home. Automatic calls start when both of you are in the same room or near each other in the shared outdoor space.',
  },
  {
    question: 'How do I move on a phone or computer?',
    answer: 'On a computer, use WASD or the arrow keys and hold Shift to run. On a touch device, use the steering wheel. Double-tap a direction and keep your finger on the wheel to run.',
  },
];

const PAGE_COPY = {
  feedback: { title: 'Share feedback', description: 'Tell us what’s working and what you’d like us to improve.', formLabel: 'Feedback form' },
  help: { title: 'Help', description: 'Find an answer or contact us for help with your home.', formLabel: 'Contact support' },
  report: { title: 'Report a problem', description: 'Tell us what went wrong so we can look into it.', formLabel: 'Problem report form' },
};

export default function SupportPage({ kind }: { kind: SupportKind }) {
  const { session, loading } = useAuth();
  const help = kind === 'help';
  const { title, description, formLabel } = PAGE_COPY[kind];
  const heading = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    heading.current?.focus({ preventScroll: true });
  }, [kind]);

  return (
    <div className="landing support-page">
      <SiteHeader signedIn={Boolean(session)} loading={loading} />
      <main className="landing-shell support-page__main">
        <div className="support-page__heading stack">
          <Link to="/">Back to Our Tiny Home</Link>
          <h1 ref={heading} tabIndex={-1}>{title}</h1>
          <p className="muted">{description}</p>
        </div>
        <div className={help ? 'support-page__grid' : 'support-page__form'}>
          {help && (
            <section className="support-surface stack" aria-labelledby="help-topics-title">
              <h2 id="help-topics-title">Common questions</h2>
              {HELP_TOPICS.map(({ question, answer }) => (
                <details className="support-topic" key={question}>
                  <summary>{question}</summary>
                  <p className="muted">{answer}</p>
                </details>
              ))}
              <Link to={REPORT_PROBLEM_PATH}>Report a problem</Link>
            </section>
          )}
          <section className="support-surface stack" aria-label={formLabel}>
            {help && <h2>Contact support</h2>}
            <SupportForm kind={kind} />
            {kind === 'report' && <Link to={HELP_PATH}>Visit Help</Link>}
          </section>
        </div>
      </main>
    </div>
  );
}
