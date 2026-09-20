import type { CSSProperties, ReactNode } from 'react';
import { useReveal } from '../hooks/useReveal';

interface Props {
  children: ReactNode;
  className?: string;
  /** Stagger in milliseconds, so siblings can arrive one after another. */
  delay?: number;
}

export default function Reveal({ children, className = '', delay = 0 }: Props) {
  const { ref, visible } = useReveal<HTMLDivElement>();
  const style = { '--reveal-delay': `${delay}ms` } as CSSProperties;

  return (
    <div
      ref={ref}
      className={`reveal ${visible ? 'is-visible' : ''} ${className}`.trim()}
      style={style}
    >
      {children}
    </div>
  );
}
