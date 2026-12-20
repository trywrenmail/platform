import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router';
import { Compose } from './components/Compose';
import { MailboxHeader } from './components/MailboxHeader';
import { MessageList } from './components/MessageList';
import { MessageView } from './components/MessageView';
import { Sidebar } from './components/Sidebar';
import { inFolder, isSystemFolder, SYSTEM_FOLDERS } from './lib/folders';
import { cn } from './lib/format';
import { useMail } from './lib/store';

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

function MailPage() {
  const { mailboxId = '', folder = 'inbox', messageId } = useParams();
  const { mailboxes, folders, messages } = useMail();

  const mailbox = mailboxes.find((m) => m.id === mailboxId);
  if (!mailbox) return <Navigate to="/" replace />;

  const custom = folders.find((f) => f.id === folder && f.mailboxId === mailbox.id);
  if (!isSystemFolder(folder) && !custom) return <Navigate to={`/${mailbox.id}/inbox`} replace />;

  const folderName = custom?.name ?? SYSTEM_FOLDERS.find((f) => f.key === folder)?.label ?? folder;
  const list = messages
    .filter((m) => m.mailboxId === mailbox.id && inFolder(m, folder))
    .sort((a, b) => b.date.localeCompare(a.date));
  const open = messageId
    ? messages.find((m) => m.id === messageId && m.mailboxId === mailbox.id)
    : undefined;
  const backHref = `/${mailbox.id}/${folder}`;

  return (
    <Shell>
      {(openSidebar) => (
        <>
          <MailboxHeader mailbox={mailbox} onOpenSidebar={openSidebar} />
          {messageId && !open ? (
            <Navigate to={backHref} replace />
          ) : open ? (
            <MessageView message={open} backHref={backHref} />
          ) : (
            <MessageList
              key={`${mailbox.id}/${folder}`}
              mailboxId={mailbox.id}
              folderKey={folder}
              folderName={folderName}
              messages={list}
            />
          )}
        </>
      )}
    </Shell>
  );
}

function SettingsPage() {
  return (
    <Shell>
      {() => (
        <div className="p-8">
          <h1 className="text-[20px] font-semibold">Settings</h1>
          <p className="mt-2 text-[13px] text-fg-muted">
            Account, mailbox and admin settings arrive with the admin and manager panels.
          </p>
        </div>
      )}
    </Shell>
  );
}

function Home() {
  const { mailboxes } = useMail();
  const first = mailboxes.find((m) => m.kind === 'personal') ?? mailboxes[0];
  return first ? <Navigate to={`/${first.id}/inbox`} replace /> : <SettingsPage />;
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/:mailboxId/:folder/:messageId?" element={<MailPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
