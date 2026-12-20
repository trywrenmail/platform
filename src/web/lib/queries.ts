import type {
  AdminMailbox,
  CurrentUser,
  FolderSummary,
  InboundSourceSummary,
  MailboxSummary,
  MessageDetail,
  MessageSummary,
  ProviderSummary,
} from '@shared/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
