import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ADMIN_PATH } from '../../app/paths';
import ThemeSwitch from '../../ui/ThemeSwitch';
import AuthLink from './AuthLink';
import '../../styles/landing.css';

interface Props {
  adminSignedIn: boolean;
  signedIn: boolean;
  loading: boolean;
  children?: ReactNode;
}

export default function SiteHeader({ adminSignedIn, signedIn, loading, children }: Props) {
  return (
    <header className="landing-nav">
      <div className="landing-nav__inner">
        <Link className="landing-brand" to="/">
          <img className="landing-brand__logo" src="/assets/logo/logo.png" alt="" width={34} height={34} />
          Our Tiny Home
        </Link>
        {children}
        <div className={`landing-nav__cta${children ? '' : ' landing-nav__cta--end'}`}>
          <ThemeSwitch />
          {loading ? (
            <span className="muted">Checking…</span>
          ) : adminSignedIn ? (
            <Link className="button small" to={ADMIN_PATH}>Enter dashboard</Link>
          ) : signedIn ? (
            <Link className="button small" to="/home">Enter our home</Link>
          ) : (
            <>
              <AuthLink className="button secondary small">Log in</AuthLink>
              <AuthLink className="button small" signup>Sign up</AuthLink>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
