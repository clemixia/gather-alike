import { Component, lazy, Suspense, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

const HomePage = lazy(() => import('../pages/home/HomePage'));

class HomeLoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <main className="page">
        <section className="card stack">
          <h1>Your home couldn’t load</h1>
          <p>Check your connection and try again.</p>
          <button className="button" type="button" onClick={() => window.location.reload()}>Try again</button>
          <Link to="/">Back to homepage</Link>
        </section>
      </main>
    );
  }
}

export default function HomeRoute() {
  return (
    <HomeLoadBoundary>
      <Suspense fallback={<main className="page"><p role="status">Preparing your home…</p></main>}>
        <HomePage />
      </Suspense>
    </HomeLoadBoundary>
  );
}
