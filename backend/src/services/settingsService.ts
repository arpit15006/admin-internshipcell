import type { Settings, UpdateSettingsInput } from '@admin/shared';
import { repos } from '../repositories';
import { recordAudit } from './auditService';
import { emailProvider } from '../email/provider';
import type { ActorContext } from './context';

export async function getSettings(): Promise<Settings> {
  const s = await repos.settings.get();
  // Never expose the stored SMTP password.
  return { ...s, email: { ...s.email, smtpPassword: s.email.smtpPassword ? '********' : '' } };
}

export async function updateSettings(actor: ActorContext, input: UpdateSettingsInput): Promise<Settings> {
  const previous = await repos.settings.get();

  const patch: UpdateSettingsInput = { ...input };
  // A blank or masked password means "keep the stored one". The form shows the
  // field empty with "(unchanged)", so saving the card to change only the From
  // address or the port used to send "" and wipe the Gmail App Password: every
  // portal then fell back to the env SMTP, or stopped sending, without a word.
  if (patch.email) {
    const pw = patch.email.smtpPassword;
    if (pw === undefined || pw.trim() === '' || pw === '********') {
      patch.email = { ...patch.email };
      delete patch.email.smtpPassword;
    }
  }

  const updated = await repos.settings.update(patch as Partial<Settings>);

  // The mail transport is pooled and cached, so new credentials would not take
  // effect until a restart. Drop it here and the next email rebuilds from what
  // was just saved — which is what an administrator pressing Save expects.
  if (patch.email) emailProvider.reset();

  await recordAudit({
    actor,
    action: 'SETTINGS_UPDATED',
    entity: 'settings',
    entityId: 'settings',
    previousValue: { ...previous, email: { ...previous.email, smtpPassword: '***' } },
    newValue: { ...updated, email: { ...updated.email, smtpPassword: '***' } },
  });
  return { ...updated, email: { ...updated.email, smtpPassword: updated.email.smtpPassword ? '********' : '' } };
}
