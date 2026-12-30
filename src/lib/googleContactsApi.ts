const PEOPLE_API_BASE = 'https://people.googleapis.com/v1';

export type GoogleContactSource = 'connections' | 'other' | 'directory';

export interface GoogleContactPerson {
  resourceName: string;
  etag?: string;
  displayName: string;
  givenName?: string;
  familyName?: string;
  email?: string;
  allEmails: string[];
  phone?: string;
  allPhones: string[];
  address?: string;
  organization?: string;
  jobTitle?: string;
  birthday?: string;
  notes?: string;
  photoUrl?: string;
  source: GoogleContactSource;
  editable: boolean;
}

export interface GoogleProfileSummary {
  displayName: string;
  email: string;
  phone?: string;
  organization?: string;
  address?: string;
  birthday?: string;
  gender?: string;
  photoUrl?: string;
}

export interface GoogleContactDraft {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  organization?: string;
  notes?: string;
}

export class GoogleContactsAuthError extends Error {
  constructor(message = 'Sessão do Google Contactos expirada. Volte a conectar a sua conta.') {
    super(message);
    this.name = 'GoogleContactsAuthError';
  }
}

export class GoogleContactsApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'GoogleContactsApiError';
    this.status = status;
  }
}

interface RawPerson {
  resourceName?: string;
  etag?: string;
  names?: { displayName?: string; givenName?: string; familyName?: string }[];
  emailAddresses?: { value?: string }[];
  phoneNumbers?: { value?: string; canonicalForm?: string }[];
  addresses?: { formattedValue?: string; streetAddress?: string; city?: string; country?: string }[];
  organizations?: { name?: string; title?: string }[];
  birthdays?: { date?: { year?: number; month?: number; day?: number } }[];
  genders?: { formattedValue?: string; value?: string }[];
  biographies?: { value?: string }[];
  photos?: { url?: string }[];
}

function formatBirthday(b?: { year?: number; month?: number; day?: number }): string | undefined {
  if (!b?.day || !b?.month) return undefined;
  const dd = String(b.day).padStart(2, '0');
  const mm = String(b.month).padStart(2, '0');
  return b.year ? `${dd}/${mm}/${b.year}` : `${dd}/${mm}`;
}

function normalizePerson(raw: RawPerson, source: GoogleContactSource): GoogleContactPerson | null {
  if (!raw.resourceName) return null;
  const nameObj = raw.names?.[0];
  const allEmails = (raw.emailAddresses || [])
    .map((e) => e.value?.trim())
    .filter((v): v is string => Boolean(v));
  const allPhones = (raw.phoneNumbers || [])
    .map((p) => p.value?.trim())
    .filter((v): v is string => Boolean(v));
  const addrObj = raw.addresses?.[0];
  const address =
    addrObj?.formattedValue?.trim() ||
    [addrObj?.streetAddress, addrObj?.city, addrObj?.country].filter(Boolean).join(', ') ||
    undefined;
  const orgObj = raw.organizations?.[0];

  const displayName =
    nameObj?.displayName?.trim() ||
    [nameObj?.givenName, nameObj?.familyName].filter(Boolean).join(' ').trim() ||
    allEmails[0] ||
    allPhones[0] ||
    'Sem nome';

  return {
    resourceName: raw.resourceName,
    etag: raw.etag,
    displayName,
    givenName: nameObj?.givenName?.trim(),
    familyName: nameObj?.familyName?.trim(),
    email: allEmails[0],
    allEmails,
    phone: allPhones[0],
    allPhones,
    address,
    organization: orgObj?.name?.trim(),
    jobTitle: orgObj?.title?.trim(),
    birthday: formatBirthday(raw.birthdays?.[0]?.date),
    notes: raw.biographies?.[0]?.value?.trim(),
    photoUrl: raw.photos?.[0]?.url,
    source,
    editable: source === 'connections',
  };
}

function splitName(fullName: string): { givenName: string; familyName?: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { givenName: parts[0] || '' };
  return { givenName: parts[0], familyName: parts.slice(1).join(' ') };
}

function validateResourceName(resourceName: string): string {
  if (!/^people\/[A-Za-z0-9._-]+$/.test(resourceName)) {
    throw new Error('Identificador de contacto Google inválido.');
  }
  return resourceName;
}

async function peopleFetch<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401) {
    throw new GoogleContactsAuthError();
  }

  if (!res.ok) {
    let message = `Erro na API do Google Contactos (${res.status}).`;
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      if (body?.error?.message) {
        message = body.error.message;
      }
    } catch {
      // keep fallback message
    }
    throw new GoogleContactsApiError(message, res.status);
  }

  if (res.status === 204) {
    return {} as T;
  }

  const text = await res.text();
  return (text ? JSON.parse(text) : {}) as T;
}

export async function getMyGoogleProfile(token: string): Promise<GoogleProfileSummary> {
  const fields = 'names,emailAddresses,phoneNumbers,addresses,birthdays,genders,organizations,photos';
  const raw = await peopleFetch<RawPerson>(`${PEOPLE_API_BASE}/people/me?personFields=${fields}`, token);
  const nameObj = raw.names?.[0];
  const addrObj = raw.addresses?.[0];
  return {
    displayName: nameObj?.displayName?.trim() || raw.emailAddresses?.[0]?.value || 'Conta Google',
    email: raw.emailAddresses?.[0]?.value?.trim() || '',
    phone: raw.phoneNumbers?.[0]?.value?.trim(),
    organization: raw.organizations?.[0]?.name?.trim(),
    address:
      addrObj?.formattedValue?.trim() ||
      [addrObj?.streetAddress, addrObj?.city, addrObj?.country].filter(Boolean).join(', ') ||
      undefined,
    birthday: formatBirthday(raw.birthdays?.[0]?.date),
    gender: raw.genders?.[0]?.formattedValue?.trim() || raw.genders?.[0]?.value?.trim(),
    photoUrl: raw.photos?.[0]?.url,
  };
}

export async function listMyContacts(token: string, pageSize = 150): Promise<GoogleContactPerson[]> {
  const fields = 'names,emailAddresses,phoneNumbers,addresses,organizations,birthdays,biographies,photos';
  const url = `${PEOPLE_API_BASE}/people/me/connections?personFields=${fields}&pageSize=${pageSize}&sortOrder=FIRST_NAME_ASCENDING`;
  const data = await peopleFetch<{ connections?: RawPerson[] }>(url, token);
  return (data.connections || [])
    .map((p) => normalizePerson(p, 'connections'))
    .filter((p): p is GoogleContactPerson => p !== null);
}

export async function listOtherContacts(token: string, pageSize = 150): Promise<GoogleContactPerson[]> {
  const readMask = 'names,emailAddresses,phoneNumbers,photos';
  const url = `${PEOPLE_API_BASE}/otherContacts?readMask=${readMask}&pageSize=${pageSize}`;
  const data = await peopleFetch<{ otherContacts?: RawPerson[] }>(url, token);
  return (data.otherContacts || [])
    .map((p) => normalizePerson(p, 'other'))
    .filter((p): p is GoogleContactPerson => p !== null);
}

export async function listDirectoryContacts(token: string, pageSize = 150): Promise<GoogleContactPerson[]> {
  const readMask = 'names,emailAddresses,phoneNumbers,addresses,organizations,photos';
  const url = `${PEOPLE_API_BASE}/people:listDirectoryPeople?readMask=${readMask}&sources=DIRECTORY_SOURCE_TYPE_DOMAIN_PROFILE&pageSize=${pageSize}`;
  const data = await peopleFetch<{ people?: RawPerson[] }>(url, token);
  return (data.people || [])
    .map((p) => normalizePerson(p, 'directory'))
    .filter((p): p is GoogleContactPerson => p !== null);
}

function buildPersonPayload(draft: GoogleContactDraft, etag?: string): Record<string, unknown> {
  const { givenName, familyName } = splitName(draft.name);
  const payload: Record<string, unknown> = {
    names: [{ givenName, ...(familyName ? { familyName } : {}) }],
  };
  if (etag) payload.etag = etag;
  if (draft.email?.trim()) {
    payload.emailAddresses = [{ value: draft.email.trim() }];
  } else if (etag) {
    payload.emailAddresses = [];
  }
  if (draft.phone?.trim()) {
    payload.phoneNumbers = [{ value: draft.phone.trim() }];
  } else if (etag) {
    payload.phoneNumbers = [];
  }
  if (draft.address?.trim()) {
    payload.addresses = [{ streetAddress: draft.address.trim() }];
  } else if (etag) {
    payload.addresses = [];
  }
  if (draft.organization?.trim()) {
    payload.organizations = [{ name: draft.organization.trim() }];
  } else if (etag) {
    payload.organizations = [];
  }
  if (draft.notes?.trim()) {
    payload.biographies = [{ value: draft.notes.trim(), contentType: 'TEXT_PLAIN' }];
  } else if (etag) {
    payload.biographies = [];
  }
  return payload;
}

export async function createGoogleContact(
  token: string,
  draft: GoogleContactDraft,
): Promise<GoogleContactPerson> {
  const fields = 'names,emailAddresses,phoneNumbers,addresses,organizations,biographies,photos';
  const raw = await peopleFetch<RawPerson>(
    `${PEOPLE_API_BASE}/people:createContact?personFields=${fields}`,
    token,
    {
      method: 'POST',
      body: JSON.stringify(buildPersonPayload(draft)),
    },
  );
  const person = normalizePerson(raw, 'connections');
  if (!person) {
    throw new Error('O contacto foi criado mas não retornou dados válidos.');
  }
  return person;
}

export async function updateGoogleContact(
  token: string,
  resourceName: string,
  etag: string | undefined,
  draft: GoogleContactDraft,
): Promise<GoogleContactPerson> {
  const safeName = validateResourceName(resourceName);
  const updateFields = 'names,emailAddresses,phoneNumbers,addresses,organizations,biographies';
  const personFields = `${updateFields},birthdays,photos`;
  const raw = await peopleFetch<RawPerson>(
    `${PEOPLE_API_BASE}/${safeName}:updateContact?updatePersonFields=${updateFields}&personFields=${personFields}`,
    token,
    {
      method: 'PATCH',
      body: JSON.stringify(buildPersonPayload(draft, etag)),
    },
  );
  const person = normalizePerson(raw, 'connections');
  if (!person) {
    throw new Error('O contacto foi atualizado mas não retornou dados válidos.');
  }
  return person;
}

export async function deleteGoogleContact(token: string, resourceName: string): Promise<void> {
  const safeName = validateResourceName(resourceName);
  await peopleFetch<Record<string, never>>(`${PEOPLE_API_BASE}/${safeName}:deleteContact`, token, {
    method: 'DELETE',
  });
}

export function normalizePhoneKey(phone?: string): string {
  return (phone || '').replace(/\D+/g, '');
}

export function normalizeEmailKey(email?: string): string {
  return (email || '').trim().toLowerCase();
}
