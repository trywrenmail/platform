import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router';
import { LoginScreen, SetupScreen } from './components/AuthScreens';
import { Logomark } from './components/brand';
import { Compose } from './components/Compose';
import { MailboxHeader } from './components/MailboxHeader';
import { MessageList } from './components/MessageList';
import { MessageView } from './components/MessageView';
import { ComposeButton, Sidebar } from './components/Sidebar';
import { SettingsView } from './components/settings/SettingsView';
import { defaultFromMailbox } from './lib/compose';
import { isSystemFolder, SYSTEM_FOLDERS } from './lib/folders';
import { cn } from './lib/format';
import { useFolders, useMe, useMessage, useSetupStatus, useSignedIn } from './lib/queries';
import { ComposeProvider, useCompose } from './lib/store';
import { ToastProvider } from './lib/toast';

function Shell({ children }: { children: (openSidebar: () => void) => React.ReactNode }) {
  const { mailboxId, folder } = useParams();
  const { mailboxes: all } = useSignedIn();
  const { openCompose } = useCompose();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  // biome-ignore lint/correctness/useExhaustiveDependencies: close the mobile drawer on navigation
  useEffect(() => setSidebarOpen(false), [location.pathname]);

  return (
    <div className="flex h-full bg-app">
      {/* Navigation drawer: standard on wide screens, modal on narrow ones. */}
      <div
        className={cn(
          'fixed inset-y-0 left-0 z-30 shrink-0 md:static md:translate-x-0',
          'max-md:rounded-r-2xl max-md:bg-surface-container-low max-md:shadow-e2 max-md:transition-transform max-md:duration-300 max-md:ease-[var(--ease-emphasized)]',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <Sidebar mailboxId={mailboxId} folderKey={folder} />
      </div>
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close menu"
          className="fixed inset-0 z-20 bg-scrim/32 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      {/* The Pixel shell: mail sits on a rounded sheet over the tinted ground. */}
      <div className="flex min-w-0 flex-1 md:py-3 md:pr-3">
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-sheet md:rounded-[28px]">
          {children(() => setSidebarOpen(true))}
        </main>
      </div>
      {/* On phones the drawer is hidden, so Compose floats over the content as on Android. */}
      {mailboxId && (
        <div className="fixed right-4 bottom-4 z-10 md:hidden">
          <ComposeButton
            onClick={() =>
              openCompose({ fromMailboxId: defaultFromMailbox(all, mailboxId)?.id ?? '' })
            }
          />
        </div>
      )}
      <Compose />
    </div>
  );
}

function OpenMessage({
  mailboxId,
  id,
  backHref,
}: {
  mailboxId: string;
  id: string;
  backHref: string;
}) {
  const { data, isError } = useMessage(mailboxId, id);
  if (isError) return <Navigate to={backHref} replace />;
  if (!data)
    return (
      <div className="flex-1" role="status" aria-busy="true">
        <span className="sr-only">Loading message</span>
      </div>
    );
  return <MessageView message={data} backHref={backHref} />;
}

function MailPage() {
  const { mailboxId = '', folder = 'inbox', messageId } = useParams();
  const { mailboxes } = useSignedIn();
  const mailbox = mailboxes.find((m) => m.id === mailboxId && m.permissions.read);
  const folders = useFolders(mailbox?.id ?? '', Boolean(mailbox));

  if (!mailbox) return <Navigate to="/" replace />;

  const custom = folders.data?.find((f) => f.id === folder);
  if (!isSystemFolder(folder) && folders.isSuccess && !custom) {
    return <Navigate to={`/${mailbox.id}/inbox`} replace />;
  }

  const folderName = custom?.name ?? SYSTEM_FOLDERS.find((f) => f.key === folder)?.label ?? '';
  const backHref = `/${mailbox.id}/${folder}`;

  return (
    <Shell>
      {(openSidebar) => (
        <>
          <MailboxHeader mailbox={mailbox} onOpenSidebar={openSidebar} />
          {messageId ? (
            <OpenMessage mailboxId={mailbox.id} id={messageId} backHref={backHref} />
          ) : (
            <MessageList
              key={`${mailbox.id}/${folder}`}
              mailboxId={mailbox.id}
              folderKey={folder}
              folderName={folderName}
              canMove={mailbox.permissions.send || mailbox.permissions.manage}
              shared={mailbox.kind === 'shared'}
            />
          )}
        </>
      )}
    </Shell>
  );
}

function SettingsPage() {
  return <Shell>{(openSidebar) => <SettingsView openSidebar={openSidebar} />}</Shell>;
}

function Home() {
  const { mailboxes } = useSignedIn();
  const readable = mailboxes.filter((m) => m.permissions.read);
  const first = readable.find((m) => m.kind === 'personal') ?? readable[0];
  return first ? <Navigate to={`/${first.id}/inbox`} replace /> : <SettingsPage />;
}

function Loading() {
  return (
    <div className="flex h-full items-center justify-center bg-app" aria-busy="true">
      <Logomark size={56} className="animate-pulse" />
    </div>
  );
}

export function App() {
  const setup = useSetupStatus();
  const me = useMe();

  if (setup.isPending || me.isPending) return <Loading />;
  if (setup.data?.needsSetup) return <SetupScreen />;
  if (me.isError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 bg-app px-6 text-center">
        <Logomark size={56} />
        <p className="text-body-lg text-on-surface">Can't reach the Wren server.</p>
        <p className="-mt-3 text-body text-on-surface-variant">
          Check your connection, then refresh the page.
        </p>
      </div>
    );
  }
  if (!me.data) return <LoginScreen />;

  return (
    <ToastProvider>
      <ComposeProvider>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/settings/:section?" element={<SettingsPage />} />
          <Route path="/:mailboxId/:folder/:messageId?" element={<MailPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ComposeProvider>
    </ToastProvider>
  );
}
