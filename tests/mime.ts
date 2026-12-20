/** Builds small RFC 5322 messages for tests. */
export interface MimeOptions {
  from?: string;
  to?: string;
  subject?: string;
  messageId?: string | null;
  inReplyTo?: string;
  references?: string;
  text?: string;
  html?: string;
  headers?: Record<string, string>;
  attachments?: { filename: string; type: string; content: string; cid?: string }[];
}

export function mime(o: MimeOptions = {}): Uint8Array {
  const lines: string[] = [
    `From: ${o.from ?? 'Pat Kim <pat@customer.example>'}`,
    `To: ${o.to ?? 'support@acme.test'}`,
    `Subject: ${o.subject ?? 'Hello'}`,
    'Date: Mon, 14 Dec 2026 10:00:00 +0000',
    'MIME-Version: 1.0',
  ];
  if (o.messageId !== null)
    lines.push(
      `Message-ID: ${o.messageId ?? `<${Math.random().toString(36).slice(2)}@customer.example>`}`,
    );
  if (o.inReplyTo) lines.push(`In-Reply-To: ${o.inReplyTo}`);
  if (o.references) lines.push(`References: ${o.references}`);
  for (const [k, v] of Object.entries(o.headers ?? {})) lines.push(`${k}: ${v}`);

  const b = 'BOUNDARY42';
  lines.push(`Content-Type: multipart/mixed; boundary="${b}"`, '');
  lines.push(`--${b}`, 'Content-Type: text/plain; charset=utf-8', '', o.text ?? 'Hello there');
  if (o.html) lines.push(`--${b}`, 'Content-Type: text/html; charset=utf-8', '', o.html);
  for (const a of o.attachments ?? []) {
    lines.push(
      `--${b}`,
      `Content-Type: ${a.type}; name="${a.filename}"`,
      `Content-Disposition: ${a.cid ? 'inline' : 'attachment'}; filename="${a.filename}"`,
      ...(a.cid ? [`Content-ID: <${a.cid}>`] : []),
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(a.content).toString('base64'),
    );
  }
  lines.push(`--${b}--`, '');
  return new TextEncoder().encode(lines.join('\r\n'));
}
