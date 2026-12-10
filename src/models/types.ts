export type UserRole = 'admin' | 'user';
export type MatiereStatut = 'A revoir' | 'En cours' | 'Revisée';
export type PortailTheme = 'emerald' | 'cobalt' | 'amber' | 'burgundy';

export interface User {
  id: number;
  username: string;
  email: string | null;
  email_verified: boolean;
  role: UserRole;
  is_active: boolean;
  has_recovery_code: boolean;
  created_at: string;
  last_login_at: string | null;
}

export interface Portail {
  id: number;
  user_id: number;
  nom: string;
  sous_titre: string;
  code_badge: string;
  theme_couleur: PortailTheme;
  is_default: boolean;
  created_at: string;
}

export interface BootstrapResponse {
  installed: boolean;
  user: User | null;
  portails: Portail[];
}

export interface Tally {
  v: number;
  e: number;
  a: number;
}

export interface MatiereSummary {
  id: number;
  nom_matiere: string;
  ue_id: number;
  statut: MatiereStatut;
  docs_count: number;
  notes_count: number;
  videos_count: number;
}

export interface Ue {
  id: number;
  nom_ue: string;
  user_id: number;
  portail_id?: number;
  semestre_id: number;
  tally: Tally;
  matieres: MatiereSummary[];
}

export interface Semestre {
  id: number;
  nom_semestre: string;
  user_id: number;
  portail_id?: number;
  tally: Tally;
  ues: Ue[];
}

export interface ProgrammeData {
  semestres: Semestre[];
  global: Tally;
  totals: {
    semestres: number;
    ues: number;
    matieres: number;
  };
}

export interface DocumentItem {
  id: number;
  matiere_id: number;
  document_name: string;
  file_size: number;
  ext: string;
  ouvrable: boolean;
  created_at: string;
}

export type DocumentPreviewKind = 'pdf' | 'text' | 'docx' | 'doc-legacy' | 'pptx' | 'ppt-legacy';

export interface DocumentPreviewData {
  doc: DocumentItem;
  kind: DocumentPreviewKind;
  mimeType: string;
  blobUrl?: string;
  arrayBuffer?: ArrayBuffer;
  text?: string;
  slides?: string[];
  format?: string;
}

export interface NoteItem {
  id: number;
  matiere_id: number;
  titre: string;
  contenu: string;
  created_at: string;
}

export interface VideoItem {
  id: number;
  user_id: number;
  portail_id?: number;
  matiere_id: number | null;
  titre: string;
  youtube_id: string;
  created_at: string;
}

export interface MatiereDetailData {
  matiere: {
    id: number;
    nom_matiere: string;
    ue_id: number;
    statut: MatiereStatut;
    nom_ue: string;
    nom_semestre: string;
  };
  documents: DocumentItem[];
  videos: VideoItem[];
  notes: NoteItem[];
}

export interface SoutenanceInfos {
  user_id: number;
  portail_id?: number;
  titre: string;
  date_soutenance: string | null;
  lieu: string;
  jury: string;
  duree_min: number | null;
}

export interface SoutenancePlanItem {
  id: number;
  user_id: number;
  titre: string;
  minutes: number;
}

export interface SoutenanceQuestionItem {
  id: number;
  user_id: number;
  question: string;
  reponse: string;
}

export interface SoutenanceTacheItem {
  id: number;
  user_id: number;
  texte: string;
  fait: number;
}

export interface SoutenanceData {
  infos: SoutenanceInfos;
  plan: SoutenancePlanItem[];
  questions: SoutenanceQuestionItem[];
  taches: SoutenanceTacheItem[];
}

export interface DedicationContent {
  ok: boolean;
  intro?: string;
  nom?: string;
  photo?: string;
}

export interface AdminUserSummary extends User {
  stats: {
    portails: number;
    semestres: number;
    ues: number;
    matieres: number;
    tally: Tally;
    documents: number;
    notes: number;
    videos: number;
    soutenance_titre: string;
    soutenance_date: string | null;
    soutenance_taches_total: number;
    soutenance_taches_done: number;
  };
}

export interface AdminOverviewData {
  globalTotals: {
    totalUsers: number;
    activeUsers: number;
    portails: number;
    semestres: number;
    ues: number;
    matieres: number;
    tally: Tally;
    documents: number;
    notes: number;
    videos: number;
    soutenances: number;
  };
  users: AdminUserSummary[];
}

export interface SupervisedUserDetail {
  user: User;
  portails: Portail[];
  programme: ProgrammeData;
  documents: DocumentItem[];
  notes: NoteItem[];
  videos: VideoItem[];
  soutenance: SoutenanceData;
}
