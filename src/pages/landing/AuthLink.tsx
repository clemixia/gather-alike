import type { MouseEvent, ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface Props {
  children: ReactNode;
  className?: string;
  signup?: boolean;
}

function stopPageScroll(event: MouseEvent<HTMLAnchorElement>) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

  // Cancel an active section scroll before the login page takes over the viewport.
  window.scrollTo({ top: window.scrollY, left: window.scrollX, behavior: 'instant' });
}

export default function AuthLink({ children, className, signup }: Props) {
  return (
    <Link className={className} to={signup ? '/login?mode=signup' : '/login'} onClick={stopPageScroll}>
      {children}
    </Link>
  );
}
