import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { HELP_PATH, RELEASE_NOTES_PATH, REPORT_PROBLEM_PATH } from '../../app/paths';
import SupportForm from '../../features/support/SupportForm';
import { useAuth } from '../../features/auth/hooks/useAuth';
import { isSupabaseConfigured } from '../../lib/env';
import Icon, { type IconName } from '../../ui/Icon';
import Reveal from '../../ui/Reveal';
import VersionMark from '../../ui/VersionMark';
import WalkingSprite from '../../ui/WalkingSprite';
import AuthLink from './AuthLink';
import DownloadAppButton from './DownloadAppButton';
import HousePreview from './HousePreview';
import SiteHeader from './SiteHeader';

interface Feature {
  id: string;
  icon: IconName;
  tab: string;
  hint: string;
  title: string;
  body: string;
  points: string[];
  art: ReactNode;
}

const FEATURES: Feature[] = [
  {
    id: 'proximity',
    icon: 'video',
    tab: 'Talk by walking closer',
    hint: 'Calls open on their own',
    title: 'Your call starts when you stand close',
    body:
      'No links, no ringing, no "can you hear me?". Meet in the same room or walk close to each other outside and the call opens automatically. Leave the room or move apart outside to end it.',
    points: [
      'Connects automatically inside the same room',
      'Mute your mic or hide your camera whenever you like',
      'A little speaker icon shows who is talking',
    ],
    art: (
      <>
        <WalkingSprite look="girl" direction="east" height={104} />
        <Icon name="heart" size={30} filled className="art-heart" />
        <WalkingSprite look="boy" direction="west" height={104} />
      </>
    ),
  },
  {
    id: 'chat',
    icon: 'message',
    tab: 'Leave notes any time',
    hint: 'They read it when they get home',
    title: 'Notes that wait by the door',
    body:
      'Different schedules, different time zones, it does not matter. Type a message and it stays in your home, with a small badge on the chat button so they know something is waiting.',
    points: [
      'Messages arrive live when you are both online',
      'An unread count sits on the chat button',
      'Your whole history stays in your home',
    ],
    art: (
      <div className="chat-mock">
        <div className="chat-bubble chat-bubble--them">home late tonight, don't wait up 🌙</div>
        <div className="chat-bubble chat-bubble--me">left the lamp on for you 💡</div>
        <div className="chat-bubble chat-bubble--them">you're the best</div>
      </div>
    ),
  },
  {
    id: 'decorate',
    icon: 'sofa',
    tab: 'Decorate it together',
    hint: 'Drag, spin, rearrange',
    title: 'Build the place the way you both like it',
    body:
      'Open the catalog and drop in a bed, a sofa, a bookshelf. Drag it where you want and spin it around. Whatever you move shows up on their screen straight away, so you can argue about the sofa in real time.',
    points: [
      'Eight pieces of furniture across six rooms',
      'Drag to move, rotate, or remove anything',
      'Sit on chairs and sofas, lie on the bed',
    ],
    art: (
      <>
        <img src="/assets/furniture/sofa/south.png" height={62} alt="" aria-hidden="true" />
        <img src="/assets/furniture/table/south.png" height={52} alt="" aria-hidden="true" />
        <img src="/assets/furniture/bookshelf/south.png" height={58} alt="" aria-hidden="true" />
        <img src="/assets/furniture/bed/south.png" height={76} alt="" aria-hidden="true" />
      </>
    ),
  },
  {
    id: 'avatar',
    icon: 'sparkles',
    tab: 'Look like the two of you',
    hint: 'Pick a character and a name',
    title: 'A little version of you, walking around',
    body:
      'Choose your character and the name that floats above your head. Change it whenever you feel like it and your partner sees the new you immediately, no refresh needed.',
    points: [
      'Walk in all four directions with animated sprites',
      'Your name follows you around the house',
      'Wave or send an emoji that pops over your head',
    ],
    art: (
      <>
        <img
          src="/assets/characters/girl/Idle/rotations/south.png"
          height={92}
          alt=""
          aria-hidden="true"
        />
        <img
          src="/assets/characters/girl/Idle/rotations/east.png"
          height={92}
          alt=""
          aria-hidden="true"
        />
        <img
          src="/assets/characters/boy/Idle/rotations/west.png"
          height={92}
          alt=""
          aria-hidden="true"
        />
        <img
          src="/assets/characters/boy/Idle/rotations/south.png"
          height={92}
          alt=""
          aria-hidden="true"
        />
      </>
    ),
  },
];

const STEPS = [
  {
    icon: 'home',
    title: 'Make your home',
    body: 'Sign up with your email and give the place a name. A cozy house with six rooms is waiting.',
  },
  {
    icon: 'key',
    title: 'Invite your partner',
    body: 'Share the private code you get. It lasts seven days and works exactly once, for exactly one person.',
  },
  {
    icon: 'sofa',
    title: 'Move in together',
    body: 'Pick your look, arrange the furniture, and start living in it. Nobody else can ever walk in.',
  },
] as const;

const FAQ = [
  {
    q: 'Is our home actually private?',
    a: 'Yes. A home holds exactly two people and the database only returns rows that belong to your couple. Nobody else can read your messages, see your rooms, or let themselves in.',
  },
  {
    q: 'Do we both need an account?',
    a: 'One each. One of you creates the home, then sends the invite code to the other. Once you both join, the home is full.',
  },
  {
    q: 'How does the invite code work?',
    a: 'You get a short code that expires after seven days and can only be used a single time. If it lapses, you can generate a fresh one from inside your home.',
  },
  {
    q: 'How do the voice and video calls start?',
    a: 'Meet in the same room or walk close together outside to start a call. Walk out of the shared room or move apart outdoors to end it. Your browser will ask for microphone and camera permission the first time, and calls need a secure (https) connection.',
  },
  {
    q: 'Can we use it on our phones?',
    a: 'You can install it like an app on a phone or a computer. Moving your character uses the arrow keys or WASD, so a keyboard is the best experience for now.',
  },
];

export default function LandingPage() {
  const { session, loading } = useAuth();
  const configured = isSupabaseConfigured();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [activeFeature, setActiveFeature] = useState(FEATURES[0]!.id);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const feedbackHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (feedbackOpen) feedbackHeading.current?.focus();
  }, [feedbackOpen]);

  if (!configured) {
    return (
      <main className="page">
        <section className="card stack-lg">
          <div className="stack">
            <h1>Our Tiny Home</h1>
            <p className="muted">A private cozy 2D world for two people.</p>
          </div>

          <div className="card">
            <h2>Setup needed</h2>
            <p className="muted">
              Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to your{' '}
              <code>.env</code> file, then restart the dev server.
            </p>
          </div>
        </section>
      </main>
    );
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const index = FEATURES.findIndex((f) => f.id === activeFeature);
    let next: number;

    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (index + 1) % FEATURES.length;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft')
      next = (index - 1 + FEATURES.length) % FEATURES.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = FEATURES.length - 1;
    else return;

    event.preventDefault();
    setActiveFeature(FEATURES[next]!.id);
    tabRefs.current[next]?.focus();
  }

  const primaryCta = session ? (
    <Link className="button large accent-glow" to="/home">
      Enter our home
      <Icon name="arrowRight" size={19} />
    </Link>
  ) : (
    <AuthLink className="button large accent-glow" signup>
      Create our home
      <Icon name="arrowRight" size={19} />
    </AuthLink>
  );

  return (
    <div className="landing">
      <SiteHeader signedIn={Boolean(session)} loading={loading}>
        <nav className="landing-nav__links" aria-label="Sections">
          <a href="#how">How it works</a>
          <a href="#features">What's inside</a>
          <a href="#faq">Questions</a>
        </nav>
      </SiteHeader>

      <main>
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="landing-shell landing-hero__grid">
            <div className="landing-hero__copy">
              <VersionMark releaseLabel="See what’s new" />
              <p className="section-kicker">A shared pixel-art home</p>

              <h1 id="landing-title">Come home to <em>each other.</em></h1>

              <p className="lede">
                Decorate a little house together, leave a note for later, or talk when you meet in the same room.
                There’s a place for both of you.
              </p>

              <div className="hero-actions">
                {primaryCta}
                <DownloadAppButton />
              </div>

              <ul className="hero-pills" aria-label="Home features">
                <li><Icon name="lock" size={17} /> Invite-only for two</li>
                <li><Icon name="phone" size={17} /> Proximity voice &amp; video</li>
              </ul>
            </div>

            <figure className="landing-hero__preview">
              <figcaption className="landing-hero__preview-label">
                <Icon name="map" size={17} />
                House preview
              </figcaption>
              <HousePreview />
            </figure>
          </div>
        </section>

        <section className="landing-section landing-section--tint" id="how">
          <div className="landing-shell">
            <Reveal className="section-head">
              <span className="section-kicker">How it works</span>
              <h2>From invite to move-in</h2>
              <p>One of you makes the home. The other joins with a private code.</p>
            </Reveal>

            <ol className="steps">
              {STEPS.map((step, i) => (
                <li key={step.title}>
                  <Reveal delay={i * 110}>
                    <div className="step-card">
                      <div className="step-card__icon"><Icon name={step.icon} size={22} /></div>
                      <h3>{step.title}</h3>
                      <p>{step.body}</p>
                    </div>
                  </Reveal>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="landing-section" id="features">
          <div className="landing-shell">
            <Reveal className="section-head">
              <span className="section-kicker">What's inside</span>
              <h2>Make the space yours</h2>
            </Reveal>

            <Reveal className="feature-layout">
              <div className="feature-tabs" role="tablist" aria-label="Features">
                {FEATURES.map((item, i) => (
                  <button
                    key={item.id}
                    ref={(el) => {
                      tabRefs.current[i] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`tab-${item.id}`}
                    className="feature-tab"
                    aria-selected={item.id === activeFeature}
                    aria-controls={`panel-${item.id}`}
                    tabIndex={item.id === activeFeature ? 0 : -1}
                    onClick={() => setActiveFeature(item.id)}
                    onKeyDown={onTabKeyDown}
                  >
                    <span className="feature-tab__icon">
                      <Icon name={item.icon} size={21} />
                    </span>
                    <span>
                      <span className="feature-tab__title">{item.tab}</span>
                      <span className="feature-tab__hint">{item.hint}</span>
                    </span>
                  </button>
                ))}
              </div>

              {FEATURES.map((feature) => (
                <div
                  className="feature-panel"
                  key={feature.id}
                  role="tabpanel"
                  id={'panel-' + feature.id}
                  aria-labelledby={'tab-' + feature.id}
                  tabIndex={0}
                  hidden={feature.id !== activeFeature}
                >
                  <h3>{feature.title}</h3>
                  <p className="feature-panel__body">{feature.body}</p>
                  <ul className="feature-points">
                    {feature.points.map((point) => (
                      <li key={point}>
                        <Icon name="check" size={17} strokeWidth={2.4} />
                        {point}
                      </li>
                    ))}
                  </ul>
                  {feature.id === activeFeature && <div className="feature-art">{feature.art}</div>}
                </div>
              ))}
            </Reveal>

            <Reveal className="extras" delay={80}>
              <span className="pill">
                <Icon name="presence" size={16} />
                See when they are online or away
              </span>
              <span className="pill">
                <Icon name="hand" size={16} />
                Wave across the room
              </span>
              <span className="pill">
                <Icon name="smile" size={16} />
                Reactions that pop overhead
              </span>
              <span className="pill">
                <Icon name="zoom" size={16} />
                Zoom the whole house in and out
              </span>
            </Reveal>
          </div>
        </section>

        <section className="landing-section landing-section--tint" id="faq">
          <div className="landing-shell landing-faq">
            <Reveal className="section-head">
              <span className="section-kicker">Questions</span>
              <h2>Before you move in</h2>
            </Reveal>

            <Reveal className="faq">
              {FAQ.map((item, i) => {
                const open = openFaq === i;
                return (
                  <div className={`faq-item ${open ? 'is-open' : ''}`} key={item.q}>
                    <button
                      type="button"
                      className="faq-trigger"
                      aria-expanded={open}
                      aria-controls={`faq-answer-${i}`}
                      onClick={() => setOpenFaq(open ? null : i)}
                    >
                      {item.q}
                      <span className="faq-trigger__mark" aria-hidden="true">
                        +
                      </span>
                    </button>

                    <p className="faq-answer" id={'faq-answer-' + i} hidden={!open}>
                      {item.a}
                    </p>
                  </div>
                );
              })}
            </Reveal>
          </div>
        </section>

        <section className="landing-cta">
          <div className="landing-shell">
            <Reveal>
              <div className="cta-card">
                <h2>Make a place for the two of you</h2>


                <div className="hero-actions">
                  {session ? (
                    <Link className="button large" to="/home">
                      Enter our home
                      <Icon name="arrowRight" size={19} />
                    </Link>
                  ) : (
                    <>
                      <AuthLink className="button large" signup>
                        Create our home
                        <Icon name="arrowRight" size={19} />
                      </AuthLink>
                      <AuthLink className="button secondary large">
                        Log in
                      </AuthLink>
                    </>
                  )}
                </div>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-shell landing-footer__inner">
          <Link className="landing-brand" to="/" reloadDocument>
            <img
              className="landing-brand__logo"
              src="/assets/logo/logo.png"
              alt=""
              width={34}
              height={34}
            />
            Our Tiny Home
          </Link>

          <nav className="landing-footer__links" aria-label="Support and releases">
            <button type="button" className="landing-footer__link" aria-expanded={feedbackOpen}
              aria-controls="footer-feedback" onClick={() => setFeedbackOpen((open) => !open)}>
              Feedback
            </button>
            <Link className="landing-footer__link" to={HELP_PATH}>Help</Link>
            <Link className="landing-footer__link" to={REPORT_PROBLEM_PATH}>Report a problem</Link>
            <Link className="landing-footer__link" to={RELEASE_NOTES_PATH}>
              Release notes <Icon name="arrowRight" size={16} />
            </Link>
          </nav>
        </div>
        <div className="landing-shell" id="footer-feedback" hidden={!feedbackOpen}>
          <section className="support-surface landing-footer__feedback stack" aria-labelledby="footer-feedback-title">
            <h2 id="footer-feedback-title" ref={feedbackHeading} tabIndex={-1}>Share feedback</h2>
            <SupportForm kind="feedback" />
          </section>
        </div>
      </footer>
    </div>
  );
}
