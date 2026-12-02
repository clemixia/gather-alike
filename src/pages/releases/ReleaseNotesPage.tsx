import { useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../features/auth/hooks/useAuth';
import { RELEASE_NOTES_PATH, releases } from '../../lib/releaseNotes';
import Icon from '../../ui/Icon';
import SiteHeader from '../landing/SiteHeader';
import '../../styles/release-notes.css';

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });

function releaseDate(date: string | undefined) {
  if (!date) return null;
  const value = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(value.getTime())
    ? <time dateTime={date}>{dateFormat.format(value)}</time>
    : null;
}

export default function ReleaseNotesPage() {
  const { session, loading } = useAuth();
  const { version } = useParams();
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = releases.filter((item) => terms.every((term) => item.searchableText.includes(term)));
  const release = matches.find((item) => item.version === version) ?? matches[0];

  useEffect(() => {
    const previous = document.title;
    document.title = 'Release notes | Our Tiny Home';
    return () => { document.title = previous; };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const setQuery = (value: string) => setParams(value ? { q: value } : {}, { replace: true });
  const search = params.toString();
  const literalTerms = terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = terms.length
    ? new RegExp(`(${literalTerms.join('|')})`, 'gi')
    : null;
  const highlight = (text: string, active: boolean) => active && pattern
    ? text.split(pattern).map((part, index) => index % 2 ? <mark key={index}>{part}</mark> : part)
    : text;

  return (
    <div className="landing release-notes">
      <SiteHeader signedIn={Boolean(session)} loading={loading} />

      <main className="landing-shell release-notes__main">
        <div className="release-notes__toolbar">
          <Link className="release-notes__back" to="/">
            <Icon name="arrowLeft" size={17} />
            Back to home
          </Link>

          <div className="release-notes__search" role="search">
            <Icon name="search" size={18} />
            <input
              type="search"
              aria-label="Search release notes"
              placeholder="Search release notes"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>

        {release ? (
          <div className="release-notes__layout">
            <nav className="release-notes__history" aria-labelledby="release-history-heading">
              <h2 id="release-history-heading">Release history</h2>
              {terms.length > 0 && (
                <p className="release-notes__results" role="status">
                  {matches.length} {matches.length === 1 ? 'matching release' : 'matching releases'}
                </p>
              )}
              <ul>
                {matches.map((item) => (
                  <li key={item.version}>
                    <Link
                      to={{ pathname: `${RELEASE_NOTES_PATH}/${item.version}`, search }}
                      aria-current={item.version === release.version ? 'page' : undefined}
                    >
                      <span>v{item.version}</span>
                      {releaseDate(item.date)}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            <article className="release-notes__detail" aria-labelledby="release-title">
              <header className="release-notes__hero">
                {releases.map((item) => {
                  const active = item === release;
                  return (
                    <div className="release-notes__hero-content release-notes__version-text" key={item.version} aria-hidden={!active}>
                      <div className="release-notes__hero-line">
                        <span>Release notes</span>
                        {item === releases[0] && <span className="release-notes__latest">Latest</span>}
                      </div>
                      <h1 id={active ? 'release-title' : undefined}>Version {highlight(item.version, active)}</h1>
                      {item.summary && <p className="release-notes__summary">{highlight(item.summary, active)}</p>}
                      <div className="release-notes__meta">
                        {releaseDate(item.date)}
                        {item.changeCount > 0 && (
                          <span>{item.changeCount} {item.changeCount === 1 ? 'change' : 'changes'}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </header>

              <div className="release-notes__changes">
                {releases.map((item) => {
                  const active = item === release;
                  return (
                    <div className="release-notes__version-text" key={item.version} aria-hidden={!active}>
                      {item.sections.length ? item.sections.map(({ title, notes }) => (
                        <section key={title} className="release-notes__section">
                          <h2>{title}</h2>
                          <ul>
                            {notes.map((note, index) => <li key={index}>{highlight(note, active)}</li>)}
                          </ul>
                        </section>
                      )) : <p>No additional notes for this release.</p>}
                    </div>
                  );
                })}
              </div>
            </article>
          </div>
        ) : (
          <div className="release-notes__empty">
            <h1>Release notes</h1>
            <p role="status">{terms.length ? 'No releases match your search.' : 'Release notes will appear here once they’re available.'}</p>
            {terms.length > 0 && <button className="button secondary small" type="button" onClick={() => setQuery('')}>Clear search</button>}
          </div>
        )}
      </main>
    </div>
  );
}
