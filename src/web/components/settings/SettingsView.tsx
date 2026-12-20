import { Menu as MenuIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Navigate, NavLink, useParams } from 'react-router';
import { cn } from '../../lib/format';
import { useSignedIn } from '../../lib/queries';
import { InboundPanel } from '../InboundPanel';
import { MailboxSettingsPanel } from '../MailboxSettingsPanel';
import { ProvidersPanel } from '../ProvidersPanel';
import { IconButton } from '../ui';
import { AccountPanel } from './AccountPanel';
import { AuditPanel } from './AuditPanel';
import { DomainsPanel } from './DomainsPanel';
import { MembersPanel } from './MembersPanel';
import { SharedMailboxesPanel } from './SharedMailboxesPanel';
import { UsersPanel } from './UsersPanel';

interface SectionDef {
  key: string;
  label: string;
  group: 'You' | 'Team' | 'Admin';
  render: () => ReactNode;
}

/**
 * Which sections a user sees mirrors what the server will let them do; it is navigation,
 * not access control (every API route checks permissions itself).
 */
function sectionsFor(
  role: 'admin' | 'manager' | 'user',
  managesShared: boolean,
  managesAny: boolean,
) {
  const s: SectionDef[] = [
    { key: 'account', label: 'Account', group: 'You', render: () => <AccountPanel /> },
  ];
  if (managesAny) {
    s.push({
      key: 'mailboxes',
      label: 'Signatures',
      group: 'You',
      render: () => <MailboxSettingsPanel />,
    });
  }
  if (role === 'admin' || managesShared) {
    s.push({ key: 'members', label: 'Members', group: 'Team', render: () => <MembersPanel /> });
  }
  if (role === 'admin' || (role === 'manager' && managesShared)) {
    s.push({ key: 'audit', label: 'Audit log', group: 'Team', render: () => <AuditPanel /> });
  }
  if (role === 'admin') {
    s.push(
      { key: 'users', label: 'Users', group: 'Admin', render: () => <UsersPanel /> },
      {
        key: 'shared',
        label: 'Shared mailboxes',
        group: 'Admin',
        render: () => <SharedMailboxesPanel />,
      },
      { key: 'domains', label: 'Domains', group: 'Admin', render: () => <DomainsPanel /> },
      {
        key: 'providers',
        label: 'Mail providers',
        group: 'Admin',
        render: () => <ProvidersPanel />,
      },
      { key: 'inbound', label: 'Inbound mail', group: 'Admin', render: () => <InboundPanel /> },
    );
  }
  return s;
}

export function SettingsView({ openSidebar }: { openSidebar: () => void }) {
  const { section } = useParams();
  const { user, mailboxes } = useSignedIn();
  const managesShared = mailboxes.some((m) => m.kind === 'shared' && m.permissions.manage);
  const managesAny = mailboxes.some((m) => m.permissions.manage);
  const sections = sectionsFor(user.role, managesShared, managesAny);
  const current = sections.find((s) => s.key === section);
  if (!current) return <Navigate to={`/settings/${sections[0]?.key ?? 'account'}`} replace />;

  const groups = (['You', 'Team', 'Admin'] as const).filter((g) =>
    sections.some((s) => s.group === g),
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-[66px] shrink-0 items-center gap-3 border-b border-line px-4 md:px-8">
        <IconButton label="Open menu" onClick={openSidebar} className="md:hidden">
          <MenuIcon className="size-5" />
        </IconButton>
        <h1 className="text-[16px] font-semibold">Settings</h1>
      </header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <nav
          aria-label="Settings sections"
          className="flex shrink-0 gap-1 overflow-x-auto border-b border-line px-3 py-2 md:w-52 md:flex-col md:overflow-visible md:border-r md:border-b-0 md:px-3 md:py-5"
        >
          {groups.map((g) => (
            <div key={g} className="flex gap-1 md:mb-3 md:flex-col">
              <div className="hidden px-2.5 pb-1 text-[11px] uppercase tracking-wide text-fg-subtle md:block">
                {g}
              </div>
              {sections
                .filter((s) => s.group === g)
                .map((s) => (
                  <NavLink
                    key={s.key}
                    to={`/settings/${s.key}`}
                    className={({ isActive }) =>
                      cn(
                        'whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] transition-colors',
                        isActive
                          ? 'bg-raised text-fg'
                          : 'text-fg-muted hover:bg-hover hover:text-fg',
                      )
                    }
                  >
                    {s.label}
                  </NavLink>
                ))}
            </div>
          ))}
        </nav>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-8">{current.render()}</div>
      </div>
    </div>
  );
}
