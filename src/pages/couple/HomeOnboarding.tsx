import { useId, type ReactNode } from 'react';
import Icon from '../../ui/Icon';
import VersionMark from '../../ui/VersionMark';
import '../../styles/onboarding.css';

interface Props {
  title: string;
  description?: string;
  children: ReactNode;
}

export default function HomeOnboarding({ title, description, children }: Props) {
  const titleId = useId();

  return (
    <main className="onboarding">
      <section className="onboarding__shell" aria-labelledby={titleId}>
        <div className="onboarding__art" aria-hidden="true">
          <div className="onboarding__room">
            <img className="onboarding__shelf" src="/assets/furniture/bookshelf/south.png" alt="" />
            <img className="onboarding__sofa" src="/assets/furniture/sofa/south.png" alt="" />
            <img className="onboarding__girl" src="/assets/characters/girl/Idle/rotations/east.png" alt="" />
            <img className="onboarding__boy" src="/assets/characters/boy/Idle/rotations/west.png" alt="" />
            <span className="onboarding__room-heart"><Icon name="heart" size={21} filled /></span>
          </div>
        </div>
        <div className="onboarding__content">
          <div className="onboarding__brand">
            <img src="/assets/logo/logo.png" alt="" width={38} height={38} />
            <span>Our Tiny Home</span>
          </div>
          <header className="onboarding__heading">
            <h1 id={titleId}>{title}</h1>
            {description && <p>{description}</p>}
          </header>
          {children}
          <footer><VersionMark /></footer>
        </div>
      </section>
    </main>
  );
}

export function HomeSetupLoading({ message }: { message: string }) {
  return (
    <HomeOnboarding title={message}>
      <div className="onboarding__track" role="progressbar" aria-label={message} />
    </HomeOnboarding>
  );
}

export function HomeSetupError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <HomeOnboarding title="Couldn’t load your home">
      <div className="onboarding__actions">
        <p className="onboarding__error" role="alert">{message}</p>
        <button className="onboarding__button" type="button" onClick={onRetry}>Try again</button>
      </div>
    </HomeOnboarding>
  );
}
