import { env } from '../config/env';
import { queueCacheManager } from '../infra/queue-cache';
import { escapeHtml, maskEmail } from '../security/crypto-shield';

export interface DispatchedEmail {
  id: string;
  to: string;
  subject: string;
  provider: 'resend' | 'smtp';
  status: 'sent' | 'simulated-dev';
  sentAt: string;
}

export interface MailDispatchOutcome {
  provider: 'resend' | 'smtp';
  status: 'sent' | 'simulated-dev';
  jobId: string;
}

class MailDeliveryService {
  private sentEmails: DispatchedEmail[] = [];
  private totalSent = 0;

  private async dispatchHtmlEmail(params: {
    jobName: string;
    to: string;
    subject: string;
    htmlBody: string;
  }): Promise<MailDispatchOutcome> {
    const provider = env.MAIL_PROVIDER;
    const job = queueCacheManager.enqueueJob({
      queueName: 'email-dispatch',
      name: params.jobName,
      payload: {
        to: maskEmail(params.to),
        provider,
        from: env.MAIL_FROM,
      },
    });

    let deliveryStatus: 'sent' | 'simulated-dev' = 'simulated-dev';

    if (provider === 'resend' && env.RESEND_API_KEY) {
      try {
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: env.MAIL_FROM,
            to: [params.to],
            subject: params.subject,
            html: params.htmlBody,
          }),
          signal: AbortSignal.timeout(env.MAIL_TIMEOUT_MS),
        });
        if (response.ok) {
          deliveryStatus = 'sent';
        } else {
          console.error(`[mail] Resend responded with HTTP ${response.status}`);
        }
      } catch (err) {
        console.error('[mail] Resend delivery failed', err instanceof Error ? err.message : err);
        deliveryStatus = 'simulated-dev';
      }
    }

    this.sentEmails.unshift({
      id: job.id,
      to: maskEmail(params.to),
      subject: params.subject,
      provider,
      status: deliveryStatus,
      sentAt: new Date().toISOString(),
    });
    if (this.sentEmails.length > 100) {
      this.sentEmails.length = 100;
    }
    this.totalSent += 1;

    return {
      provider,
      status: deliveryStatus,
      jobId: job.id,
    };
  }

  public async sendPasswordRecoveryEmail(params: {
    to: string;
    userName: string;
    rawToken: string;
  }): Promise<MailDispatchOutcome> {
    return this.dispatchHtmlEmail({
      jobName: 'password-recovery-email',
      to: params.to,
      subject: 'Kore Base — Password Recovery Token',
      htmlBody: `
        <div style="font-family: sans-serif; color: #0f172a; max-width: 520px;">
          <h2 style="margin-bottom: 8px;">Password Recovery</h2>
          <p>Hello ${escapeHtml(params.userName)},</p>
          <p>Use the recovery token below to reset your password on the sign-in screen:</p>
          <pre style="background: #f1f5f9; padding: 12px; border-radius: 6px; font-weight: 600;">${escapeHtml(params.rawToken)}</pre>
          <p style="font-size: 12px; color: #64748b;">This token expires in 30 minutes.</p>
        </div>
      `,
    });
  }

  public async sendEmailVerification(params: {
    to: string;
    userName: string;
    rawToken: string;
    verifyUrl: string;
  }): Promise<MailDispatchOutcome> {
    return this.dispatchHtmlEmail({
      jobName: 'email-verification',
      to: params.to,
      subject: 'Kore Base — Confirm Your Email Address',
      htmlBody: `
        <div style="font-family: sans-serif; color: #0f172a; max-width: 520px;">
          <h2 style="margin-bottom: 8px;">Confirm Email Address</h2>
          <p>Hello ${escapeHtml(params.userName)},</p>
          <p>Confirm your email address by clicking the link below or pasting the verification token in your profile:</p>
          <p><a href="${escapeHtml(params.verifyUrl)}" style="display:inline-block;background:#0f172a;color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px;font-weight:600;">Verify Email</a></p>
          <pre style="background: #f1f5f9; padding: 12px; border-radius: 6px; font-weight: 600;">${escapeHtml(params.rawToken)}</pre>
          <p style="font-size: 12px; color: #64748b;">This token expires in 30 minutes.</p>
        </div>
      `,
    });
  }

  public async sendMagicLinkEmail(params: {
    to: string;
    userName: string;
    rawToken: string;
    magicUrl: string;
  }): Promise<MailDispatchOutcome> {
    return this.dispatchHtmlEmail({
      jobName: 'magic-link-signin',
      to: params.to,
      subject: 'Kore Base — One-Click Sign-In Link',
      htmlBody: `
        <div style="font-family: sans-serif; color: #0f172a; max-width: 520px;">
          <h2 style="margin-bottom: 8px;">Instant Sign-In</h2>
          <p>Hello ${escapeHtml(params.userName)},</p>
          <p>Click the button below to sign in to Kore Base without a password, or paste the one-time token:</p>
          <p><a href="${escapeHtml(params.magicUrl)}" style="display:inline-block;background:#0f172a;color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px;font-weight:600;">Sign In to Kore Base</a></p>
          <pre style="background: #f1f5f9; padding: 12px; border-radius: 6px; font-weight: 600;">${escapeHtml(params.rawToken)}</pre>
          <p style="font-size: 12px; color: #64748b;">This single-use link expires in 15 minutes.</p>
        </div>
      `,
    });
  }

  public async sendOrganizationInviteEmail(params: {
    to: string;
    organizationName: string;
    invitedByEmail: string;
    role: string;
    rawToken: string;
  }): Promise<MailDispatchOutcome> {
    return this.dispatchHtmlEmail({
      jobName: 'organization-invite',
      to: params.to,
      subject: `Kore Base — Invitation to ${params.organizationName}`,
      htmlBody: `
        <div style="font-family: sans-serif; color: #0f172a; max-width: 520px;">
          <h2 style="margin-bottom: 8px;">Workspace Invitation</h2>
          <p>${escapeHtml(params.invitedByEmail)} invited you to join <strong>${escapeHtml(params.organizationName)}</strong> as <code>${escapeHtml(params.role)}</code>.</p>
          <p>Sign in to Kore Base and redeem the invitation token below in the Organizations &amp; API workspace:</p>
          <pre style="background: #f1f5f9; padding: 12px; border-radius: 6px; font-weight: 600;">${escapeHtml(params.rawToken)}</pre>
          <p style="font-size: 12px; color: #64748b;">This invitation expires in 7 days.</p>
        </div>
      `,
    });
  }

  public getSentCount(): number {
    return this.totalSent;
  }
}

export const mailService = new MailDeliveryService();
