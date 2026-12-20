import { useId, useState } from 'react';
import { fullDate } from '../../lib/format';
import { useDemoInfo, useDemoMutations, useDemoStatus } from '../../lib/queries';
import { useToast } from '../../lib/toast';
import { Icon, type IconName } from '../icons';
import { Avatar, Dialog } from '../ui';
import { buttonCls, Card, dangerCls, ErrorText, RoleBadge, Section, textButtonCls } from './kit';

const WHAT_HAPPENS: [IconName, string][] = [
  [
    'group',
    'Three sample accounts are added (an admin, a manager and a teammate) with mail, folders and shared mailboxes.',
  ],
  ['lock', 'Their email and password appear on the sign-in screen, so anyone can sign in.'],
  [
    'providers',
    "Visitors can't change your account, your mailboxes, mail providers or inbound settings. Their mail never leaves this server.",
  ],
  [
    'restart',
    'Once a day, everything visitors created is deleted and the sample team is set up again.',
  ],
];

export function DemoPanel() {
  const status = useDemoStatus();
  const s = status.data;
  return (
    <Section
      title="Demo mode"
      description="Turn this instance into a public showcase of Wren that anyone can try."
    >
      {status.isPending ? (
        <Card className="h-40 animate-pulse">{null}</Card>
      ) : status.error ? (
        <ErrorText error={status.error} />
      ) : s?.enabled ? (
        <DemoOn status={s} />
      ) : (
        <DemoOff />
      )}
    </Section>
  );
}

function DemoOff() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Card className="p-5">
        <ul className="space-y-4">
          {WHAT_HAPPENS.map(([icon, text]) => (
            <li key={icon} className="flex gap-4 text-body-lg text-on-surface">
              <Icon name={icon} size={24} className="shrink-0 text-on-surface-variant" />
              {text}
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-outline-variant pt-5">
          <button type="button" className={dangerCls} onClick={() => setOpen(true)}>
            <Icon name="demo" size={18} /> Turn on demo mode
          </button>
          <p className="text-body-sm text-on-surface-variant">
            Best on a separate Wren instance used only for the demo.
          </p>
        </div>
      </Card>
      <ConfirmDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function ConfirmDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { enable } = useDemoMutations();
  const toast = useToast();
  const [understood, setUnderstood] = useState(false);
  const ackId = useId();
  const close = () => {
    if (enable.isPending) return;
    setUnderstood(false);
    enable.reset();
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      icon="warning"
      title="Turn on demo mode for good?"
      actions={
        <>
          <button type="button" className={textButtonCls} onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            className={dangerCls}
            disabled={!understood || enable.isPending}
            onClick={() =>
              enable.mutate(undefined, {
                onSuccess: () => {
                  toast('Demo mode is on. The demo accounts are on the sign-in screen.');
                  close();
                },
              })
            }
          >
            {enable.isPending ? 'Setting up the demo…' : 'Turn on demo mode'}
          </button>
        </>
      }
    >
      <p className="text-body-lg font-medium text-on-surface">
        There's no going back. Once demo mode is on, it can't be turned off, from Settings or
        anywhere else.
      </p>
      <p>
        Anyone can sign in as the demo admin and see your users, shared mailboxes, domains and the
        audit log. Your own account, your mailboxes and your mail settings stay locked, and your
        mail stays private.
      </p>
      <label
        htmlFor={ackId}
        className="state-layer -mx-2 flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-body-lg text-on-surface"
      >
        <input
          id={ackId}
          type="checkbox"
          checked={understood}
          onChange={(e) => setUnderstood(e.target.checked)}
          className="size-5 shrink-0 accent-[var(--md-error)]"
        />
        I understand demo mode can't be turned off.
      </label>
      <ErrorText error={enable.error} />
    </Dialog>
  );
}

function DemoOn({
  status,
}: {
  status: Extract<ReturnType<typeof useDemoStatus>['data'], { enabled: true }>;
}) {
  const info = useDemoInfo();
  const { reset } = useDemoMutations();
  const toast = useToast();
  const password = info.data?.enabled ? info.data.password : null;
  return (
    <>
      <Card className="p-5">
        <div className="flex items-start gap-4">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
            <Icon name="demo" filled size={22} />
          </span>
          <div className="min-w-0">
            <p className="text-title font-medium text-on-surface">Demo mode is on</p>
            <p className="mt-1 text-body text-on-surface-variant">
              On since {fullDate(status.enabledAt)}. It can't be turned off.
            </p>
          </div>
        </div>
      </Card>

      <Card>
        <div className="px-5 pt-5 pb-2">
          <h3 className="text-title-sm font-medium text-on-surface">Demo accounts</h3>
          <p className="mt-1 text-body text-on-surface-variant">
            Shown on the sign-in screen.
            {password && (
              <>
                {' '}
                Password for all three:{' '}
                <code className="font-mono text-on-surface">{password}</code>
              </>
            )}
          </p>
        </div>
        <ul>
          {status.accounts.map((a) => (
            <li key={a.email} className="flex items-center gap-4 px-5 py-3">
              <Avatar name={a.name} size={40} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-body-lg text-on-surface">{a.name}</div>
                <div className="truncate text-body-sm text-on-surface-variant">{a.email}</div>
              </div>
              <RoleBadge role={a.role} />
            </li>
          ))}
        </ul>
      </Card>

      <Card className="p-5">
        <h3 className="text-title-sm font-medium text-on-surface">Daily reset</h3>
        <p className="mt-1 text-body text-on-surface-variant">
          Last reset {fullDate(status.lastResetAt)}. Next reset around{' '}
          {fullDate(status.nextResetAt)}.
        </p>
        {status.canManage ? (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              className={buttonCls}
              disabled={reset.isPending}
              onClick={() =>
                reset.mutate(undefined, { onSuccess: () => toast('Demo data reset.') })
              }
            >
              <Icon name="restart" size={18} />
              {reset.isPending ? 'Resetting…' : 'Reset demo data now'}
            </button>
            <ErrorText error={reset.error} />
          </div>
        ) : (
          <p className="mt-3 flex items-center gap-2 text-body-sm text-on-surface-variant">
            <Icon name="lock" size={18} /> Only the instance owner can reset the demo.
          </p>
        )}
      </Card>
    </>
  );
}
