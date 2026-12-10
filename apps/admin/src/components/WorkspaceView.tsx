import React, { useState, useEffect, useCallback } from 'react';
import {
  ApiKeyScope,
  ApiKeyView,
  Locale,
  Organization,
  OrganizationInvite,
  OrganizationMember,
  OrganizationPlan,
  OrganizationRole,
  User,
  UserRole,
  translations,
} from '@kore-base/shared';
import { apiFetch } from '../api';
import { Building2, KeyRound, Plus, Copy, Check, Trash2, UserPlus } from 'lucide-react';

interface WorkspaceViewProps {
  token: string;
  user: User;
  locale: Locale;
}

const CLIENT_ALLOWED_SCOPES: ApiKeyScope[] = ['metrics:read', 'storage:write'];
const ADMIN_ALL_SCOPES: ApiKeyScope[] = [
  'metrics:read',
  'users:read',
  'storage:write',
  'llm:execute',
  'webhooks:trigger',
];

export const WorkspaceView: React.FC<WorkspaceViewProps> = ({ token, user, locale }) => {
  const t = translations[locale];
  const isAdmin = user.role === UserRole.ADMIN;

  // Organizations state
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string>('');
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [pendingInvites, setPendingInvites] = useState<OrganizationInvite[]>([]);
  const [orgNameInput, setOrgNameInput] = useState('');
  const [orgPlanInput, setOrgPlanInput] = useState<OrganizationPlan>('pro');
  const [inviteEmailInput, setInviteEmailInput] = useState('');
  const [inviteRoleInput, setInviteRoleInput] = useState<OrganizationRole>('member');
  const [devInviteToken, setDevInviteToken] = useState<string | null>(null);
  const [copiedInviteToken, setCopiedInviteToken] = useState(false);
  const [acceptTokenInput, setAcceptTokenInput] = useState('');
  const [orgMsg, setOrgMsg] = useState<string | null>(null);
  const [orgErr, setOrgErr] = useState<string | null>(null);
  const [orgBusy, setOrgBusy] = useState(false);

  // Scoped API Keys state
  const [apiKeys, setApiKeys] = useState<ApiKeyView[]>([]);
  const [keyNameInput, setKeyNameInput] = useState('');
  const [keyOrgId, setKeyOrgId] = useState<string>('');
  const [selectedScopes, setSelectedScopes] = useState<ApiKeyScope[]>(['metrics:read']);
  const [issuedRawKey, setIssuedRawKey] = useState<string | null>(null);
  const [copiedRawKey, setCopiedRawKey] = useState(false);
  const [keyErr, setKeyErr] = useState<string | null>(null);
  const [keyBusy, setKeyBusy] = useState(false);

  const loadOrganizations = useCallback(async () => {
    try {
      const query = isAdmin ? '?all=true' : '';
      const res = await apiFetch(`/api/organizations${query}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      const list: Organization[] = Array.isArray(data.organizations) ? data.organizations : [];
      setOrganizations(list);
      setSelectedOrgId((prev) => {
        if (prev && list.some((o) => o.id === prev)) return prev;
        return list[0]?.id || '';
      });
    } catch {
      // Keep current state on transient failure
    }
  }, [token, isAdmin]);

  const loadMembersForOrg = useCallback(
    async (orgId: string) => {
      if (!orgId) {
        setMembers([]);
        setPendingInvites([]);
        return;
      }
      try {
        const res = await apiFetch(`/api/organizations/${orgId}/members`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = await res.json();
        setMembers(Array.isArray(data.members) ? data.members : []);
        setPendingInvites(Array.isArray(data.invites) ? data.invites : []);
      } catch {
        // Ignore transient network errors
      }
    },
    [token]
  );

  const loadApiKeys = useCallback(async () => {
    try {
      const query = isAdmin ? '?all=true' : '';
      const res = await apiFetch(`/api/api-keys${query}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      setApiKeys(Array.isArray(data.apiKeys) ? data.apiKeys : []);
    } catch {
      // Ignore transient network errors
    }
  }, [token, isAdmin]);

  useEffect(() => {
    void loadOrganizations();
    void loadApiKeys();
  }, [loadOrganizations, loadApiKeys]);

  useEffect(() => {
    if (selectedOrgId) {
      void loadMembersForOrg(selectedOrgId);
    }
  }, [selectedOrgId, loadMembersForOrg]);

  const handleCreateOrganization = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgNameInput.trim()) return;
    setOrgBusy(true);
    setOrgErr(null);
    setOrgMsg(null);
    try {
      const res = await apiFetch('/api/organizations', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: orgNameInput.trim(),
          plan: orgPlanInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOrgErr(data.error || 'Failed to create organization');
      } else if (data.organization) {
        setOrgNameInput('');
        await loadOrganizations();
        setSelectedOrgId(data.organization.id);
      }
    } finally {
      setOrgBusy(false);
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrgId || !inviteEmailInput.trim()) return;
    setOrgBusy(true);
    setOrgErr(null);
    setOrgMsg(null);
    setDevInviteToken(null);
    try {
      const res = await apiFetch(`/api/organizations/${selectedOrgId}/invites`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: inviteEmailInput.trim(),
          role: inviteRoleInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOrgErr(data.error || 'Could not dispatch invite');
      } else {
        setInviteEmailInput('');
        if (typeof data.devInviteToken === 'string') {
          setDevInviteToken(data.devInviteToken);
        }
        await loadMembersForOrg(selectedOrgId);
      }
    } finally {
      setOrgBusy(false);
    }
  };

  const handleAcceptInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptTokenInput.trim()) return;
    setOrgBusy(true);
    setOrgErr(null);
    setOrgMsg(null);
    try {
      const res = await apiFetch('/api/organizations/invites/accept', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ token: acceptTokenInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOrgErr(data.error || 'Invitation token rejected');
      } else if (data.organization) {
        setAcceptTokenInput('');
        setOrgMsg(`${data.organization.name} (${data.organization.slug})`);
        await loadOrganizations();
        setSelectedOrgId(data.organization.id);
        await loadMembersForOrg(data.organization.id);
      }
    } finally {
      setOrgBusy(false);
    }
  };

  const handleRemoveMember = async (targetUserId: string) => {
    if (!selectedOrgId) return;
    setOrgBusy(true);
    setOrgErr(null);
    try {
      const res = await apiFetch(`/api/organizations/${selectedOrgId}/members/${targetUserId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setOrgErr(data.error || 'Could not remove member');
      } else {
        await loadOrganizations();
        await loadMembersForOrg(selectedOrgId);
      }
    } finally {
      setOrgBusy(false);
    }
  };

  const toggleScope = (scope: ApiKeyScope) => {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyNameInput.trim() || selectedScopes.length === 0) return;
    setKeyBusy(true);
    setKeyErr(null);
    setIssuedRawKey(null);
    try {
      const res = await apiFetch('/api/api-keys', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: keyNameInput.trim(),
          organizationId: keyOrgId || null,
          scopes: selectedScopes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setKeyErr(data.error || 'Failed to mint API key');
      } else {
        setKeyNameInput('');
        if (typeof data.rawKey === 'string') {
          setIssuedRawKey(data.rawKey);
        }
        await loadApiKeys();
      }
    } finally {
      setKeyBusy(false);
    }
  };

  const handleRevokeApiKey = async (keyId: string) => {
    setKeyBusy(true);
    setKeyErr(null);
    try {
      const res = await apiFetch(`/api/api-keys/${keyId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const data = await res.json();
        setKeyErr(data.error || 'Failed to revoke API key');
      } else {
        await loadApiKeys();
      }
    } finally {
      setKeyBusy(false);
    }
  };

  const selectedOrg = organizations.find((o) => o.id === selectedOrgId) || null;
  const canManageSelectedOrg =
    isAdmin || selectedOrg?.myRole === 'owner' || selectedOrg?.myRole === 'admin';
  const availableScopes = isAdmin ? ADMIN_ALL_SCOPES : CLIENT_ALLOWED_SCOPES;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold tracking-tight text-slate-900">{t.workspace.title}</h1>

      {/* MULTI-TENANT ORGANIZATIONS & TEAM INVITATIONS */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-slate-900" />
            <h2 className="text-sm font-bold text-slate-900">{t.workspace.orgsTitle}</h2>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {organizations.length}
          </span>
        </div>

        {orgErr && (
          <div
            role="alert"
            className="p-3 rounded-md bg-red-50 border border-red-200 text-xs font-medium text-red-700"
          >
            {orgErr}
          </div>
        )}
        {orgMsg && (
          <div
            role="status"
            className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800"
          >
            {orgMsg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Organization List, Create Org & Redeem Invite */}
          <div className="lg:col-span-5 space-y-5">
            <div className="space-y-2">
              {organizations.map((org) => {
                const active = org.id === selectedOrgId;
                return (
                  <button
                    key={org.id}
                    type="button"
                    onClick={() => setSelectedOrgId(org.id)}
                    className={`w-full text-left p-3.5 rounded-md border transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-900 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate">{org.name}</span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded ${
                          active
                            ? 'bg-slate-800 text-slate-200'
                            : 'bg-white border border-slate-200 text-slate-700'
                        }`}
                      >
                        {org.plan}
                      </span>
                    </div>
                    <div
                      className={`mt-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      <span>/{org.slug}</span>
                      <span>
                        {org.membersCount} · {org.myRole || 'admin-view'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Create Organization Form */}
            <form
              onSubmit={handleCreateOrganization}
              className="p-4 rounded-md bg-slate-50 border border-slate-200 space-y-3"
            >
              <div>
                <label
                  htmlFor="new-org-name"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {t.workspace.newOrgNameLabel}
                </label>
                <input
                  id="new-org-name"
                  type="text"
                  required
                  value={orgNameInput}
                  onChange={(e) => setOrgNameInput(e.target.value)}
                  placeholder="Acme Commerce Brasil"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
              </div>
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label
                    htmlFor="new-org-plan"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    {t.workspace.newOrgPlanLabel}
                  </label>
                  <select
                    id="new-org-plan"
                    value={orgPlanInput}
                    onChange={(e) => setOrgPlanInput(e.target.value as OrganizationPlan)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  >
                    <option value="free">Free</option>
                    <option value="pro">Pro</option>
                    <option value="enterprise">Enterprise</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={orgBusy || !orgNameInput.trim()}
                  className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.workspace.createOrgButton}</span>
                </button>
              </div>
            </form>

            {/* Redeem Organization Invitation Token */}
            <form
              onSubmit={handleAcceptInvite}
              className="p-4 rounded-md bg-slate-50 border border-slate-200 flex items-center gap-2"
            >
              <input
                type="text"
                value={acceptTokenInput}
                onChange={(e) => setAcceptTokenInput(e.target.value)}
                placeholder={t.workspace.inviteTokenPlaceholder}
                className="flex-1 px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
              />
              <button
                type="submit"
                disabled={orgBusy || !acceptTokenInput.trim()}
                className="px-3 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium rounded-md whitespace-nowrap cursor-pointer"
              >
                {t.workspace.acceptInviteButton}
              </button>
            </form>
          </div>

          {/* Right Column: Selected Organization Members & Pending Invites */}
          <div className="lg:col-span-7 space-y-5">
            {selectedOrg && (
              <>
                <div>
                  <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-200">
                    <h3 className="text-xs font-bold text-slate-900">
                      {t.workspace.membersTitle} — {selectedOrg.name}
                    </h3>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {members.length}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                    {members.map((member) => (
                      <div
                        key={member.userId}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {member.userName}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 truncate">
                            {member.userEmail}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="px-2 py-0.5 text-[11px] font-mono uppercase bg-slate-100 text-slate-800 rounded">
                            {member.role}
                          </span>
                          {(canManageSelectedOrg || member.userId === user.id) &&
                            member.role !== 'owner' && (
                              <button
                                type="button"
                                disabled={orgBusy}
                                aria-label="Remove member"
                                onClick={() => handleRemoveMember(member.userId)}
                                className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {canManageSelectedOrg && (
                  <form
                    onSubmit={handleSendInvite}
                    className="p-4 rounded-md bg-slate-50 border border-slate-200 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-6">
                        <label
                          htmlFor="org-invite-email"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          {t.workspace.inviteEmailLabel}
                        </label>
                        <input
                          id="org-invite-email"
                          type="email"
                          required
                          value={inviteEmailInput}
                          onChange={(e) => setInviteEmailInput(e.target.value)}
                          placeholder="membro@empresa.com"
                          className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label
                          htmlFor="org-invite-role"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          {t.workspace.inviteRoleLabel}
                        </label>
                        <select
                          id="org-invite-role"
                          value={inviteRoleInput}
                          onChange={(e) => setInviteRoleInput(e.target.value as OrganizationRole)}
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                        >
                          <option value="member">member</option>
                          <option value="seller">seller</option>
                          <option value="admin">admin</option>
                        </select>
                      </div>
                      <div className="sm:col-span-3">
                        <button
                          type="submit"
                          disabled={orgBusy || !inviteEmailInput.trim()}
                          className="w-full px-3 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium rounded-md inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>{t.workspace.sendInviteButton}</span>
                        </button>
                      </div>
                    </div>

                    {devInviteToken && (
                      <div className="p-2.5 rounded bg-white border border-slate-300 flex items-center justify-between gap-2">
                        <code className="text-[11px] font-mono text-slate-900 truncate tabular-nums">
                          {devInviteToken}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(devInviteToken);
                            setCopiedInviteToken(true);
                            setTimeout(() => setCopiedInviteToken(false), 1500);
                          }}
                          className="px-2 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 rounded inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          {copiedInviteToken ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>Copy</span>
                        </button>
                      </div>
                    )}
                  </form>
                )}

                {pendingInvites.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 mb-2">
                      {t.workspace.pendingInvitesTitle}
                    </h3>
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                      {pendingInvites.map((inv) => (
                        <div
                          key={inv.id}
                          className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-mono text-slate-800 truncate">{inv.email}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="px-2 py-0.5 text-[10px] font-mono uppercase bg-amber-50 text-amber-800 border border-amber-200 rounded">
                              {inv.role}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                              {new Date(inv.expiresAt).toLocaleDateString(locale)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      {/* SCOPED MACHINE API KEYS (`kb_live_...`) */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-slate-900" />
            <h2 className="text-sm font-bold text-slate-900">{t.workspace.apiKeysTitle}</h2>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">{apiKeys.length}</span>
        </div>

        {keyErr && (
          <div
            role="alert"
            className="p-3 rounded-md bg-red-50 border border-red-200 text-xs font-medium text-red-700"
          >
            {keyErr}
          </div>
        )}

        {issuedRawKey && (
          <div
            role="status"
            className="p-4 rounded-md bg-amber-50 border border-amber-300 space-y-2"
          >
            <div className="text-xs font-semibold text-amber-900">{t.workspace.rawKeyWarning}</div>
            <div className="flex items-center justify-between gap-2 bg-white border border-amber-200 rounded px-3 py-2">
              <code className="font-mono text-xs font-semibold text-slate-900 break-all tabular-nums">
                {issuedRawKey}
              </code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(issuedRawKey);
                  setCopiedRawKey(true);
                  setTimeout(() => setCopiedRawKey(false), 1500);
                }}
                className="px-2.5 py-1 text-[11px] font-medium bg-slate-900 text-white rounded inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                {copiedRawKey ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>Copy</span>
              </button>
            </div>
          </div>
        )}

        <form
          onSubmit={handleCreateApiKey}
          className="p-4 rounded-md bg-slate-50 border border-slate-200 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="new-apikey-name"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                {t.workspace.newKeyNameLabel}
              </label>
              <input
                id="new-apikey-name"
                type="text"
                required
                value={keyNameInput}
                onChange={(e) => setKeyNameInput(e.target.value)}
                placeholder="CI/CD Metrics Collector"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="new-apikey-org"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                {t.workspace.orgsTitle}
              </label>
              <select
                id="new-apikey-org"
                value={keyOrgId}
                onChange={(e) => setKeyOrgId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
              >
                <option value="">Personal / Global</option>
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name} ({org.slug})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-2">
              {t.workspace.newKeyScopesLabel}
            </span>
            <div className="flex flex-wrap gap-2">
              {availableScopes.map((scope) => {
                const checked = selectedScopes.includes(scope);
                return (
                  <label
                    key={scope}
                    className={`px-3 py-1.5 rounded-md border text-xs font-mono inline-flex items-center gap-2 cursor-pointer transition-colors ${
                      checked
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleScope(scope)}
                      className="sr-only"
                    />
                    <span>{scope}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={keyBusy || !keyNameInput.trim() || selectedScopes.length === 0}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium rounded-md inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.workspace.createKeyButton}</span>
          </button>
        </form>

        {apiKeys.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">{t.workspace.apiKeysEmpty}</p>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="px-3.5 py-2.5 font-semibold">{t.workspace.newKeyNameLabel}</th>
                  <th className="px-3.5 py-2.5 font-semibold">Prefix</th>
                  <th className="px-3.5 py-2.5 font-semibold">{t.workspace.newKeyScopesLabel}</th>
                  <th className="px-3.5 py-2.5 font-semibold">Last Used</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">{t.users.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {apiKeys.map((k) => {
                  const isRevoked = Boolean(k.revokedAt);
                  return (
                    <tr key={k.id} className={isRevoked ? 'bg-slate-50/70 opacity-60' : ''}>
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold text-slate-900">{k.name}</div>
                        <div className="font-mono text-[11px] text-slate-500">{k.ownerEmail}</div>
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-slate-800 tabular-nums">
                        {k.keyPrefix}...
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {k.scopes.map((sc) => (
                            <span
                              key={sc}
                              className="px-1.5 py-0.5 text-[10px] font-mono bg-slate-100 text-slate-800 rounded"
                            >
                              {sc}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-600 tabular-nums">
                        {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString(locale) : '—'}
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        {isRevoked ? (
                          <span className="px-2 py-0.5 text-[10px] font-mono uppercase bg-red-50 text-red-700 border border-red-200 rounded">
                            Revoked
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={keyBusy}
                            onClick={() => handleRevokeApiKey(k.id)}
                            className="px-2.5 py-1 text-[11px] font-medium bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded cursor-pointer"
                          >
                            {t.workspace.revokeKeyButton}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
