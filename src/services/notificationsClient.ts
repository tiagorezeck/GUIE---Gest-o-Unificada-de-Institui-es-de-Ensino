import { buildAuthHeaders } from './sessionToken';

export interface NotificationChannelStatus {
  ok: boolean;
  smtpConfigured: boolean;
  whatsappConfigured: boolean;
}

export interface ServerSendRecipient {
  name: string;
  contact: string;
}

export interface ServerSendResultItem {
  name: string;
  contact: string;
  status: 'Enviado' | 'Na fila' | 'Falha';
  messageId?: string;
  error?: string;
}

export interface ServerSendResponse {
  ok: boolean;
  requiresExternalConfig?: boolean;
  channel?: 'WhatsApp' | 'Email';
  sentCount?: number;
  queuedCount?: number;
  failedCount?: number;
  results?: ServerSendResultItem[];
  error?: string;
}

export async function getNotificationsChannelStatus(): Promise<NotificationChannelStatus> {
  try {
    const res = await fetch('/api/notifications?action=status', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...buildAuthHeaders(),
      },
    });
    if (!res.ok) {
      return { ok: false, smtpConfigured: false, whatsappConfigured: false };
    }
    const data = await res.json();
    return {
      ok: Boolean(data?.ok),
      smtpConfigured: Boolean(data?.smtpConfigured),
      whatsappConfigured: Boolean(data?.whatsappConfigured),
    };
  } catch {
    return { ok: false, smtpConfigured: false, whatsappConfigured: false };
  }
}

export async function sendNotificationViaServer(payload: {
  channel: 'WhatsApp' | 'Email';
  subject?: string;
  schoolName?: string;
  message: string;
  recipientName?: string;
  recipientContact?: string;
  recipients?: ServerSendRecipient[];
  queueIfOffline?: boolean;
}): Promise<ServerSendResponse> {
  try {
    const res = await fetch('/api/notifications', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...buildAuthHeaders(),
      },
      body: JSON.stringify({
        action: 'send',
        ...payload,
      }),
    });
    const data = (await res.json().catch(() => null)) as ServerSendResponse | null;
    if (!data) {
      return { ok: false, error: `Falha HTTP ${res.status} ao comunicar com o servidor de envios.` };
    }
    return data;
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Sem conexão com o servidor de notificações.',
    };
  }
}
