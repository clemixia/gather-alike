import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import '../../styles/landing.css';

interface Props {
  signedIn: boolean;
  loading: boolean;
  children?: ReactNode;
}

export default function SiteHeader({ signedIn, loading, children }: Props) {
  return (
    <header className="landing-nav">
      <div className="landing-nav__inner">
        <Link className="landing-brand" to="/">
          <img className="landing-brand__logo" src="/assets/logo/logo.png" alt="" width={34} height={34} />
          Our Tiny Home
        </Link>
        {children}
        <div className={`landing-nav__cta${children ? '' : ' landing-nav__cta--end'}`}>
          {loading ? (
            <span className="muted">Checking…</span>
          ) : signedIn ? (
            <Link className="button small" to="/home">Enter our home</Link>
          ) : (
            <>
              <Link className="button secondary small" to="/login">Log in</Link>
              <Link className="button small" to="/login?mode=signup">Sign up</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
