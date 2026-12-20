import { Menu as MenuIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router';
import { LoginScreen, SetupScreen } from './components/AuthScreens';
import { Compose } from './components/Compose';
import { InboundPanel } from './components/InboundPanel';
import { MailboxHeader } from './components/MailboxHeader';
import { MessageList } from './components/MessageList';
import { MessageView } from './components/MessageView';
import { ProvidersPanel } from './components/ProvidersPanel';
import { Sidebar } from './components/Sidebar';
import { IconButton } from './components/ui';
import { isSystemFolder, SYSTEM_FOLDERS } from './lib/folders';
import { cn } from './lib/format';
import { useFolders, useMe, useMessage, useSetupStatus, useSignedIn } from './lib/queries';
import { ComposeProvider } from './lib/store';
import { ToastProvider } from './lib/toast';

function Shell({ children }: { children: (openSidebar: () => void) => React.ReactNode }) {
  const { mailboxId, folder } = useParams();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  // biome-ignore lint/correctness/useExhaustiveDependencies: close the mobile drawer on navigation
  useEffect(() => setSidebarOpen(false), [location.pathname]);

  return (
    <div className="flex h-full">
      <div
        className={cn(
          'fixed inset-y-0 left-0 z-30 shrink-0 max-md:transition-transform md:static md:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <Sidebar mailboxId={mailboxId} folderKey={folder} />
      </div>
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close menu"
          className="fixed inset-0 z-20 bg-black/60 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <main className="flex min-w-0 flex-1 flex-col bg-bg">
        {children(() => setSidebarOpen(true))}
      </main>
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
  if (!data) return <div className="flex-1" aria-busy="true" />;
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
            />
          )}
        </>
      )}
    </Shell>
  );
}

function SettingsPage() {
  const { user } = useSignedIn();
  return (
    <Shell>
      {(openSidebar) => (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <header className="flex h-[66px] items-center gap-3 border-b border-line px-4 md:px-8">
            <IconButton label="Open menu" onClick={openSidebar} className="md:hidden">
              <MenuIcon className="size-5" />
            </IconButton>
            <h1 className="text-[16px] font-semibold">Settings</h1>
          </header>
          <div className="space-y-10 p-4 md:p-8">
            {user.role === 'admin' ? (
              <>
                <ProvidersPanel />
                <InboundPanel />
              </>
            ) : (
              <p className="text-[13px] text-fg-muted">
                Account and mailbox settings arrive with the manager panels. Ask an admin to change
                mail providers.
              </p>
            )}
          </div>
        </div>
      )}
    </Shell>
  );
}

function Home() {
  const { mailboxes } = useSignedIn();
  const readable = mailboxes.filter((m) => m.permissions.read);
  const first = readable.find((m) => m.kind === 'personal') ?? readable[0];
  return first ? <Navigate to={`/${first.id}/inbox`} replace /> : <SettingsPage />;
}

function Loading() {
  return <div className="h-full" aria-busy="true" />;
}

export function App() {
  const setup = useSetupStatus();
  const me = useMe();

  if (setup.isPending || me.isPending) return <Loading />;
  if (setup.data?.needsSetup) return <SetupScreen />;
  if (me.isError) {
    return (
      <div className="flex h-full items-center justify-center text-[13px] text-fg-muted">
        Can't reach the Wren server. Refresh to try again.
      </div>
    );
  }
  if (!me.data) return <LoginScreen />;

  return (
    <ToastProvider>
      <ComposeProvider>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/:mailboxId/:folder/:messageId?" element={<MailPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ComposeProvider>
    </ToastProvider>
  );
}
