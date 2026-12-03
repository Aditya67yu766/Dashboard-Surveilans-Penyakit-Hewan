import nodemailer from "nodemailer";

export type MailProvider = "smtp" | "resend" | "none";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type MailerStatus = {
  configured: boolean;
  provider: MailProvider;
  sender: string;
  testMode: boolean;
};

export type MailAttachment = {
  filename: string;
  content: Buffer;
  contentType: string;
};

export type MailMessage = {
  to: string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  attachments?: MailAttachment[];
};

export class MailError extends Error {
  constructor(
    message: string,
    public readonly status = 502,
  ) {
    super(message);
    this.name = "MailError";
  }
}

export function getMailerStatus(): MailerStatus {
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  if (smtpUser && smtpPass) {
    return {
      configured: true,
      provider: "smtp",
      sender: process.env.SMTP_FROM?.trim() || `BVET Lampung <${smtpUser}>`,
      testMode: false,
    };
  }

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const sender = process.env.REPORT_EMAIL_FROM?.trim() || "BVET Lampung <onboarding@resend.dev>";
    return {
      configured: true,
      provider: "resend",
      sender,
      testMode: /onboarding@resend\.dev/i.test(sender),
    };
  }

  return { configured: false, provider: "none", sender: "", testMode: false };
}

export async function sendMail(message: MailMessage): Promise<{ id?: string; provider: MailProvider }> {
  const status = getMailerStatus();
  if (status.provider === "smtp") return sendSmtp(message);
  if (status.provider === "resend") return sendResend(message);
  throw new MailError("Email otomatis belum dikonfigurasi. Gunakan aplikasi email atau salin tautan.", 503);
}

async function sendSmtp(message: MailMessage) {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!user || !pass) throw new MailError("Kredensial SMTP belum lengkap.", 503);

  // SMTP_USER kadang bukan alamat email (mis. API key Mailjet/Brevo), jadi jangan
  // pernah dipakai sebagai pengirim kecuali bentuknya memang email.
  const configuredFrom = process.env.SMTP_FROM?.trim() || "";
  const from = configuredFrom || (EMAIL_RE.test(user) ? `BVET Lampung <${user}>` : "");
  if (!from) {
    throw new MailError(
      "SMTP_FROM wajib diisi dengan alamat pengirim yang sudah diverifikasi di penyedia email Anda.",
      503,
    );
  }

  const replyToCandidate = message.replyTo || process.env.REPORT_EMAIL_REPLY_TO?.trim() || "";
  const replyTo = EMAIL_RE.test(replyToCandidate) ? replyToCandidate : undefined;

  const port = Number(process.env.SMTP_PORT) || 587;
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST?.trim() || "smtp.gmail.com",
    port,
    secure,
    auth: { user, pass },
  });

  try {
    const info = await transporter.sendMail({
      from,
      to: message.to.join(", "),
      subject: message.subject,
      text: message.text,
      html: message.html,
      ...(replyTo ? { replyTo } : {}),
      ...(message.attachments?.length
        ? {
            attachments: message.attachments.map((attachment) => ({
              filename: attachment.filename,
              content: attachment.content,
              contentType: attachment.contentType,
            })),
          }
        : {}),
    });
    return { id: info.messageId, provider: "smtp" as const };
  } catch (error) {
    console.error("SMTP error:", error);
    const code = typeof error === "object" && error !== null && "code" in error ? String((error as { code?: string }).code) : "";
    const detail = error instanceof Error ? error.message : "";
    if (code === "EAUTH") {
      throw new MailError(
        "Gagal login ke server email. Periksa SMTP_USER dan SMTP_PASS (untuk Gmail gunakan App Password, untuk Mailjet gunakan API Key + Secret Key).",
      );
    }
    if (/sender|from address|not valid|not verified/i.test(detail)) {
      throw new MailError(
        `Alamat pengirim belum diverifikasi di penyedia email. Daftarkan ${from} sebagai sender yang valid, lalu coba lagi.`,
      );
    }
    throw new MailError("Gagal mengirim email melalui server SMTP. Periksa SMTP_HOST, SMTP_PORT, dan koneksi internet.");
  }
}

async function sendResend(message: MailMessage) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) throw new MailError("API key Resend belum dikonfigurasi.", 503);

  const status = getMailerStatus();
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: status.sender,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
      ...(message.replyTo ? { reply_to: message.replyTo } : {}),
      ...(message.attachments?.length
        ? {
            attachments: message.attachments.map((attachment) => ({
              filename: attachment.filename,
              content: attachment.content.toString("base64"),
              content_type: attachment.contentType,
            })),
          }
        : {}),
    }),
  });

  const result = (await response.json().catch(() => null)) as { id?: string; message?: string } | null;
  if (!response.ok) {
    console.error("Resend error:", result);
    const detail = result?.message ? `: ${result.message}` : ".";
    const messageText =
      response.status === 403
        ? "Domain pengirim belum terverifikasi di Resend. Mode uji Resend hanya dapat mengirim ke email pemilik akun. Verifikasi domain pengirim di resend.com/domains, atau kirim ke email pemilik akun Resend."
        : `Layanan email menolak pengiriman${detail}`;
    throw new MailError(messageText);
  }

  return { id: result?.id, provider: "resend" as const };
}
