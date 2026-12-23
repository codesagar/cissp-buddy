import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import type { User } from 'firebase/auth';
import { getFirebaseRuntime } from './firebase';
import type { FirebaseRuntime } from './firebase';
import type { LearningDataset } from './hooks';
import { AccountControls } from '../../components/account-controls';
import { CarryOverCard, SignInCard } from '../../components/sign-in-card';
import '../../components/account-controls.css';

export type AccountState = {
  phase: 'checking' | 'guest' | 'owner' | 'unauthorized' | 'setup';
  runtime: FirebaseRuntime | null;
  user: User | null;
  configured: boolean;
  generation: number;
  issue: string;
  signInPending: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  setPending: (dataset: string, pending: boolean) => void;
  retryAccount: () => void;
};
const AccountContext = createContext<AccountState | null>(null);
const errorText = (error: unknown) =>
  error instanceof Error
    ? error.message
    : 'Account access is unavailable. Your browser progress is untouched.';
/** What to say when Google's window did not finish. Closing it is a choice, not a problem. */
export function signInIssue(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return '';
  if (code === 'auth/popup-blocked')
    return 'Your browser blocked the Google window. Allow pop-ups for this site, then try again.';
  if (code === 'auth/network-request-failed')
    return 'Google could not be reached. Check your connection, then try again.';
  return 'Sign-in did not finish. Try again in a moment.';
}
/**
 * Firebase keeps a signed-in learner in this browser under this name. Without one, the lessons
 * open at once: they never wait for Google, which a network or an ad blocker may hold back.
 */
function accountInBrowser(): boolean {
  try {
    return Object.keys(window.localStorage).some((key) => key.startsWith('firebase:authUser:'));
  } catch {
    return false;
  }
}
export function AccountProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<AccountState['phase']>(() =>
    accountInBrowser() ? 'checking' : 'guest',
  );
  const [runtime, setRuntime] = useState<FirebaseRuntime | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [generation, setGeneration] = useState(0);
  const [issue, setIssue] = useState('');
  const [signInPending, setSignInPending] = useState(false);
  const signingIn = useRef(false);
  const [reload, setReload] = useState(0);
  const pending = useRef<Record<string, boolean>>({});
  const currentUid = useRef<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    const failed = () => {
      if (cancelled) return;
      setUnavailable(true);
      if (accountInBrowser())
        setIssue(
          'Your account could not be opened. What you saved there is safe. Check your connection, then try again.',
        );
      setPhase('guest');
    };
    getFirebaseRuntime()
      .then(async (next) => {
        if (cancelled) return;
        setRuntime(next);
        if (!next) {
          setUnavailable(true);
          setPhase('guest');
          return;
        }
        const { onAuthStateChanged } = await import('firebase/auth');
        if (cancelled) return;
        unsubscribe = onAuthStateChanged(
          next.auth,
          (nextUser) => {
            if (cancelled) return;
            const previous = currentUid.current;
            const uid = nextUser?.uid ?? null;
            currentUid.current = uid;
            setGeneration((value) => value + 1);
            setUser(nextUser);
            setIssue('');
            pending.current = {};
            setPhase(
              !nextUser
                ? 'guest'
                : !next.ownerUid
                  ? 'setup'
                  : uid === next.ownerUid
                    ? 'owner'
                    : 'unauthorized',
            );
            if (previous && previous !== uid) {
              // A fresh document discards the memory-only database cache of the previous identity.
              window.location.reload();
            }
          },
          failed,
        );
      })
      .catch(failed);
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [reload]);
  const setPending = useCallback((dataset: string, value: boolean) => {
    pending.current[dataset] = value;
  }, []);
  const signIn = useCallback(async () => {
    if (signingIn.current) return;
    signingIn.current = true;
    setSignInPending(true);
    setIssue('');
    try {
      const next = await getFirebaseRuntime();
      if (!next) throw Error('Cloud saving is not configured yet.');
      setRuntime(next);
      const { GoogleAuthProvider, signInWithPopup } =
        await import('firebase/auth');
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(next.auth, provider);
    } catch (error) {
      setIssue(signInIssue(error));
    } finally {
      signingIn.current = false;
      setSignInPending(false);
    }
  }, []);
  const signOut = useCallback(
    async () => {
      if (Object.values(pending.current).some(Boolean)) {
        setIssue(
          'Account saving is unresolved. Keep this page open and retry saving before signing out.',
        );
        return;
      }
      try {
        if (!runtime) return;
        const { signOut: firebaseSignOut } = await import('firebase/auth');
        await firebaseSignOut(runtime.auth);
        window.location.reload();
      } catch (error) {
        setIssue(errorText(error));
      }
    },
    [runtime],
  );
  const retryAccount = useCallback(() => {
    setPhase((value) => (value === 'guest' && !accountInBrowser() ? 'guest' : 'checking'));
    setUnavailable(false);
    setIssue('');
    setReload((value) => value + 1);
  }, []);
  const value = useMemo(
    () => ({
      phase,
      runtime,
      user,
      configured: !unavailable,
      generation,
      issue,
      signInPending,
      signIn,
      signOut,
      setPending,
      retryAccount,
    }),
    [
      phase,
      runtime,
      user,
      unavailable,
      generation,
      issue,
      signInPending,
      signIn,
      signOut,
      setPending,
      retryAccount,
    ],
  );
  return (
    <AccountContext.Provider value={value}>{children}</AccountContext.Provider>
  );
}
export function useAccount() {
  const account = useContext(AccountContext);
  if (!account) throw Error('AccountProvider is missing.');
  return account;
}
export function LearnerAccountPanel<T>({
  learning,
  variant = 'panel',
  suggest = false,
}: {
  learning: LearningDataset<T>;
  variant?: 'panel' | 'toolbar';
  /** The invitation to sign in may open by itself here. */
  suggest?: boolean;
}) {
  const account = useAccount();
  const [copyStatus, setCopyStatus] = useState('');
  const copyAccountId = account.user
    ? () => {
        const id = account.user!.uid;
        void (navigator.clipboard?.writeText(id) ?? Promise.reject(Error('Clipboard unavailable')))
          .then(() => setCopyStatus('Account ID copied.'))
          .catch(() =>
            setCopyStatus(
              'Clipboard access was blocked. Select and copy the displayed account ID.',
            ),
          );
      }
    : undefined;
  const copied = copyStatus && <output className="account-copy-status">{copyStatus}</output>;
  if (variant === 'toolbar') {
    if (account.phase === 'checking')
      return (
        <div className="account-toolbar-host">
          <output className="account-opening">Opening your account…</output>
        </div>
      );
    if (account.phase !== 'owner')
      return (
        <div className="account-toolbar-host">
          <SignInCard
            key={account.phase}
            phase={account.phase}
            configured={account.configured}
            kept={learning.status !== 'unsaved'}
            suggest={suggest}
            signingIn={account.signInPending}
            identity={account.user?.email || account.user?.displayName || undefined}
            accountId={account.user?.uid}
            issue={account.issue}
            onSignIn={() => void account.signIn()}
            onSignOut={() => void account.signOut()}
            onRetry={account.retryAccount}
            onCopyAccountId={copyAccountId}
          >
            {copied}
          </SignInCard>
        </div>
      );
    if (learning.status === 'loading' && !learning.issue && !learning.needsInitialization)
      return (
        <div className="account-toolbar-host">
          <output className="account-opening">Opening your progress…</output>
        </div>
      );
  }
  const needsAttention =
    !!account.issue ||
    !!learning.issue ||
    learning.status === 'offline' ||
    learning.status === 'error' ||
    learning.needsInitialization;
  return (
    <div
      className={
        variant === 'toolbar'
          ? `account-toolbar-host${needsAttention ? ' account-toolbar-attention' : ''}`
          : undefined
      }
    >
      <AccountControls
        variant={variant}
        phase={
          account.phase === 'owner' &&
          !learning.ready &&
          !learning.needsInitialization &&
          learning.status === 'loading'
            ? 'restoring'
            : account.phase
        }
        configured={account.configured}
        expanded={
          typeof window !== 'undefined' &&
          /^#\/backup(?:\/|$)/.test(window.location.hash)
        }
        attention={
          learning.needsInitialization
        }
        detailsContent={copied}
        identity={account.user?.email || account.user?.displayName || undefined}
        accountId={account.user?.uid}
        status={learning.status}
        issue={account.issue || learning.issue}
        pending={learning.pending}
        signingIn={account.signInPending}
        onSignIn={() => void account.signIn()}
        onSignOut={() => void account.signOut()}
        onRetry={account.issue ? account.retryAccount : learning.retry}
        onCopyAccountId={copyAccountId}
      />
      {learning.offered > 0 && (
        <CarryOverCard
          answers={learning.offered}
          onAdd={learning.acceptOffer}
          onDiscard={learning.declineOffer}
        />
      )}
      {account.phase === 'owner' && learning.needsInitialization && (
        <section className="account-controls" role="alert">
          <h2>Learning needs attention</h2>
          <p>Saved work has been preserved. Check your connection and retry; your account history will not be overwritten.</p>
          {learning.incompleteImport ? (
            <button type="button" onClick={() => void learning.startFresh()}>Retry account setup</button>
          ) : (
            <button type="button" onClick={learning.retry}>Try again</button>
          )}
        </section>
      )}
    </div>
  );
}
