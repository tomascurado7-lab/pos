import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  clearGoogleContactsToken,
  connectGoogleContacts,
  getGoogleContactsToken,
} from '../../lib/firebase';
import {
  createGoogleContact,
  deleteGoogleContact,
  getMyGoogleProfile,
  GoogleContactsApiError,
  GoogleContactsAuthError,
  listDirectoryContacts,
  listMyContacts,
  listOtherContacts,
  normalizeEmailKey,
  normalizePhoneKey,
  updateGoogleContact,
  type GoogleContactDraft,
  type GoogleContactPerson,
  type GoogleContactSource,
  type GoogleProfileSummary,
} from '../../lib/googleContactsApi';
import { saveCustomer } from '../../lib/posService';
import type { Customer, Organization } from '../../types/pos';

export interface GoogleActionConfirmation {
  kind: 'create' | 'update' | 'delete' | 'export';
  title: string;
  description: string;
  confirmLabel: string;
  details: { label: string; value: string }[];
  onConfirm: () => Promise<void>;
}

export const ConfirmGoogleActionModal: React.FC<{
  action: GoogleActionConfirmation | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({ action, busy, onCancel, onConfirm }) => {
  if (!action) return null;
  const isDelete = action.kind === 'delete';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="google-confirm-title"
    >
      <div className="animate-modal-in w-full max-w-md max-h-[90dvh] overflow-y-auto scroll-contain rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl">
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div
              className={`shrink-0 w-10 h-10 rounded-xl flex items-center justify-center ${
                isDelete
                  ? 'bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400'
                  : 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3
                id="google-confirm-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                {action.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {action.description}
              </p>
            </div>
          </div>

          {action.details.length > 0 && (
            <dl className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {action.details.map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400 shrink-0">{item.label}</dt>
                  <dd className="font-medium text-slate-900 dark:text-slate-100 text-right truncate">
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {isDelete && (
            <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
              Esta ação elimina permanentemente o contacto da sua conta Google e não pode ser desfeita.
            </p>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="press-scale min-h-[42px] sm:min-h-[38px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onConfirm}
              className={`press-scale min-h-[42px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white disabled:opacity-50 ${
                isDelete
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white'
              }`}
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {action.confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const GoogleConnectButton: React.FC<{
  label?: string;
  loading?: boolean;
  onClick: () => void;
}> = ({ label = 'Continuar com Google', loading = false, onClick }) => (
  <button
    type="button"
    disabled={loading}
    onClick={onClick}
    className="press-scale inline-flex items-center justify-center gap-3 min-h-[44px] px-5 py-2.5 rounded-full bg-white hover:bg-[#f8faff] active:bg-[#eff4ff] text-[#1f1f1f] border border-[#747775]/60 shadow-xs text-sm font-medium transition-colors disabled:opacity-60"
  >
    {loading ? (
      <Loader2 className="w-4 h-4 animate-spin text-[#4285F4]" />
    ) : (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 48 48"
        className="w-4 h-4 shrink-0"
        aria-hidden="true"
      >
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
        <path fill="none" d="M0 0h48v48H0z" />
      </svg>
    )}
    <span>{loading ? 'A conectar...' : label}</span>
  </button>
);

const SOURCE_TABS: { id: GoogleContactSource; label: string }[] = [
  { id: 'connections', label: 'Os meus contactos' },
  { id: 'other', label: 'Outros contactos' },
  { id: 'directory', label: 'Diretório' },
];

const EMPTY_DRAFT: GoogleContactDraft = {
  name: '',
  phone: '',
  email: '',
  address: '',
  organization: '',
  notes: '',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface GoogleContactsPanelProps {
  org: Organization;
  customers: Customer[];
  onRefreshCustomers: () => Promise<void>;
  onRequestConfirmation: (action: GoogleActionConfirmation) => void;
  refreshSignal: number;
}

export const GoogleContactsPanel: React.FC<GoogleContactsPanelProps> = ({
  org,
  customers,
  onRefreshCustomers,
  onRequestConfirmation,
  refreshSignal,
}) => {
  const [token, setToken] = useState<string | null>(() => getGoogleContactsToken());
  const [connecting, setConnecting] = useState(false);
  const [profile, setProfile] = useState<GoogleProfileSummary | null>(null);
  const [source, setSource] = useState<GoogleContactSource>('connections');
  const [contacts, setContacts] = useState<GoogleContactPerson[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsReauth, setNeedsReauth] = useState(false);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'info' | 'error'; text: string } | null>(
    null,
  );

  // Create / edit contact form modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPerson, setEditingPerson] = useState<GoogleContactPerson | null>(null);
  const [draft, setDraft] = useState<GoogleContactDraft>(EMPTY_DRAFT);

  const existingKeys = useMemo(() => {
    const phones = new Set<string>();
    const emails = new Set<string>();
    for (const c of customers) {
      const p = normalizePhoneKey(c.phone);
      const e = normalizeEmailKey(c.email);
      if (p) phones.add(p);
      if (e) emails.add(e);
    }
    return { phones, emails };
  }, [customers]);

  const isAlreadyInPos = useCallback(
    (person: GoogleContactPerson) => {
      const phoneMatch = person.allPhones.some((p) => {
        const key = normalizePhoneKey(p);
        return key.length >= 6 && existingKeys.phones.has(key);
      });
      const emailMatch = person.allEmails.some((e) => {
        const key = normalizeEmailKey(e);
        return Boolean(key) && existingKeys.emails.has(key);
      });
      return phoneMatch || emailMatch;
    },
    [existingKeys],
  );

  const handleAuthFailure = useCallback((message?: string) => {
    clearGoogleContactsToken();
    setToken(null);
    setProfile(null);
    setContacts([]);
    setSelected(new Set());
    setNeedsReauth(true);
    setErrorMsg(
      message || 'A autorização do Google expirou. Volte a conectar a sua conta para continuar.',
    );
  }, []);

  const fetchSource = useCallback(
    async (activeToken: string, targetSource: GoogleContactSource) => {
      setLoading(true);
      setErrorMsg(null);
      setNeedsReauth(false);
      setSelected(new Set());
      try {
        const list =
          targetSource === 'connections'
            ? await listMyContacts(activeToken)
            : targetSource === 'other'
              ? await listOtherContacts(activeToken)
              : await listDirectoryContacts(activeToken);
        setContacts(list);
      } catch (err) {
        if (err instanceof GoogleContactsAuthError) {
          handleAuthFailure(err.message);
          return;
        }
        setContacts([]);
        if (err instanceof GoogleContactsApiError && err.status === 403 && targetSource === 'directory') {
          setErrorMsg(
            'O diretório empresarial está disponível apenas para contas Google Workspace da sua organização.',
          );
        } else {
          setErrorMsg(
            err instanceof Error ? err.message : 'Não foi possível carregar os contactos Google.',
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [handleAuthFailure],
  );

  useEffect(() => {
    if (!token) return;
    let active = true;
    void getMyGoogleProfile(token)
      .then((p) => {
        if (active) setProfile(p);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof GoogleContactsAuthError) {
          handleAuthFailure(err.message);
        }
      });
    return () => {
      active = false;
    };
  }, [token, handleAuthFailure]);

  useEffect(() => {
    if (!token) return;
    void fetchSource(token, source);
  }, [token, source, refreshSignal, fetchSource]);

  const handleConnect = async () => {
    setConnecting(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await connectGoogleContacts();
      setToken(res.accessToken);
      setNeedsReauth(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('popup') || msg.toLowerCase().includes('closed')) {
        setErrorMsg('A janela de ligação foi fechada ou bloqueada. Permita pop-ups e tente novamente.');
      } else {
        setErrorMsg('Não foi possível conectar ao Google Contactos. Tente novamente.');
      }
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = () => {
    clearGoogleContactsToken();
    setToken(null);
    setProfile(null);
    setContacts([]);
    setSelected(new Set());
    setErrorMsg(null);
    setNeedsReauth(false);
    setNotice({ kind: 'info', text: 'Google Contactos desconectado desta sessão.' });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (p) =>
        p.displayName.toLowerCase().includes(q) ||
        p.allEmails.some((e) => e.toLowerCase().includes(q)) ||
        p.allPhones.some((ph) => ph.toLowerCase().includes(q)) ||
        (p.organization || '').toLowerCase().includes(q),
    );
  }, [contacts, search]);

  const toggleSelect = (resourceName: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(resourceName)) next.delete(resourceName);
      else next.add(resourceName);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    const importable = filtered.filter((p) => !isAlreadyInPos(p));
    if (importable.length === 0) return;
    const allSelected = importable.every((p) => selected.has(p.resourceName));
    if (allSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(importable.map((p) => p.resourceName)));
    }
  };

  const importPersonsToPos = async (list: GoogleContactPerson[]) => {
    if (list.length === 0) return;
    setImporting(true);
    setNotice(null);
    let imported = 0;
    let skipped = 0;
    try {
      for (const person of list) {
        if (isAlreadyInPos(person)) {
          skipped += 1;
          continue;
        }
        await saveCustomer(org.id, {
          name: person.displayName,
          phone: person.phone || '',
          email: person.email || '',
          address: person.address || '',
          nuit: '',
          notes: person.organization
            ? `Importado do Google Contactos · ${person.organization}`
            : 'Importado do Google Contactos',
          points: 0,
          tier: 'bronze',
          creditBalance: 0,
          totalSpent: 0,
          consentMarketing: false,
        });
        imported += 1;
      }
      setSelected(new Set());
      await onRefreshCustomers();
      setNotice({
        kind: imported > 0 ? 'success' : 'info',
        text:
          skipped > 0
            ? `${imported} contacto(s) importado(s) para o POS · ${skipped} já existiam.`
            : `${imported} contacto(s) importado(s) para Clientes do POS.`,
      });
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Erro ao importar contactos para o POS.',
      });
    } finally {
      setImporting(false);
    }
  };

  const openCreateModal = () => {
    setEditingPerson(null);
    setDraft(EMPTY_DRAFT);
    setEditorOpen(true);
  };

  const openEditModal = (person: GoogleContactPerson) => {
    setEditingPerson(person);
    setDraft({
      name: person.displayName === 'Sem nome' ? '' : person.displayName,
      phone: person.phone || '',
      email: person.email || '',
      address: person.address || '',
      organization: person.organization || '',
      notes: person.notes || '',
    });
    setEditorOpen(true);
  };

  const handleEditorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !draft.name.trim()) return;
    const cleanDraft: GoogleContactDraft = {
      name: draft.name.trim(),
      phone: draft.phone?.trim() || '',
      email: draft.email?.trim() || '',
      address: draft.address?.trim() || '',
      organization: draft.organization?.trim() || '',
      notes: draft.notes?.trim() || '',
    };

    const details: { label: string; value: string }[] = [{ label: 'Nome', value: cleanDraft.name }];
    if (cleanDraft.phone) details.push({ label: 'Telefone', value: cleanDraft.phone });
    if (cleanDraft.email) details.push({ label: 'Email', value: cleanDraft.email });
    if (cleanDraft.organization) details.push({ label: 'Empresa', value: cleanDraft.organization });
    if (cleanDraft.address) details.push({ label: 'Morada', value: cleanDraft.address });

    setEditorOpen(false);

    if (editingPerson) {
      const target = editingPerson;
      onRequestConfirmation({
        kind: 'update',
        title: 'Atualizar contacto no Google?',
        description: `Confirma a atualização de "${target.displayName}" diretamente na sua conta Google Contactos?`,
        confirmLabel: 'Atualizar contacto',
        details,
        onConfirm: async () => {
          try {
            await updateGoogleContact(token, target.resourceName, target.etag, cleanDraft);
            setNotice({ kind: 'success', text: `Contacto "${cleanDraft.name}" atualizado no Google.` });
            await fetchSource(token, source);
          } catch (err) {
            if (err instanceof GoogleContactsAuthError) {
              handleAuthFailure(err.message);
              return;
            }
            setNotice({
              kind: 'error',
              text: err instanceof Error ? err.message : 'Erro ao atualizar contacto no Google.',
            });
          }
        },
      });
    } else {
      onRequestConfirmation({
        kind: 'create',
        title: 'Criar contacto no Google?',
        description: 'Este novo contacto será guardado diretamente na sua conta Google Contactos.',
        confirmLabel: 'Criar contacto',
        details,
        onConfirm: async () => {
          try {
            await createGoogleContact(token, cleanDraft);
            setNotice({ kind: 'success', text: `Contacto "${cleanDraft.name}" criado no Google.` });
            setSource('connections');
            await fetchSource(token, 'connections');
          } catch (err) {
            if (err instanceof GoogleContactsAuthError) {
              handleAuthFailure(err.message);
              return;
            }
            setNotice({
              kind: 'error',
              text: err instanceof Error ? err.message : 'Erro ao criar contacto no Google.',
            });
          }
        },
      });
    }
  };

  const requestDeleteContact = (person: GoogleContactPerson) => {
    if (!token) return;
    const details: { label: string; value: string }[] = [{ label: 'Nome', value: person.displayName }];
    if (person.phone) details.push({ label: 'Telefone', value: person.phone });
    if (person.email) details.push({ label: 'Email', value: person.email });

    onRequestConfirmation({
      kind: 'delete',
      title: `Eliminar "${person.displayName}" do Google?`,
      description: 'O contacto será removido da sua conta Google Contactos.',
      confirmLabel: 'Eliminar permanentemente',
      details,
      onConfirm: async () => {
        try {
          await deleteGoogleContact(token, person.resourceName);
          setNotice({ kind: 'success', text: `Contacto "${person.displayName}" eliminado do Google.` });
          await fetchSource(token, source);
        } catch (err) {
          if (err instanceof GoogleContactsAuthError) {
            handleAuthFailure(err.message);
            return;
          }
          setNotice({
            kind: 'error',
            text: err instanceof Error ? err.message : 'Erro ao eliminar contacto no Google.',
          });
        }
      },
    });
  };

  if (!token) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-10 text-center space-y-5">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200">
          <Users className="w-6 h-6" />
        </div>
        <div className="max-w-md mx-auto space-y-2">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            Conectar Google Contactos
          </h2>
          <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Ligue a sua conta Google para importar contactos para o POS, consultar outros contactos
            e o diretório da sua empresa, e criar, editar ou eliminar contactos com a sua confirmação.
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-500">
            O acesso é mantido apenas durante esta sessão ativa e nunca é guardado no armazenamento do navegador.
          </p>
        </div>

        {(errorMsg || needsReauth) && (
          <div className="max-w-md mx-auto rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
            {errorMsg || 'Volte a ligar a sua conta Google para continuar.'}
          </div>
        )}

        {notice && (
          <div className="max-w-md mx-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-4 py-2 text-xs text-slate-600 dark:text-slate-300">
            {notice.text}
          </div>
        )}

        <div className="flex justify-center pt-1">
          <GoogleConnectButton
            label={needsReauth ? 'Voltar a conectar Google' : 'Conectar Google Contactos'}
            loading={connecting}
            onClick={() => void handleConnect()}
          />
        </div>
      </div>
    );
  }

  const importableFiltered = filtered.filter((p) => !isAlreadyInPos(p));
  const allVisibleSelected =
    importableFiltered.length > 0 && importableFiltered.every((p) => selected.has(p.resourceName));

  return (
    <div className="space-y-4">
      {/* Connected account header */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {profile?.photoUrl ? (
            <img
              src={profile.photoUrl}
              alt={profile.displayName}
              className="w-10 h-10 rounded-full object-cover img-outline shrink-0"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs flex items-center justify-center shrink-0">
              {getInitials(profile?.displayName || 'G')}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {profile?.displayName || 'Google Contactos ligado'}
              </p>
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3 h-3" />
                Ativo
              </span>
            </div>
            <p className="text-xs text-slate-500 truncate">
              {profile?.email || 'Conta Google autorizada nesta sessão'}
              {profile?.organization ? ` · ${profile.organization}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openCreateModal}
            className="press-scale min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-white"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Novo no Google
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void fetchSource(token, source)}
            className="press-scale min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
          <button
            type="button"
            onClick={handleDisconnect}
            className="press-scale min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            title="Remover autorização desta sessão"
          >
            <LogOut className="w-3.5 h-3.5" />
            Desconectar
          </button>
        </div>
      </div>

      {/* Notices */}
      {notice && (
        <div
          className={`rounded-lg border px-3.5 py-2.5 text-xs flex items-center justify-between gap-3 ${
            notice.kind === 'success'
              ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
              : notice.kind === 'error'
                ? 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-current opacity-70 hover:opacity-100 p-1"
            aria-label="Fechar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Source sub-tabs + search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900 p-1 gap-1 overflow-x-auto">
          {SOURCE_TABS.map((t) => {
            const active = source === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSource(t.id)}
                className={`whitespace-nowrap px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="relative md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar por nome, telefone, email..."
            className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-base sm:text-sm"
          />
        </div>
      </div>

      {/* Bulk import action bar */}
      {selected.size > 0 && (
        <div className="rounded-xl border border-slate-900/15 dark:border-slate-700 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-semibold">
            {selected.size} contacto(s) selecionado(s)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="text-xs underline underline-offset-2 opacity-80 hover:opacity-100 px-2 py-1"
            >
              Limpar
            </button>
            <button
              type="button"
              disabled={importing}
              onClick={() =>
                void importPersonsToPos(contacts.filter((c) => selected.has(c.resourceName)))
              }
              className="press-scale min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white text-slate-900 dark:bg-slate-900 dark:text-white text-xs font-semibold disabled:opacity-50"
            >
              {importing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              Importar para o POS
            </button>
          </div>
        </div>
      )}

      {/* Main list card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {loading ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="p-4 flex items-center gap-3 animate-pulse">
                <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-40 bg-slate-200 dark:bg-slate-800 rounded" />
                  <div className="h-3 w-64 max-w-full bg-slate-100 dark:bg-slate-800/70 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : errorMsg ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              {errorMsg}
            </p>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => void fetchSource(token, source)}
                className="press-scale min-h-[40px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Tentar novamente
              </button>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              {search.trim()
                ? 'Nenhum contacto corresponde à pesquisa.'
                : source === 'connections'
                  ? 'A sua conta Google ainda não tem contactos guardados.'
                  : source === 'other'
                    ? 'Não existem outros contactos guardados automaticamente.'
                    : 'Nenhum contacto encontrado no diretório da organização.'}
            </p>
            {source === 'connections' && !search.trim() && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="press-scale min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Criar primeiro contacto
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {importableFiltered.length > 0 && (
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAllVisible}
                    className="rounded border-slate-300 dark:border-slate-600"
                  />
                  Selecionar todos importáveis ({importableFiltered.length})
                </label>
                <span className="tabular-nums">{filtered.length} contacto(s)</span>
              </div>
            )}

            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((person) => {
                const already = isAlreadyInPos(person);
                const checked = selected.has(person.resourceName);
                return (
                  <li
                    key={person.resourceName}
                    className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        disabled={already}
                        checked={checked}
                        onChange={() => toggleSelect(person.resourceName)}
                        aria-label={`Selecionar ${person.displayName}`}
                        className="mt-2 sm:mt-0 rounded border-slate-300 dark:border-slate-600 disabled:opacity-30 shrink-0"
                      />

                      {person.photoUrl ? (
                        <img
                          src={person.photoUrl}
                          alt={person.displayName}
                          className="w-9 h-9 rounded-full object-cover img-outline shrink-0"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center shrink-0">
                          {getInitials(person.displayName)}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {person.displayName}
                          </span>
                          {already && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                              <Check className="w-3 h-3" />
                              No POS
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {person.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3 h-3 shrink-0" />
                              {person.phone}
                            </span>
                          )}
                          {person.email && (
                            <span className="inline-flex items-center gap-1 truncate max-w-[240px]">
                              <Mail className="w-3 h-3 shrink-0" />
                              {person.email}
                            </span>
                          )}
                          {person.organization && (
                            <span className="inline-flex items-center gap-1 truncate">
                              <Building2 className="w-3 h-3 shrink-0" />
                              {person.organization}
                            </span>
                          )}
                          {person.address && (
                            <span className="inline-flex items-center gap-1 truncate max-w-[240px]">
                              <MapPin className="w-3 h-3 shrink-0" />
                              {person.address}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 sm:justify-end pl-7 sm:pl-0 shrink-0">
                      {!already && (
                        <button
                          type="button"
                          disabled={importing}
                          onClick={() => void importPersonsToPos([person])}
                          className="press-scale min-h-[38px] sm:min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Importar
                        </button>
                      )}
                      {person.editable && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(person)}
                            aria-label={`Editar ${person.displayName} no Google`}
                            className="press-scale min-h-[38px] min-w-[38px] sm:min-h-[32px] sm:min-w-[32px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDeleteContact(person)}
                            aria-label={`Eliminar ${person.displayName} do Google`}
                            className="press-scale min-h-[38px] min-w-[38px] sm:min-h-[32px] sm:min-w-[32px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      {/* Create / Edit Contact Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="google-editor-title"
        >
          <form
            onSubmit={handleEditorSubmit}
            className="animate-modal-in w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3
                id="google-editor-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                {editingPerson ? 'Editar contacto Google' : 'Novo contacto no Google'}
              </h3>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 overflow-y-auto scroll-contain">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Nome completo *
                </label>
                <input
                  required
                  value={draft.name}
                  onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                  placeholder="Ex.: Ana Machel"
                  className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-base sm:text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Telefone
                  </label>
                  <input
                    value={draft.phone}
                    onChange={(e) => setDraft((d) => ({ ...d, phone: e.target.value }))}
                    placeholder="+258 84 000 0000"
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-base sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={draft.email}
                    onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))}
                    placeholder="cliente@exemplo.co.mz"
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-base sm:text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Empresa / Organização
                  </label>
                  <input
                    value={draft.organization}
                    onChange={(e) => setDraft((d) => ({ ...d, organization: e.target.value }))}
                    placeholder="Opcional"
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-base sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Morada
                  </label>
                  <input
                    value={draft.address}
                    onChange={(e) => setDraft((d) => ({ ...d, address: e.target.value }))}
                    placeholder="Opcional"
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-base sm:text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Notas
                </label>
                <textarea
                  rows={2}
                  value={draft.notes}
                  onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
                  placeholder="Opcional"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-base sm:text-sm"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="press-scale min-h-[42px] sm:min-h-[38px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!draft.name.trim()}
                className="press-scale min-h-[42px] sm:min-h-[38px] px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold disabled:opacity-40"
              >
                Continuar para confirmação
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
