import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../features/auth/hooks/useAuth';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { isSupabaseConfigured } from '../../lib/env';
import Icon, { type IconName } from '../../ui/Icon';
import MarchingCouple from '../../ui/MarchingCouple';
import Reveal from '../../ui/Reveal';
import VersionMark from '../../ui/VersionMark';
import WalkingSprite from '../../ui/WalkingSprite';
import '../../styles/landing.css';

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
      'No links, no ringing, no "can you hear me?". Walk into the same room and step near each other, and the video call opens after about a second. Wander off and it closes just as quietly.',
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
    title: 'Make your home',
    body: 'Sign up with your email and give the place a name. A cozy house with six rooms is waiting.',
  },
  {
    title: 'Invite your person',
    body: 'Share the private code you get. It lasts seven days and works exactly once, for exactly one person.',
  },
  {
    title: 'Move in together',
    body: 'Pick your look, arrange the furniture, and start living in it. Nobody else can ever walk in.',
  },
];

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
    a: 'Stand in the same room, close to each other, and the call connects after about a second. Step away and it ends on its own. Your browser will ask for microphone and camera permission the first time, and calls need a secure (https) connection.',
  },
  {
    q: 'Can we use it on our phones?',
    a: 'You can install it like an app on a phone or a computer. Moving your character uses the arrow keys or WASD, so a keyboard is the best experience for now.',
  },
];

/** Drifting hearts: left offset in %, icon size in px, and animation timing. */
const HEARTS = [
  { left: 6, size: 18, delay: 0, duration: 11 },
  { left: 22, size: 13, delay: 1.9, duration: 13.5 },
  { left: 38, size: 22, delay: 3.6, duration: 10 },
  { left: 54, size: 15, delay: 5.4, duration: 12.5 },
  { left: 71, size: 19, delay: 7.1, duration: 11.5 },
  { left: 88, size: 14, delay: 8.8, duration: 13 },
];

/** Scattered tufts along the lawn strip, using the same art as the yard. */
const GRASS_TUFTS = [
  { left: 4, bottom: 8, n: 2, size: 11 },
  { left: 13, bottom: 34, n: 5, size: 9 },
  { left: 21, bottom: 6, n: 1, size: 12 },
  { left: 29, bottom: 42, n: 3, size: 9 },
  { left: 37, bottom: 12, n: 6, size: 11 },
  { left: 46, bottom: 30, n: 4, size: 10 },
  { left: 55, bottom: 7, n: 2, size: 12 },
  { left: 63, bottom: 38, n: 1, size: 9 },
  { left: 71, bottom: 10, n: 5, size: 11 },
  { left: 80, bottom: 28, n: 3, size: 10 },
  { left: 88, bottom: 6, n: 6, size: 12 },
  { left: 95, bottom: 36, n: 4, size: 9 },
];

export default function LandingPage() {
  const { session, loading } = useAuth();
  const configured = isSupabaseConfigured();
  const reducedMotion = useReducedMotion();

  const heroRef = useRef<HTMLElement | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [activeFeature, setActiveFeature] = useState(FEATURES[0]!.id);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Drift the hero blobs as the page scrolls.
  useEffect(() => {
    if (reducedMotion) return;

    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        heroRef.current?.style.setProperty('--hero-scroll', String(Math.min(window.scrollY, 700)));
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [reducedMotion]);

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

  const feature = FEATURES.find((f) => f.id === activeFeature) ?? FEATURES[0]!;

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
    <Link className="button large accent-glow" to="/login?mode=signup">
      Create our home
      <Icon name="arrowRight" size={19} />
    </Link>
  );

  return (
    <div className="landing">
      <header className="landing-nav">
        <div className="landing-nav__inner">
          <span className="landing-brand">
            <img
              className="landing-brand__logo"
              src="/assets/logo/logo.png"
              alt=""
              width={34}
              height={34}
            />
            Our Tiny Home
          </span>

          <nav className="landing-nav__links" aria-label="Sections">
            <a href="#how">How it works</a>
            <a href="#features">What's inside</a>
            <a href="#faq">Questions</a>
          </nav>

          <div className="landing-nav__cta">
            {loading ? (
              <span className="muted">Checking…</span>
            ) : session ? (
              <Link className="button small" to="/home">
                Enter our home
              </Link>
            ) : (
              <>
                <Link className="button secondary small" to="/login">
                  Log in
                </Link>
                <Link className="button small" to="/login?mode=signup">
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="landing-hero" ref={heroRef}>
          <span className="hero-blob hero-blob--pink" aria-hidden="true" />
          <span className="hero-blob hero-blob--butter" aria-hidden="true" />

          <div className="floating-hearts" aria-hidden="true">
            {HEARTS.map((heart) => (
              <span
                key={heart.left}
                style={{
                  left: `${heart.left}%`,
                  animationDelay: `${heart.delay}s`,
                  animationDuration: `${heart.duration}s`,
                }}
              >
                <Icon name="heart" size={heart.size} filled />
              </span>
            ))}
          </div>

          <div className="landing-shell landing-hero__grid">
            <div>
              <span className="eyebrow">
                <Icon name="heart" size={15} filled />
                Built for two, and only two
              </span>

              <h1>
                A tiny home,
                <br />
                <em>just for the two of you</em>
              </h1>

              <p className="lede">
                Wander around a cozy little house together. Rearrange the furniture, leave notes on
                the counter, and when you stand close, your voices find each other on their own.
              </p>

              <div className="hero-actions">
                {primaryCta}
                {!session && (
                  <Link className="button secondary large" to="/login">
                    I already have a home
                  </Link>
                )}
              </div>

              <div className="hero-pills">
                <span className="pill">
                  <Icon name="lock" size={16} />
                  Private to your couple
                </span>
                <span className="pill">
                  <Icon name="phone" size={16} />
                  Proximity voice &amp; video
                </span>
                <span className="pill">
                  <Icon name="smartphone" size={16} />
                  Installs like an app
                </span>
              </div>
            </div>

            <Reveal delay={120}>
              <div
                className="hero-room"
                role="img"
                aria-label="A cozy 2D room where two characters walk a lap together past a sofa, a table and a bed"
              >
                <span className="hero-room__lawn" aria-hidden="true">
                  {GRASS_TUFTS.map((tuft) => (
                    <img
                      key={`${tuft.left}-${tuft.n}`}
                      src={`/assets/grass/${tuft.n}.png`}
                      style={{ left: `${tuft.left}%`, bottom: `${tuft.bottom}%` }}
                      height={tuft.size}
                      alt=""
                    />
                  ))}
                </span>
                <span className="hero-room__wall" aria-hidden="true" />

                <img
                  className="hero-room__item"
                  src="/assets/furniture/sofa/south.png"
                  style={{ left: '7%', top: '30%' }}
                  height={44}
                  alt=""
                  aria-hidden="true"
                />
                <img
                  className="hero-room__item"
                  src="/assets/furniture/bookshelf/south.png"
                  style={{ right: '8%', top: '28%' }}
                  height={46}
                  alt=""
                  aria-hidden="true"
                />
                <img
                  className="hero-room__item"
                  src="/assets/furniture/bed/south.png"
                  style={{ right: '5%', bottom: '6%' }}
                  height={62}
                  alt=""
                  aria-hidden="true"
                />
                <img
                  className="hero-room__item"
                  src="/assets/furniture/table/south.png"
                  style={{ left: '8%', bottom: '10%' }}
                  height={38}
                  alt=""
                  aria-hidden="true"
                />

                <MarchingCouple />

                <span className="hero-room__call">
                  <i aria-hidden="true" /> Call connected
                </span>
              </div>
            </Reveal>
          </div>
        </section>

        <section className="landing-section landing-section--tint" id="how">
          <div className="landing-shell">
            <Reveal className="section-head">
              <span className="section-kicker">How it works</span>
              <h2>Three small steps and you are moved in</h2>
              <p>
                It takes about a minute. One of you sets the place up, the other walks in with a
                code.
              </p>
            </Reveal>

            <ol className="steps">
              {STEPS.map((step, i) => (
                <li key={step.title}>
                  <Reveal delay={i * 110}>
                    <div className="step-card">
                      <div className="step-card__num">{i + 1}</div>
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
              <h2>Everything you need to feel a bit closer</h2>
              <p>Pick one and have a look around. Use the arrow keys if you prefer.</p>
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

              <div
                className="feature-panel"
                key={feature.id}
                role="tabpanel"
                id={`panel-${feature.id}`}
                aria-labelledby={`tab-${feature.id}`}
                tabIndex={0}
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

                <div className="feature-art">{feature.art}</div>
              </div>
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
          <div className="landing-shell">
            <Reveal className="section-head">
              <span className="section-kicker">Questions</span>
              <h2>The things people ask first</h2>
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

                    {open && (
                      <p className="faq-answer" id={`faq-answer-${i}`}>
                        {item.a}
                      </p>
                    )}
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
                <div className="floating-hearts" aria-hidden="true">
                  {HEARTS.slice(0, 4).map((heart, i) => (
                    <span
                      key={heart.left}
                      style={{ left: `${14 + i * 24}%`, animationDelay: `${i * 2.2}s` }}
                    >
                      <Icon name="heart" size={heart.size + 4} filled />
                    </span>
                  ))}
                </div>

                <h2>Your home is one click away</h2>
                <p>
                  Set it up tonight, send them the code, and have somewhere to meet tomorrow.
                </p>

                <div className="hero-actions">
                  {session ? (
                    <Link className="button secondary large" to="/home">
                      Enter our home
                      <Icon name="arrowRight" size={19} />
                    </Link>
                  ) : (
                    <>
                      <Link className="button secondary large" to="/login?mode=signup">
                        Create our home
                        <Icon name="arrowRight" size={19} />
                      </Link>
                      <Link className="button secondary large" to="/login">
                        Log in
                      </Link>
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
          <span className="landing-brand">
            <img
              className="landing-brand__logo"
              src="/assets/logo/logo.png"
              alt=""
              width={34}
              height={34}
            />
            Our Tiny Home
          </span>

          <nav aria-label="Footer">
            <a href="#how">How it works</a>
            <a href="#features">What's inside</a>
            <a href="#faq">Questions</a>
            <Link to="/login">Log in</Link>
          </nav>

          <small className="footer-sign">
            Made for two
            <Icon name="heart" size={14} filled />
          </small>
          <VersionMark />
        </div>
      </footer>
    </div>
  );
}
