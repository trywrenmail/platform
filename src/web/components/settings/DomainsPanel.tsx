import { useState } from 'react';
import { useDomainMutations, useDomains } from '../../lib/queries';
import { Icon } from '../icons';
import { buttonCls, Card, Empty, ErrorText, Field, inputCls, primaryCls, Section } from './kit';
import { ProviderSelect } from './SharedMailboxesPanel';

export function DomainsPanel() {
  const { data, isPending } = useDomains();
  const m = useDomainMutations();
  const [name, setName] = useState('');
  const [providerId, setProviderId] = useState<string | null>(null);

  return (
    <Section
      title="Domains"
      description="Send mail for a whole domain through a specific provider. Mailboxes use, in order: their own provider, their domain's, then the default."
    >
      <Card className="p-4">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            m.create.mutate({ name, providerId }, { onSuccess: () => setName('') });
          }}
        >
          <Field label="Domain" className="min-w-48 flex-1">
            {(id) => (
              <input
                id={id}
                className={inputCls}
                placeholder="acme.com"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            )}
          </Field>
          <Field label="Send with" className="min-w-48 flex-1">
            {(id) => <ProviderSelect id={id} value={providerId} onChange={setProviderId} />}
          </Field>
          <button type="submit" className={primaryCls} disabled={m.create.isPending}>
            Add domain
          </button>
        </form>
        <ErrorText error={m.create.error} />
      </Card>

      {!isPending && data?.length === 0 && (
        <Empty>No domains yet. Everything uses the default provider.</Empty>
      )}
      {data && data.length > 0 && (
        <Card>
          <ul>
            {data.map((d) => (
              <li
                key={d.id}
                className="flex flex-wrap items-center gap-3 border-b border-outline-variant px-4 py-3 last:border-b-0"
              >
                <Icon name="domain" size={22} className="text-on-surface-variant" />
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="text-body">{d.name}</div>
                  <div className="text-label text-on-surface-variant">
                    {d.mailboxCount} mailbox{d.mailboxCount === 1 ? '' : 'es'}
                  </div>
                </div>
                <div className="w-56">
                  <ProviderSelect
                    value={d.providerId}
                    onChange={(providerId) => m.update.mutate({ id: d.id, providerId })}
                  />
                </div>
                <button type="button" className={buttonCls} onClick={() => m.remove.mutate(d.id)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
          <div className="px-4 pb-3">
            <ErrorText error={m.update.error ?? m.remove.error} />
          </div>
        </Card>
      )}
    </Section>
  );
}
