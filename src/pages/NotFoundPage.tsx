import { useEffect } from 'react';
import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  useEffect(() => {
    const title = document.title;
    document.title = 'Page not found | Our Tiny Home';
    return () => { document.title = title; };
  }, []);

  return (
    <main className="page">
      <section className="card stack">
        <h1>Page not found</h1>
        <p>Check the address or head back to Our Tiny Home.</p>
        <Link className="button" to="/">Back to homepage</Link>
      </section>
    </main>
  );
}
