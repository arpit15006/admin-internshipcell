import type { Settings, UpdateSettingsInput } from '@admin/shared';
import { repos } from '../repositories';
import { sanitizeText } from '../utils/sanitize';
import { recordAudit } from './auditService';
import type { ActorContext } from './context';

export async function getSettings(): Promise<Settings> {
  const s = await repos.settings.get();
  // Never expose the stored SMTP password.
  return { ...s, email: { ...s.email, smtpPassword: s.email.smtpPassword ? '********' : '' } };
}

export async function updateSettings(actor: ActorContext, input: UpdateSettingsInput): Promise<Settings> {
  const previous = await repos.settings.get();

  // Sanitize free-text fields.
  const patch: UpdateSettingsInput = { ...input };
  if (patch.general) {
    patch.general = {
      ...patch.general,
      portalName: patch.general.portalName !== undefined ? sanitizeText(patch.general.portalName) : undefined,
      organizationName: patch.general.organizationName !== undefined ? sanitizeText(patch.general.organizationName) : undefined,
    };
  }
  // Ignore a masked password ('********') so we don't overwrite the real one.
  if (patch.email?.smtpPassword === '********') {
    delete patch.email.smtpPassword;
  }

  const updated = await repos.settings.update(patch as Partial<Settings>);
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
