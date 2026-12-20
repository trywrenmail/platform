import type { ReactNode } from 'react';
import { Navigate, NavLink, useParams } from 'react-router';
import { cn } from '../../lib/format';
import { useSignedIn } from '../../lib/queries';
import { InboundPanel } from '../InboundPanel';
import { Icon, type IconName } from '../icons';
import { MailboxSettingsPanel } from '../MailboxSettingsPanel';
import { ProvidersPanel } from '../ProvidersPanel';
import { IconButton } from '../ui';
import { AccountPanel } from './AccountPanel';
import { AuditPanel } from './AuditPanel';
import { DemoPanel } from './DemoPanel';
import { DomainsPanel } from './DomainsPanel';
import { MembersPanel } from './MembersPanel';
import { SharedMailboxesPanel } from './SharedMailboxesPanel';
import { UsersPanel } from './UsersPanel';

interface SectionDef {
  key: string;
  label: string;
  icon: IconName;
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
    {
      key: 'account',
      icon: 'person',
      label: 'Account',
      group: 'You',
      render: () => <AccountPanel />,
    },
  ];
  if (managesAny) {
    s.push({
      key: 'mailboxes',
      icon: 'signature',
      label: 'Signatures',
      group: 'You',
      render: () => <MailboxSettingsPanel />,
    });
  }
  if (role === 'admin' || managesShared) {
    s.push({
      key: 'members',
      icon: 'group',
      label: 'Members',
      group: 'Team',
      render: () => <MembersPanel />,
    });
  }
  if (role === 'admin' || (role === 'manager' && managesShared)) {
    s.push({
      key: 'audit',
      icon: 'history',
      label: 'Audit log',
      group: 'Team',
      render: () => <AuditPanel />,
    });
  }
  if (role === 'admin') {
    s.push(
      { key: 'users', icon: 'users', label: 'Users', group: 'Admin', render: () => <UsersPanel /> },
      {
        key: 'shared',
        icon: 'sharedMailbox',
        label: 'Shared mailboxes',
        group: 'Admin',
        render: () => <SharedMailboxesPanel />,
      },
      {
        key: 'domains',
        icon: 'domain',
        label: 'Domains',
        group: 'Admin',
        render: () => <DomainsPanel />,
      },
      {
        key: 'providers',
        icon: 'providers',
        label: 'Mail providers',
        group: 'Admin',
        render: () => <ProvidersPanel />,
      },
      {
        key: 'inbound',
        icon: 'inbound',
        label: 'Inbound mail',
        group: 'Admin',
        render: () => <InboundPanel />,
      },
      {
        key: 'demo',
        icon: 'demo',
        label: 'Demo mode',
        group: 'Admin',
        render: () => <DemoPanel />,
      },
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
      <header className="flex h-16 shrink-0 items-center gap-2 px-3 md:px-6">
        <IconButton label="Open menu" onClick={openSidebar} className="md:hidden">
          <Icon name="menu" size={24} />
        </IconButton>
        <h1 className="text-title-lg text-on-surface">Settings</h1>
      </header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <nav
          aria-label="Settings sections"
          className="flex shrink-0 gap-1 overflow-x-auto px-3 pb-2 md:w-60 md:flex-col md:overflow-y-auto md:pb-6"
        >
          {groups.map((g) => (
            <div key={g} className="flex gap-1 md:mb-2 md:flex-col">
              <div className="hidden h-10 items-center px-4 text-title-sm font-medium text-on-surface-variant md:flex">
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
                        'state-layer flex h-10 shrink-0 items-center gap-3 whitespace-nowrap rounded-full px-4 text-title-sm',
                        isActive
                          ? 'bg-secondary-container font-semibold text-on-secondary-container'
                          : 'text-on-surface-variant',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon name={s.icon} filled={isActive} size={20} />
                        <span className={isActive ? '' : 'text-on-surface'}>{s.label}</span>
                      </>
                    )}
                  </NavLink>
                ))}
            </div>
          ))}
        </nav>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-16 md:px-8">
          {current.render()}
        </div>
      </div>
    </div>
  );
}
