import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { UserRound, X } from 'lucide-react';

export type SignInCardProps = {
  phase: 'guest' | 'unauthorized' | 'setup';
  configured: boolean;
  /** False when this browser blocks storage. */
  kept: boolean;
  /** Open by itself until somebody closes it. Never inside a lesson. */
  suggest: boolean;
  signingIn: boolean;
  identity?: string;
  accountId?: string;
  issue?: string;
  onSignIn: () => void;
  onSignOut: () => void;
  onRetry: () => void;
  onCopyAccountId?: () => void;
  children?: ReactNode;
};
const closedKey = (phase: string) => `cissp-buddy:sign-in-card:${phase}`;
function closedBefore(phase: string) {
  try {
    return window.localStorage.getItem(closedKey(phase)) === 'closed';
  } catch {
    return false;
  }
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z" />
      <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z" />
    </svg>
  );
}

/** A small button at the top right, with a small card below it. The lessons never wait for it. */
export function SignInCard({
  phase,
  configured,
  kept,
  suggest,
  signingIn,
  identity,
  accountId,
  issue,
  onSignIn,
  onSignOut,
  onRetry,
  onCopyAccountId,
  children,
}: SignInCardProps) {
  const id = useId();
  const [chosen, setChosen] = useState<boolean | null>(null);
  const [closed] = useState(() => closedBefore(phase));
  const button = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLElement>(null);
  const guest = phase === 'guest';
  // Something went wrong, or the account cannot save: say so wherever the learner is.
  const news = signingIn || !!issue || (!guest && !closed);
  const invited = suggest && !closed && !news && chosen === null;
  const open = chosen ?? (news || invited);
  const close = () => {
    setChosen(false);
    try {
      window.localStorage.setItem(closedKey(phase), 'closed');
    } catch {
      // It stays closed until the page is loaded again.
    }
  };
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !(event.target as Element).closest?.('.sign-in')) return;
      setChosen(false);
      button.current?.focus();
    };
    window.addEventListener('keydown', dismiss);
    return () => window.removeEventListener('keydown', dismiss);
  }, [open]);
  // Somebody who scrolls has started. The invitation folds away for this visit.
  useEffect(() => {
    if (!invited) return;
    // Allow the browser to scroll the retry control into view before folding the invitation.
    const foldAfter = configured ? 24 : Math.max(24, card.current?.getBoundingClientRect().bottom ?? 0);
    const fold = () => {
      if (window.scrollY > foldAfter && !document.activeElement?.closest('.sign-in')) setChosen(false);
    };
    window.addEventListener('scroll', fold, { passive: true });
    return () => window.removeEventListener('scroll', fold);
  }, [configured, invited]);
  const where = kept
    ? 'Your answers are saved in this browser only.'
    : 'This browser does not keep your answers.';
  return (
    <div className="sign-in">
      <button
        ref={button}
        type="button"
        className="sign-in-open"
        aria-expanded={open}
        aria-controls={`${id}-card`}
        aria-label={guest ? 'Sign in' : 'Account'}
        onClick={() => (open ? close() : setChosen(true))}
      >
        <UserRound size={18} aria-hidden="true" />
        <span>{guest ? 'Sign in' : 'Account'}</span>
      </button>
      {open && (
        <section ref={card} id={`${id}-card`} className="account-card" aria-labelledby={`${id}-title`}>
          <h2 id={`${id}-title`}>
            {guest ? 'Keep your progress' : 'This account cannot save here yet'}
          </h2>
          <button type="button" className="account-card-close" aria-label="Close" onClick={close}>
            <X size={16} aria-hidden="true" />
          </button>
          {guest ? (
            <p>
              {where}{' '}
              {configured
                ? 'Sign in to continue on any device.'
                : 'Google sign-in is currently unavailable.'}
            </p>
          ) : (
            <p>
              {identity ? <strong>{identity}</strong> : 'Your account'} is signed in, but saving is
              limited to approved accounts. {where} Every lesson stays open.
            </p>
          )}
          {phase === 'setup' && accountId && (
            <p>
              Your setup account ID: <code>{accountId}</code>
              {onCopyAccountId && (
                <button type="button" onClick={onCopyAccountId}>
                  Copy account ID
                </button>
              )}
            </p>
          )}
          {issue && (
            <p className="account-issue" role="alert">
              {issue}
            </p>
          )}
          {children}
          {!guest ? (
            <button type="button" className="account-card-action" onClick={onSignOut}>
              Sign out
            </button>
          ) : configured ? (
            <button
              type="button"
              className="account-card-action"
              onClick={onSignIn}
              disabled={signingIn}
              aria-busy={signingIn}
            >
              <GoogleMark />
              {signingIn ? 'Continue in the Google window…' : 'Sign in with Google'}
            </button>
          ) : (
            <button type="button" className="account-card-action" onClick={onRetry}>
              Try again
            </button>
          )}
        </section>
      )}
    </div>
  );
}

/** After signing in to an account that already has progress. Saved answers cannot be taken back. */
export function CarryOverCard({
  answers,
  onAdd,
  onDiscard,
}: {
  answers: number;
  onAdd: () => void;
  onDiscard: () => void;
}) {
  const id = useId();
  const one = answers === 1;
  return (
    <section className="account-card" aria-labelledby={id}>
      <h2 id={id}>{one ? 'Add the answer from this browser?' : `Add ${answers} answers from this browser?`}</h2>
      <p>
        {one ? 'It was given here before you signed in.' : 'They were given here before you signed in.'}{' '}
        Leave {one ? 'it' : 'them'} out if somebody else used this device.
      </p>
      <div className="account-card-choices">
        <button type="button" className="account-card-action" onClick={onAdd}>
          Add to my account
        </button>
        <button type="button" onClick={onDiscard}>
          {one ? 'Leave it out' : 'Leave them out'}
        </button>
      </div>
    </section>
  );
}
