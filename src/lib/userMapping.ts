// Centralized user mapping - connects names to emails and roles
export interface UserMapping {
  name: string;
  email: string;
  role: 'ADMIN' | 'COORDENADOR_COMERCIAL' | 'CLOSER' | 'SDR';
  requiresSupabaseAuth?: boolean;
  vendedorKey?: 'HERBERT' | 'CLED' | 'PEDRO_H' | 'PEDRO_JUAN' | 'CAETANO' | 'ALAN';
  agendadorKey?: 'FELIPE' | 'HERBERT' | 'ALAN' | 'RAUL' | 'CLERISTON' | 'XAVIER' | 'JOAO_VITOR' | 'THIAGO_HENRIQUE' | 'CARLOS_ANDRE';
}

export const COMMERCIAL_LOGIN_PASSWORD = 'Great2026!';

export const COMMERCIAL_LOGIN_EMAILS = [
  'pedro.henrique.56789@gmail.com',
  'joseherbert103@gmail.com',
  'alanribeiropessoal@gmail.com',
  'cleristonfelipe711@gmail.com',
  'raulcadena.eng@gmail.com',
  'th1627272627@gmail.com',
  'ph283a@gmail.com',
  'joaovitordasilvacintra@gmail.com',
  'pedroojuann1@gmail.com',
  'brunogomrdtjf@gmail.com',
  'cledinhosport10@gmail.com',
] as const;

export function isCommercialLoginEmail(email: string): boolean {
  const normalizedEmail = email.toLowerCase().trim();
  return COMMERCIAL_LOGIN_EMAILS.some(allowedEmail => allowedEmail.toLowerCase() === normalizedEmail);
}

export const TEAM_USERS: Record<string, UserMapping> = {
  PEDRO_H: {
    name: 'Pedro Henrique',
    email: 'pedro.henrique.56789@gmail.com',
    role: 'CLOSER',
    vendedorKey: 'PEDRO_H',
  },
  HERBERT: {
    name: 'Jose Herbert',
    email: 'joseherbert103@gmail.com',
    agendadorKey: 'HERBERT',
    role: 'SDR',
  },
  ALAN: {
    name: 'Alan',
    email: 'alanribeiropessoal@gmail.com',
    agendadorKey: 'ALAN',
    vendedorKey: 'ALAN',
    role: 'SDR',
  },
  RAUL: {
    name: 'Raul',
    email: 'raulcadena.eng@gmail.com',
    agendadorKey: 'RAUL',
    role: 'SDR',
  },
  CLERISTON: {
    name: 'Cleriston',
    email: 'cleristonfelipe711@gmail.com',
    agendadorKey: 'CLERISTON',
    role: 'SDR',
  },
  XAVIER: {
    name: 'Xavier',
    email: 'ph283a@gmail.com',
    agendadorKey: 'XAVIER',
    role: 'SDR',
  },
  JOAO_VICTOR: {
    name: 'João Vitor',
    email: 'joaovitordasilvacintra@gmail.com',
    agendadorKey: 'JOAO_VITOR',
    role: 'SDR',
  },
  THIAGO_HENRIQUE: {
    name: 'Thiago Henrique',
    email: 'th1627272627@gmail.com',
    agendadorKey: 'THIAGO_HENRIQUE',
    role: 'SDR',
  },
  CARLOS_ANDRE: {
    name: 'Carlos André',
    email: 'cl.andrade99@gmail.com',
    agendadorKey: 'CARLOS_ANDRE',
    role: 'SDR',
    requiresSupabaseAuth: true,
  },
  PEDRO_JUAN: {
    name: 'Pedro Juan',
    email: 'pedroojuann1@gmail.com',
    role: 'CLOSER',
    vendedorKey: 'PEDRO_JUAN',
  },
  BRUNO: {
    name: 'Bruno',
    email: 'brunogomrdtjf@gmail.com',
    role: 'CLOSER',
    vendedorKey: 'CAETANO',
  },
  CLED: {
    name: 'Cled',
    email: 'cledinhosport10@gmail.com',
    role: 'CLOSER',
    vendedorKey: 'CLED',
  },
};

export const HIDDEN_COMMERCIAL_USERS = {
  XAVIER: TEAM_USERS.XAVIER,
  JOAO_VITOR: TEAM_USERS.JOAO_VICTOR,
  CAETANO: TEAM_USERS.BRUNO,
} as const;

const normalizeCommercialReference = (value: string) =>
  value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[\s_]+/g, ' ');

const hiddenCommercialReferences = new Set([
  ...Object.entries(HIDDEN_COMMERCIAL_USERS).flatMap(([key, user]) => [key, user.name, user.email]),
  'Pedro Xavier',
  'João Victor',
].map(normalizeCommercialReference));

export function isActiveForCommercialActivities(reference?: string | null): boolean {
  return !reference || !hiddenCommercialReferences.has(normalizeCommercialReference(reference));
}

export function visibleCommercialName(name?: string | null, reference = name): string {
  if (!name || !isActiveForCommercialActivities(reference) || !isActiveForCommercialActivities(name)) return '';
  return name === TEAM_USERS.CARLOS_ANDRE.agendadorKey ? TEAM_USERS.CARLOS_ANDRE.name : name;
}

export function commercialActivityOptions<T extends { value: string }>(options: readonly T[]): T[] {
  return options.filter(({ value }) => isActiveForCommercialActivities(value));
}

// Get user mapping by email
export function getUserByEmail(email: string): UserMapping | undefined {
  return Object.values(TEAM_USERS).find(
    u => u.email.toLowerCase() === email.toLowerCase()
  );
}

// Get user mapping by name (case insensitive)
export function getUserByName(name: string): UserMapping | undefined {
  const normalizedName = name.toLowerCase().trim();
  return Object.values(TEAM_USERS).find(
    u => u.name.toLowerCase() === normalizedName
  );
}

// Get user mapping by vendedor key
export function getUserByVendedorKey(key: 'HERBERT' | 'CLED' | 'PEDRO_H' | 'PEDRO_JUAN' | 'CAETANO' | 'ALAN'): UserMapping | undefined {
  return Object.values(TEAM_USERS).find(u => u.vendedorKey === key);
}

// Get user mapping by agendador key
export function getUserByAgendadorKey(key: 'FELIPE' | 'HERBERT' | 'ALAN' | 'RAUL' | 'CLERISTON' | 'XAVIER' | 'JOAO_VITOR' | 'THIAGO_HENRIQUE' | 'CARLOS_ANDRE'): UserMapping | undefined {
  return Object.values(TEAM_USERS).find(u => u.agendadorKey === key);
}

// Permission helpers
export function isAdmin(email: string, role?: string): boolean {
  if (role === 'ADMIN') return true;
  const user = getUserByEmail(email);
  return user?.role === 'ADMIN';
}

export function isCoordinator(email: string, role?: string): boolean {
  if (role === 'COORDENADOR_COMERCIAL') return true;
  const user = getUserByEmail(email);
  return user?.role === 'COORDENADOR_COMERCIAL';
}

export function isAdminOrCoordinator(email: string, role?: string): boolean {
  return isAdmin(email, role) || isCoordinator(email, role);
}

// Check if user can edit all platform components
export function canEditPlatform(userEmail: string, userRole: string): boolean {
  // Everyone who is authenticated in the commercial team can edit.
  void userEmail;
  void userRole;
  return true;
}

// Check if user can see specific vendedor's commission
export function canSeeCommission(
  viewerEmail: string, 
  viewerRole: string, 
  targetVendedor: 'HERBERT' | 'CLED' | 'PEDRO_H' | 'PEDRO_JUAN' | 'CAETANO' | 'ALAN'
): boolean {
  // Admin sees all
  if (isAdmin(viewerEmail, viewerRole)) return true;
  // Coordenador sees all
  if (viewerRole === 'COORDENADOR_COMERCIAL' || isCoordinator(viewerEmail, viewerRole)) return true;
  // Vendedor can see their own commission
  const viewer = getUserByEmail(viewerEmail);
  if (viewer?.vendedorKey === targetVendedor) return true;
  return false;
}

// Get display name for vendedor key
export function getVendedorDisplayName(key: 'HERBERT' | 'CLED' | 'PEDRO_H' | 'PEDRO_JUAN' | 'CAETANO' | 'ALAN'): string {
  const user = getUserByVendedorKey(key);
  if (user) return user.name;
  // Fallback for unknown vendors
  return key;
}

// Get display name for agendador key
export function getAgendadorDisplayName(key: 'FELIPE' | 'HERBERT' | 'ALAN' | 'RAUL' | 'CLERISTON' | 'XAVIER' | 'JOAO_VITOR' | 'THIAGO_HENRIQUE' | 'CARLOS_ANDRE'): string {
  const user = getUserByAgendadorKey(key);
  return user?.name || key;
}
