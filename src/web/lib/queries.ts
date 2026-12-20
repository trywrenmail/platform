import type {
  AdminMailbox,
  AdminSharedMailbox,
  AdminUser,
  AuditEntryDto,
  CurrentUser,
  DemoAdminStatus,
  DemoInfo,
  DirectoryUser,
  DomainSummary,
  FolderSummary,
  InboundSourceSummary,
  MailboxPermissions,
  MailboxSummary,
  MemberSummary,
  MessageDetail,
  MessageSummary,
  ProviderSummary,
} from '@shared/types';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, api } from './api';

export interface Me {
  user: CurrentUser;
  mailboxes: MailboxSummary[];
}

export const keys = {
  setup: ['setup'] as const,
  me: ['me'] as const,
  folders: (mailboxId: string) => ['folders', mailboxId] as const,
  messages: (mailboxId: string) => ['messages', mailboxId] as const,
  list: (mailboxId: string, folder: string, q: string) =>
    ['messages', mailboxId, 'list', folder, q] as const,
  message: (mailboxId: string, id: string) => ['messages', mailboxId, 'one', id] as const,
};

export function useSetupStatus() {
  return useQuery({
    queryKey: keys.setup,
    queryFn: () => api.get<{ needsSetup: boolean }>('/setup/status'),
    staleTime: Number.POSITIVE_INFINITY,
  });
}

/** null when signed out. */
export function useMe() {
  return useQuery({
    queryKey: keys.me,
    queryFn: async () => {
      try {
        return await api.get<Me>('/auth/me');
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null;
        throw err;
      }
    },
  });
}

/** For components rendered only when signed in. */
export function useSignedIn(): Me {
  const { data } = useMe();
  if (!data) throw new Error('useSignedIn used while signed out');
  return data;
}

export function useFolders(mailboxId: string, enabled = true) {
  return useQuery({
    queryKey: keys.folders(mailboxId),
    queryFn: () => api.get<FolderSummary[]>(`/mailboxes/${mailboxId}/folders`),
    enabled: enabled && Boolean(mailboxId),
  });
}

export function useMessages(mailboxId: string, folder: string, q: string) {
  const params = new URLSearchParams({ folder, ...(q && { q }) });
  return useQuery({
    queryKey: keys.list(mailboxId, folder, q),
    queryFn: () => api.get<MessageSummary[]>(`/mailboxes/${mailboxId}/messages?${params}`),
    placeholderData: (prev) => prev,
  });
}

export function useMessage(mailboxId: string, id: string | undefined) {
  return useQuery({
    queryKey: keys.message(mailboxId, id ?? ''),
    queryFn: () => api.get<MessageDetail>(`/mailboxes/${mailboxId}/messages/${id}`),
    enabled: Boolean(id),
    retry: (count, err) => !(err instanceof ApiError && err.status === 404) && count < 2,
  });
}

export function useAuthMutations() {
  const qc = useQueryClient();
  // Signing in or out changes who we are: drop every cached response (another user's
  // mailboxes must never linger) and refetch whatever is on screen.
  const reset = () => qc.resetQueries();
  return {
    login: useMutation({
      mutationFn: (input: { email: string; password: string }) => api.post('/auth/login', input),
      onSuccess: reset,
    }),
    logout: useMutation({ mutationFn: () => api.post('/auth/logout'), onSettled: reset }),
    setup: useMutation({
      mutationFn: (input: {
        token: string;
        name: string;
        email: string;
        handle: string;
        password: string;
      }) => api.post('/setup', input),
      onSuccess: reset,
    }),
  };
}

export function useUpdateMessages(mailboxId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      ids: string[];
      isRead?: boolean;
      isStarred?: boolean;
      folder?: string;
    }) => api.patch<{ updated: number }>(`/mailboxes/${mailboxId}/messages`, input),
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.messages(mailboxId) }),
        qc.invalidateQueries({ queryKey: keys.folders(mailboxId) }),
        qc.invalidateQueries({ queryKey: keys.me }),
      ]),
  });
}

export function useCreateFolder(mailboxId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; color?: string }) =>
      api.post<{ id: string }>(`/mailboxes/${mailboxId}/folders`, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.folders(mailboxId) }),
  });
}

export function useSend() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      fromMailboxId: string;
      to: string[];
      cc: string[];
      subject: string;
      text: string;
      inReplyTo?: string;
    }) => api.post('/send', input),
    onSuccess: (_, input) => qc.invalidateQueries({ queryKey: keys.messages(input.fromMailboxId) }),
  });
}

// --- admin: mail providers ---------------------------------------------------------------

export type ProviderInput =
  | { type: 'resend'; config: { apiKey: string } }
  | {
      type: 'smtp';
      config: {
        host: string;
        port: number;
        security: 'tls' | 'starttls' | 'none';
        username?: string;
        password?: string;
      };
    };

export interface TestResult {
  ok: boolean;
  error?: string;
}

const providerKey = ['admin', 'providers'] as const;

export function useProviders() {
  return useQuery({
    queryKey: providerKey,
    queryFn: () => api.get<ProviderSummary[]>('/admin/providers'),
  });
}

export function useProviderMutations() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: providerKey });
  return {
    create: useMutation({
      mutationFn: (input: ProviderInput & { name: string }) =>
        api.post<{ id: string }>('/admin/providers', input),
      onSuccess: refresh,
    }),
    testUnsaved: useMutation({
      mutationFn: (input: ProviderInput) => api.post<TestResult>('/admin/providers/test', input),
    }),
    testSaved: useMutation({
      mutationFn: (id: string) => api.post<TestResult>(`/admin/providers/${id}/test`),
    }),
    remove: useMutation({
      mutationFn: (id: string) => api.del(`/admin/providers/${id}`),
      onSuccess: refresh,
    }),
    setDefault: useMutation({
      mutationFn: (providerId: string | null) => api.put('/admin/default-provider', { providerId }),
      onSuccess: refresh,
    }),
  };
}

// --- admin: inbound ----------------------------------------------------------------------

export interface ImapInput {
  host: string;
  port: number;
  security: 'tls' | 'starttls';
  username: string;
  password: string;
  folder: string;
}

const inboundKey = ['admin', 'inbound'] as const;

export function useAdminMailboxes() {
  return useQuery({
    queryKey: ['admin', 'mailboxes'],
    queryFn: () => api.get<AdminMailbox[]>('/admin/mailboxes'),
  });
}

export function useImapSources() {
  return useQuery({
    queryKey: [...inboundKey, 'imap'],
    queryFn: () => api.get<InboundSourceSummary[]>('/admin/inbound/imap'),
  });
}

export function useResendInbound() {
  return useQuery({
    queryKey: [...inboundKey, 'resend'],
    queryFn: () =>
      api.get<{ configured: boolean; providerId: string | null; webhookPath: string }>(
        '/admin/inbound/resend',
      ),
  });
}

export function useInboundMutations() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: inboundKey });
  return {
    testImap: useMutation({
      mutationFn: (config: ImapInput) =>
        api.post<TestResult>('/admin/inbound/imap/test', { config }),
    }),
    addImap: useMutation({
      mutationFn: (input: { mailboxId: string; config: ImapInput }) =>
        api.post<{ id: string }>('/admin/inbound/imap', input),
      onSuccess: refresh,
    }),
    sync: useMutation({
      mutationFn: (id: string) =>
        api.post<{ imported: number; error: string | null }>(`/admin/inbound/${id}/sync`),
      onSettled: () => Promise.all([refresh(), qc.invalidateQueries({ queryKey: ['messages'] })]),
    }),
    remove: useMutation({
      mutationFn: (id: string) => api.del(`/admin/inbound/${id}`),
      onSuccess: refresh,
    }),
    saveResend: useMutation({
      mutationFn: (input: { secret: string; providerId: string } | null) =>
        api.put('/admin/inbound/resend', input),
      onSuccess: refresh,
    }),
  };
}

// --- account ----------------------------------------------------------------------------

export function useAccountMutations() {
  const qc = useQueryClient();
  return {
    rename: useMutation({
      mutationFn: (name: string) => api.patch('/account', { name }),
      onSuccess: () => qc.invalidateQueries({ queryKey: keys.me }),
    }),
    changePassword: useMutation({
      mutationFn: (input: { current: string; next: string }) =>
        api.post('/account/password', input),
    }),
  };
}

// --- admin: users, shared mailboxes, domains --------------------------------------------

const adminKey = (k: string) => ['admin', k] as const;

export function useUsers() {
  return useQuery({
    queryKey: adminKey('users'),
    queryFn: () => api.get<AdminUser[]>('/admin/users'),
  });
}

export function useUserMutations() {
  const qc = useQueryClient();
  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: adminKey('users') }),
      qc.invalidateQueries({ queryKey: ['directory'] }),
      qc.invalidateQueries({ queryKey: keys.me }),
    ]);
  return {
    create: useMutation({
      mutationFn: (input: {
        name: string;
        email: string;
        handle: string;
        password: string;
        role: AdminUser['role'];
      }) => api.post<{ id: string }>('/admin/users', input),
      onSuccess: refresh,
    }),
    update: useMutation({
      mutationFn: ({
        id,
        ...patch
      }: {
        id: string;
        role?: AdminUser['role'];
        disabled?: boolean;
        name?: string;
      }) => api.patch(`/admin/users/${id}`, patch),
      onSettled: refresh,
    }),
    resetPassword: useMutation({
      mutationFn: ({ id, password }: { id: string; password: string }) =>
        api.post(`/admin/users/${id}/password`, { password }),
    }),
  };
}

export function useSharedMailboxes(enabled = true) {
  return useQuery({
    queryKey: adminKey('shared-mailboxes'),
    queryFn: () => api.get<AdminSharedMailbox[]>('/admin/shared-mailboxes'),
    enabled,
  });
}

export function useSharedMailboxMutations() {
  const qc = useQueryClient();
  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: adminKey('shared-mailboxes') }),
      qc.invalidateQueries({ queryKey: adminKey('mailboxes') }),
      qc.invalidateQueries({ queryKey: keys.me }),
    ]);
  return {
    create: useMutation({
      mutationFn: (input: { address: string; displayName: string; providerId?: string | null }) =>
        api.post<{ id: string }>('/admin/shared-mailboxes', input),
      onSuccess: refresh,
    }),
    update: useMutation({
      mutationFn: ({
        id,
        ...patch
      }: {
        id: string;
        displayName?: string;
        providerId?: string | null;
      }) => api.patch(`/admin/shared-mailboxes/${id}`, patch),
      onSuccess: refresh,
    }),
    remove: useMutation({
      mutationFn: ({ id, confirm }: { id: string; confirm: string }) =>
        api.del(`/admin/shared-mailboxes/${id}`, { confirm }),
      onSuccess: refresh,
    }),
  };
}

export function useDomains() {
  return useQuery({
    queryKey: adminKey('domains'),
    queryFn: () => api.get<DomainSummary[]>('/admin/domains'),
  });
}

export function useDomainMutations() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: adminKey('domains') });
  return {
    create: useMutation({
      mutationFn: (input: { name: string; providerId: string | null }) =>
        api.post('/admin/domains', input),
      onSuccess: refresh,
    }),
    update: useMutation({
      mutationFn: ({ id, providerId }: { id: string; providerId: string | null }) =>
        api.patch(`/admin/domains/${id}`, { providerId }),
      onSuccess: refresh,
    }),
    remove: useMutation({
      mutationFn: (id: string) => api.del(`/admin/domains/${id}`),
      onSuccess: refresh,
    }),
  };
}

// --- members ------------------------------------------------------------------------------

export function useDirectory(enabled = true) {
  return useQuery({
    queryKey: ['directory'],
    queryFn: () => api.get<DirectoryUser[]>('/users'),
    enabled,
  });
}

export function useMembers(mailboxId: string) {
  return useQuery({
    queryKey: ['members', mailboxId],
    queryFn: () => api.get<MemberSummary[]>(`/mailboxes/${mailboxId}/members`),
    enabled: Boolean(mailboxId),
  });
}

export function useMemberMutations(mailboxId: string) {
  const qc = useQueryClient();
  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['members', mailboxId] }),
      qc.invalidateQueries({ queryKey: adminKey('shared-mailboxes') }),
      qc.invalidateQueries({ queryKey: keys.me }),
    ]);
  return {
    set: useMutation({
      mutationFn: ({ userId, ...perms }: { userId: string } & MailboxPermissions) =>
        api.put(`/mailboxes/${mailboxId}/members/${userId}`, perms),
      onSettled: refresh,
    }),
    remove: useMutation({
      mutationFn: (userId: string) => api.del(`/mailboxes/${mailboxId}/members/${userId}`),
      onSettled: refresh,
    }),
  };
}

// --- audit ---------------------------------------------------------------------------------

export function useAudit(filters: { mailboxId?: string; action?: string }) {
  return useInfiniteQuery({
    queryKey: ['audit', filters],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams({ limit: '50' });
      if (filters.mailboxId) p.set('mailboxId', filters.mailboxId);
      if (filters.action) p.set('action', filters.action);
      if (pageParam) p.set('before', pageParam);
      return api.get<AuditEntryDto[]>(`/audit?${p}`);
    },
    getNextPageParam: (last) => (last.length === 50 ? last.at(-1)?.createdAt : undefined),
  });
}

// --- demo mode ---------------------------------------------------------------------------

/** Public: whether the sign-in screen should offer the demo accounts. */
export function useDemoInfo() {
  return useQuery({ queryKey: ['demo'], queryFn: () => api.get<DemoInfo>('/demo') });
}

export function useDemoStatus() {
  return useQuery({
    queryKey: ['admin', 'demo'],
    queryFn: () => api.get<DemoAdminStatus>('/admin/demo'),
  });
}

export function useDemoMutations() {
  const qc = useQueryClient();
  // seeding and resetting change users, mailboxes and mail: refetch everything
  const refresh = () => qc.invalidateQueries();
  return {
    enable: useMutation({
      mutationFn: () => api.post<{ ok: true }>('/admin/demo', { confirm: true }),
      onSuccess: refresh,
    }),
    reset: useMutation({
      mutationFn: () => api.post<{ ok: true }>('/admin/demo/reset'),
      onSuccess: refresh,
    }),
  };
}
