import React, { useState, useRef, useEffect, useCallback } from 'react';
import { DeviceSessionView, Locale, User, UserRole, UserStatus, translations } from '@kore-base/shared';
import { apiFetch } from '../api';
import { Upload, ShieldCheck, Check, Copy, Laptop } from 'lucide-react';

interface ProfileViewProps {
  token: string;
  user: User;
  locale: Locale;
  requireAdminMfaSetup?: boolean;
  onUserUpdated: (updated: User) => void;
  onLocaleChange: (loc: Locale) => void;
  onTokenUpdated?: (newToken: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  token,
  user,
  locale,
  requireAdminMfaSetup,
  onUserUpdated,
  onLocaleChange,
  onTokenUpdated,
}) => {
  const t = translations[locale];
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  // Personal details
  const [name, setName] = useState(user.name);
  const [department, setDepartment] = useState(user.department);
  const [selectedLocale, setSelectedLocale] = useState<Locale>(user.locale || locale);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Avatar upload
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState<string | null>(null);
  const [passwordErr, setPasswordErr] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  // Email verification
  const [verifyTokenInput, setVerifyTokenInput] = useState('');
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [verifyErr, setVerifyErr] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  // TOTP 2FA setup & management
  const [mfaQrDataUrl, setMfaQrDataUrl] = useState<string | null>(null);
  const [mfaManualKey, setMfaManualKey] = useState<string | null>(null);
  const [mfaCodeInput, setMfaCodeInput] = useState('');
  const [mfaDisableInput, setMfaDisableInput] = useState('');
  const [mfaBackupCodes, setMfaBackupCodes] = useState<string[] | null>(null);
  const [copiedBackup, setCopiedBackup] = useState(false);
  const [mfaMsg, setMfaMsg] = useState<string | null>(null);
  const [mfaErr, setMfaErr] = useState<string | null>(null);
  const [mfaBusy, setMfaBusy] = useState(false);

  // Active Device Sessions
  const [sessions, setSessions] = useState<DeviceSessionView[]>([]);
  const [sessionsBusy, setSessionsBusy] = useState(false);

  const loadDeviceSessions = useCallback(async () => {
    try {
      const res = await apiFetch('/api/profile/sessions', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      setSessions(Array.isArray(data.sessions) ? data.sessions : []);
    } catch {
      // Ignore transient errors
    }
  }, [token]);

  useEffect(() => {
    void loadDeviceSessions();
  }, [loadDeviceSessions]);

  const handleRevokeSession = async (sessionId: string) => {
    setSessionsBusy(true);
    try {
      const res = await apiFetch(`/api/profile/sessions/${sessionId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        await loadDeviceSessions();
      }
    } finally {
      setSessionsBusy(false);
    }
  };

  const handleRevokeOtherSessions = async () => {
    setSessionsBusy(true);
    try {
      const res = await apiFetch('/api/profile/sessions/revoke-others', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        await loadDeviceSessions();
      }
    } finally {
      setSessionsBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    setProfileErr(null);

    try {
      const res = await apiFetch('/api/profile', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name,
          department,
          locale: selectedLocale,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setProfileErr(data.error || 'Failed to update profile');
      } else {
        onUserUpdated(data.user);
        onLocaleChange(selectedLocale);
        setProfileMsg(t.profile.savedFeedback);
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setProfileErr(null);
    setProfileMsg(null);

    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Read error'));
        reader.readAsDataURL(file);
      });

      const res = await apiFetch('/api/storage/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type,
          dataBase64,
          scope: 'avatar',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setProfileErr(data.error || 'Avatar upload rejected');
      } else if (data.user) {
        onUserUpdated(data.user);
        setProfileMsg(t.profile.savedFeedback);
      }
    } catch {
      setProfileErr('Failed to upload avatar');
    } finally {
      setUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    setUploadingAvatar(true);
    setProfileErr(null);
    try {
      const res = await apiFetch('/api/profile', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ avatarUrl: null }),
      });
      const data = await res.json();
      if (res.ok && data.user) {
        onUserUpdated(data.user);
      }
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    setPasswordMsg(null);
    setPasswordErr(null);

    try {
      const res = await apiFetch('/api/profile/password', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPasswordErr(data.error || 'Password update failed');
      } else {
        if (typeof data.token === 'string') {
          onTokenUpdated?.(data.token);
        }
        setCurrentPassword('');
        setNewPassword('');
        setPasswordMsg(t.profile.passwordUpdatedFeedback);
      }
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSendVerification = async () => {
    setVerifying(true);
    setVerifyErr(null);
    setVerifyMsg(null);
    try {
      const res = await apiFetch('/api/profile/send-verification', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setVerifyErr(data.error || 'Could not send verification token');
      } else {
        setVerifyMsg('Verification code dispatched.');
        if (typeof data.devPreviewToken === 'string') {
          setVerifyTokenInput(data.devPreviewToken);
        }
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleConfirmVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyTokenInput.trim()) return;
    setVerifying(true);
    setVerifyErr(null);
    try {
      const res = await apiFetch('/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: verifyTokenInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setVerifyErr(data.error || 'Invalid verification code');
      } else if (data.user) {
        onUserUpdated(data.user);
        setVerifyTokenInput('');
        setVerifyMsg(t.profile.emailVerifiedBadge);
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleStartMfaSetup = async () => {
    setMfaBusy(true);
    setMfaErr(null);
    setMfaMsg(null);
    setMfaBackupCodes(null);
    try {
      const res = await apiFetch('/api/profile/2fa/setup', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setMfaErr(data.error || 'Failed to start 2FA setup');
      } else {
        setMfaQrDataUrl(data.qrDataUrl);
        setMfaManualKey(data.manualKey);
        setMfaCodeInput('');
      }
    } finally {
      setMfaBusy(false);
    }
  };

  const handleEnableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaBusy(true);
    setMfaErr(null);
    try {
      const res = await apiFetch('/api/profile/2fa/enable', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ code: mfaCodeInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMfaErr(data.error || 'Invalid 2FA code');
      } else {
        if (typeof data.token === 'string') {
          onTokenUpdated?.(data.token);
        }
        if (data.user) {
          onUserUpdated(data.user);
        }
        setMfaQrDataUrl(null);
        setMfaManualKey(null);
        setMfaCodeInput('');
        setMfaBackupCodes(data.backupCodes || []);
        setMfaMsg(t.profile.mfaEnabledBadge);
      }
    } finally {
      setMfaBusy(false);
    }
  };

  const handleDisableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaBusy(true);
    setMfaErr(null);
    setMfaMsg(null);
    try {
      const res = await apiFetch('/api/profile/2fa/disable', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ code: mfaDisableInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMfaErr(data.error || 'Could not disable 2FA');
      } else {
        if (typeof data.token === 'string') {
          onTokenUpdated?.(data.token);
        }
        if (data.user) {
          onUserUpdated(data.user);
        }
        setMfaDisableInput('');
        setMfaBackupCodes(null);
        setMfaMsg(t.profile.mfaDisabledBadge);
      }
    } finally {
      setMfaBusy(false);
    }
  };

  const initials = user.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-6 max-w-5xl">
      <h1 className="text-xl font-bold tracking-tight text-slate-900">{t.profile.title}</h1>

      {requireAdminMfaSetup && !user.twoFactorEnabled && (
        <div
          role="alert"
          className="p-3.5 rounded-md bg-amber-50 border border-amber-300 text-xs font-medium text-amber-900"
        >
          {t.profile.mfaAdminRequiredWarning}
        </div>
      )}

      {/* AVATAR & EMAIL VERIFICATION STRIP */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <h2 className="text-sm font-bold text-slate-900 pb-4 mb-4 border-b border-slate-200">
            {t.profile.avatarSectionTitle}
          </h2>
          <div className="flex items-center gap-4">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.name}
                className="w-14 h-14 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-slate-900 text-white flex items-center justify-center font-mono text-sm font-bold shrink-0">
                {initials}
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleAvatarSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={() => avatarInputRef.current?.click()}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t.profile.uploadAvatarButton}</span>
                </button>
                {user.avatarUrl && (
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={handleRemoveAvatar}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-md cursor-pointer"
                  >
                    {t.profile.removeAvatarButton}
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-500">{t.profile.avatarFormatHint}</p>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">{t.profile.emailVerificationTitle}</h2>
            <span
              className={`px-2 py-0.5 text-[11px] font-medium rounded ${
                user.emailVerified
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {user.emailVerified ? t.profile.emailVerifiedBadge : t.profile.emailPendingBadge}
            </span>
          </div>

          {verifyErr && <p className="text-xs text-red-700 mb-2">{verifyErr}</p>}
          {verifyMsg && <p className="text-xs text-emerald-800 mb-2">{verifyMsg}</p>}

          {user.emailVerified ? (
            <div className="text-xs text-slate-600 space-y-1">
              <div className="font-mono text-slate-900">{user.email}</div>
              {user.oauthProviders?.length > 0 && (
                <div className="text-[11px] text-slate-500">
                  OAuth: <span className="font-mono uppercase">{user.oauthProviders.join(', ')}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                disabled={verifying}
                onClick={handleSendVerification}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium rounded-md cursor-pointer"
              >
                {t.profile.sendVerificationButton}
              </button>
              <form onSubmit={handleConfirmVerification} className="flex items-center gap-2">
                <input
                  type="text"
                  value={verifyTokenInput}
                  onChange={(e) => setVerifyTokenInput(e.target.value)}
                  placeholder={t.profile.verifyCodePlaceholder}
                  className="flex-1 px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
                <button
                  type="submit"
                  disabled={verifying || !verifyTokenInput.trim()}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium rounded-md cursor-pointer"
                >
                  {t.profile.confirmVerifyButton}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* TOTP 2FA / MFA CARD */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-slate-900" />
            <h2 className="text-sm font-bold text-slate-900">{t.profile.mfaSectionTitle}</h2>
          </div>
          <span
            className={`px-2.5 py-0.5 text-[11px] font-semibold rounded ${
              user.twoFactorEnabled
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {user.twoFactorEnabled ? t.profile.mfaEnabledBadge : t.profile.mfaDisabledBadge}
          </span>
        </div>

        {mfaErr && (
          <div
            role="alert"
            className="p-3 rounded-md bg-red-50 border border-red-200 text-xs font-medium text-red-700"
          >
            {mfaErr}
          </div>
        )}
        {mfaMsg && (
          <div
            role="status"
            className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800"
          >
            {mfaMsg}
          </div>
        )}

        {mfaBackupCodes && mfaBackupCodes.length > 0 && (
          <div className="p-4 rounded-md bg-slate-50 border border-slate-300 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-900">{t.profile.mfaBackupCodesTitle}</div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(mfaBackupCodes.join('\n'));
                  setCopiedBackup(true);
                  setTimeout(() => setCopiedBackup(false), 1500);
                }}
                className="px-2.5 py-1 text-[11px] font-medium bg-white border border-slate-300 rounded inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedBackup ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>Copy</span>
              </button>
            </div>
            <p className="text-xs text-slate-600">{t.profile.mfaBackupCodesWarning}</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {mfaBackupCodes.map((code) => (
                <code
                  key={code}
                  className="px-2.5 py-1.5 bg-white border border-slate-200 rounded text-center font-mono text-xs font-semibold text-slate-900 tabular-nums"
                >
                  {code}
                </code>
              ))}
            </div>
          </div>
        )}

        {!user.twoFactorEnabled && !mfaQrDataUrl && (
          <button
            type="button"
            disabled={mfaBusy}
            onClick={handleStartMfaSetup}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium rounded-md transition-colors cursor-pointer"
          >
            {t.profile.mfaStartSetupButton}
          </button>
        )}

        {!user.twoFactorEnabled && mfaQrDataUrl && mfaManualKey && (
          <div className="flex flex-col sm:flex-row items-start gap-6 pt-2">
            <img
              src={mfaQrDataUrl}
              alt="TOTP 2FA QR Code"
              className="w-40 h-40 border border-slate-200 rounded-md p-2 bg-white shrink-0"
            />
            <form onSubmit={handleEnableMfa} className="space-y-3 flex-1 max-w-md">
              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1">
                  {t.profile.mfaManualKeyLabel}
                </span>
                <code className="block px-3 py-2 bg-slate-100 border border-slate-200 rounded font-mono text-xs text-slate-900 break-all">
                  {mfaManualKey}
                </code>
              </div>
              <div>
                <label
                  htmlFor="mfa-confirm-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {t.profile.mfaConfirmCodeLabel}
                </label>
                <input
                  id="mfa-confirm-input"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={mfaCodeInput}
                  onChange={(e) => setMfaCodeInput(e.target.value)}
                  placeholder="000000"
                  className="w-44 px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
              </div>
              <button
                type="submit"
                disabled={mfaBusy}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium rounded-md cursor-pointer"
              >
                {t.profile.mfaEnableButton}
              </button>
            </form>
          </div>
        )}

        {user.twoFactorEnabled && (
          <form onSubmit={handleDisableMfa} className="flex flex-wrap items-end gap-3 pt-1">
            <div>
              <label
                htmlFor="mfa-disable-input"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                {t.auth.mfaCodeLabel} / {t.profile.currentPasswordLabel}
              </label>
              <input
                id="mfa-disable-input"
                type="password"
                required
                value={mfaDisableInput}
                onChange={(e) => setMfaDisableInput(e.target.value)}
                className="w-64 px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
              />
            </div>
            <button
              type="submit"
              disabled={mfaBusy}
              className="px-4 py-2 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-medium rounded-md cursor-pointer"
            >
              {t.profile.mfaDisableButton}
            </button>
          </form>
        )}
      </div>

      {/* PERSONAL DATA & PASSWORD */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <h2 className="text-sm font-bold text-slate-900 pb-4 mb-4 border-b border-slate-200">
            {t.profile.personalDataTitle}
          </h2>

          {profileMsg && (
            <div
              role="status"
              className="mb-4 p-3 rounded-md bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800"
            >
              {profileMsg}
            </div>
          )}
          {profileErr && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-md bg-red-50 border border-red-200 text-xs font-medium text-red-700"
            >
              {profileErr}
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label
                htmlFor="profile-name"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                {t.auth.nameLabel}
              </label>
              <input
                id="profile-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="profile-email"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                {t.auth.emailLabel}
              </label>
              <input
                id="profile-email"
                type="email"
                disabled
                value={user.email}
                className="w-full px-3.5 py-2 text-xs font-mono bg-slate-100 border border-slate-200 text-slate-500 rounded-md cursor-not-allowed"
              />
            </div>

            <div>
              <label
                htmlFor="profile-dept"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                {t.auth.departmentLabel}
              </label>
              <input
                id="profile-dept"
                type="text"
                required
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3.5 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="profile-locale"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                {t.profile.languageLabel}
              </label>
              <select
                id="profile-locale"
                value={selectedLocale}
                onChange={(e) => setSelectedLocale(e.target.value as Locale)}
                className="w-full px-3.5 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
              >
                <option value="pt-BR">Português (PT-BR)</option>
                <option value="es">Español (ES)</option>
                <option value="en">English (EN)</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium rounded-md transition-colors cursor-pointer"
            >
              {t.profile.saveProfileButton}
            </button>
          </form>
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <h2 className="text-sm font-bold text-slate-900 pb-4 mb-4 border-b border-slate-200">
              {t.profile.securityPasswordTitle}
            </h2>

            {passwordMsg && (
              <div
                role="status"
                className="mb-4 p-3 rounded-md bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800"
              >
                {passwordMsg}
              </div>
            )}
            {passwordErr && (
              <div
                role="alert"
                className="mb-4 p-3 rounded-md bg-red-50 border border-red-200 text-xs font-medium text-red-700"
              >
                {passwordErr}
              </div>
            )}

            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <div>
                <label
                  htmlFor="profile-current-password"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  {t.profile.currentPasswordLabel}
                </label>
                <input
                  id="profile-current-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-new-password"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  {t.profile.newPasswordLabel}
                </label>
                <input
                  id="profile-new-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={10}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={savingPassword}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium rounded-md transition-colors cursor-pointer"
              >
                {t.profile.updatePasswordButton}
              </button>
            </form>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <h2 className="text-sm font-bold text-slate-900 pb-4 mb-4 border-b border-slate-200">
              {t.profile.sessionTokenTitle}
            </h2>

            <dl className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">{t.profile.userIdLabel}</dt>
                <dd className="font-mono text-slate-900 tabular-nums">{user.id}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">{t.profile.roleLabel}</dt>
                <dd className="font-medium text-slate-900">
                  {user.role === UserRole.ADMIN ? t.nav.roleAdmin : t.nav.roleClient}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">{t.profile.statusLabel}</dt>
                <dd className="font-medium text-emerald-700">
                  {user.status === UserStatus.ACTIVE
                    ? t.users.statusActive
                    : t.users.statusSuspended}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">{t.profile.lastLoginLabel}</dt>
                <dd className="font-mono text-slate-700 tabular-nums">
                  {user.lastLoginAt
                    ? new Date(user.lastLoginAt).toLocaleString(locale)
                    : '—'}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      {/* ACTIVE DEVICE SESSIONS & REFRESH TOKEN ROTATION */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <Laptop className="w-4 h-4 text-slate-900" />
            <h2 className="text-sm font-bold text-slate-900">{t.profile.sessionsTitle}</h2>
          </div>
          {sessions.some((s) => !s.isCurrent) && (
            <button
              type="button"
              disabled={sessionsBusy}
              onClick={handleRevokeOtherSessions}
              className="px-3 py-1.5 bg-red-50 hover:bg-red-100 disabled:opacity-60 text-red-700 border border-red-200 text-xs font-medium rounded-md cursor-pointer"
            >
              {t.profile.revokeOtherSessionsButton}
            </button>
          )}
        </div>

        {sessions.length === 0 ? (
          <p className="text-xs text-slate-500">{t.profile.sessionsEmpty}</p>
        ) : (
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="px-4 py-3 flex items-center justify-between gap-4 flex-wrap text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-slate-900">{s.deviceLabel}</span>
                    {s.isCurrent && (
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded">
                        {t.profile.currentDeviceBadge}
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                    IP {s.ipAddress} · {new Date(s.lastActiveAt).toLocaleString(locale)}
                  </div>
                </div>

                {!s.isCurrent && (
                  <button
                    type="button"
                    disabled={sessionsBusy}
                    onClick={() => handleRevokeSession(s.id)}
                    className="px-2.5 py-1 text-[11px] font-medium bg-slate-100 hover:bg-red-50 hover:text-red-700 text-slate-700 border border-slate-200 rounded transition-colors cursor-pointer"
                  >
                    {t.profile.revokeSessionButton}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
