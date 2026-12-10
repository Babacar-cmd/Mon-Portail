import type {
  AdminOverviewData,
  BootstrapResponse,
  DedicationContent,
  DocumentItem,
  DocumentPreviewData,
  MatiereDetailData,
  MatiereStatut,
  Portail,
  PortailTheme,
  ProgrammeData,
  SoutenanceData,
  SupervisedUserDetail,
  User,
  VideoItem,
} from './types';

let authToken: string | null = null;
let activePortailId: number | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setActivePortailId(portailId: number | null): void {
  activePortailId = portailId;
}

export function getActivePortailId(): number | null {
  return activePortailId;
}

export class ApiError extends Error {
  status: number;
  data?: Record<string, unknown>;
  constructor(message: string, status: number, data?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (authToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  if (activePortailId && !headers.has('X-Portail-Id')) {
    headers.set('X-Portail-Id', String(activePortailId));
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'same-origin',
  });

  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    if (!res.ok) {
      throw new ApiError('Erreur de communication avec le serveur.', res.status);
    }
    return {} as T;
  }

  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    const errMsg = typeof data.error === 'string' ? data.error : 'Une erreur est survenue.';
    throw new ApiError(errMsg, res.status, data);
  }
  return data as unknown as T;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Impossible de lire ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export const api = {
  // Bootstrap & Auth
  bootstrap(): Promise<BootstrapResponse> {
    return request<BootstrapResponse>('/api/bootstrap');
  },

  installAdmin(payload: {
    username: string;
    email?: string;
    password: string;
    passwordConfirm: string;
    seedStarter: boolean;
  }): Promise<{ ok: boolean; user: User; portails: Portail[]; token: string; recoveryCode: string }> {
    return request('/api/install', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: {
    username: string;
    password: string;
  }): Promise<{ ok: boolean; user: User; portails: Portail[]; token: string }> {
    return request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  register(payload: {
    username: string;
    email: string;
    password: string;
    passwordConfirm: string;
    seedStarter: boolean;
  }): Promise<{
    ok: boolean;
    requiresVerification: boolean;
    email: string;
    emailDelivery: 'smtp' | 'preview';
    previewCode?: string;
    message: string;
  }> {
    return request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  verifyEmail(payload: { email: string; code: string }): Promise<{
    ok: boolean;
    user: User;
    portails: Portail[];
    token: string;
    recoveryCode: string;
    message: string;
  }> {
    return request('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  resendVerificationCode(email: string): Promise<{
    ok: boolean;
    email: string;
    emailDelivery: 'smtp' | 'preview';
    previewCode?: string;
    message: string;
  }> {
    return request('/api/auth/resend-code', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  resetPassword(payload: {
    username: string;
    code: string;
    password: string;
    passwordConfirm: string;
  }): Promise<{ ok: boolean; recoveryCode: string; message: string }> {
    return request('/api/auth/reset', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout(): Promise<{ ok: boolean }> {
    return request('/api/auth/logout', { method: 'POST', body: JSON.stringify({}) });
  },

  changePassword(payload: {
    currentPassword: string;
    newPassword: string;
    newPasswordConfirm: string;
  }): Promise<{ ok: boolean; token: string; message: string }> {
    return request('/api/account/password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  regenerateRecovery(currentPassword: string): Promise<{ ok: boolean; recoveryCode: string }> {
    return request('/api/account/recovery', {
      method: 'POST',
      body: JSON.stringify({ currentPassword }),
    });
  },

  requestEmailChange(payload: {
    currentPassword: string;
    email: string;
  }): Promise<{
    ok: boolean;
    email: string;
    emailDelivery: 'smtp' | 'preview';
    previewCode?: string;
    message: string;
  }> {
    return request('/api/account/email/request', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  verifyEmailChange(payload: { email: string; code: string }): Promise<{ ok: boolean; user: User; message: string }> {
    return request('/api/account/email/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Portails
  listPortails(): Promise<{ portails: Portail[] }> {
    return request('/api/portails');
  },

  createPortail(payload: {
    nom: string;
    sous_titre?: string;
    code_badge?: string;
    theme_couleur?: PortailTheme;
    seedStarter?: boolean;
  }): Promise<{ ok: boolean; portail: Portail; portails: Portail[]; message: string }> {
    return request('/api/portails', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updatePortail(
    id: number,
    payload: {
      nom?: string;
      sous_titre?: string;
      code_badge?: string;
      theme_couleur?: PortailTheme;
    }
  ): Promise<{ ok: boolean; portail: Portail; portails: Portail[]; message: string }> {
    return request(`/api/portails/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deletePortail(id: number): Promise<{ ok: boolean; portails: Portail[]; message: string }> {
    return request(`/api/portails/${id}`, {
      method: 'DELETE',
    });
  },

  // Dédicace
  dedicationStatus(): Promise<DedicationContent> {
    return request('/api/dedication/status');
  },

  unlockDedication(secret: string): Promise<DedicationContent> {
    return request('/api/dedication/unlock', {
      method: 'POST',
      body: JSON.stringify({ secret }),
    });
  },

  lockDedication(): Promise<{ ok: boolean }> {
    return request('/api/dedication/lock', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  // Programme
  getProgramme(): Promise<ProgrammeData> {
    return request('/api/programme');
  },

  importStarter(): Promise<{ ok: boolean } & ProgrammeData> {
    return request('/api/programme/starter', { method: 'POST', body: JSON.stringify({}) });
  },

  addSemestre(nom_semestre: string): Promise<{ ok: boolean } & ProgrammeData> {
    return request('/api/semestres', { method: 'POST', body: JSON.stringify({ nom_semestre }) });
  },

  deleteSemestre(id: number): Promise<{ ok: boolean } & ProgrammeData> {
    return request(`/api/semestres/${id}`, { method: 'DELETE' });
  },

  addUe(semestre_id: number, nom_ue: string): Promise<{ ok: boolean } & ProgrammeData> {
    return request('/api/ues', { method: 'POST', body: JSON.stringify({ semestre_id, nom_ue }) });
  },

  deleteUe(id: number): Promise<{ ok: boolean } & ProgrammeData> {
    return request(`/api/ues/${id}`, { method: 'DELETE' });
  },

  addMatiere(ue_id: number, nom_matiere: string): Promise<{ ok: boolean } & ProgrammeData> {
    return request('/api/matieres', { method: 'POST', body: JSON.stringify({ ue_id, nom_matiere }) });
  },

  updateMatiereStatut(id: number, statut: MatiereStatut): Promise<{ ok: boolean } & ProgrammeData> {
    return request(`/api/matieres/${id}/statut`, { method: 'PATCH', body: JSON.stringify({ statut }) });
  },

  deleteMatiere(id: number): Promise<{ ok: boolean } & ProgrammeData> {
    return request(`/api/matieres/${id}`, { method: 'DELETE' });
  },

  renameProgrammeItem(
    type: 'semestre' | 'ue' | 'matiere',
    id: number,
    nom: string
  ): Promise<{ ok: boolean } & ProgrammeData> {
    return request('/api/programme/rename', { method: 'PATCH', body: JSON.stringify({ type, id, nom }) });
  },

  // Matière & Documents & Notes
  getMatiereDetail(id: number): Promise<MatiereDetailData> {
    return request(`/api/matieres/${id}`);
  },

  async uploadDocumentsSequential(
    matiereId: number,
    files: File[]
  ): Promise<{ ajoutes: number; refuses: string[] }> {
    let totalAjoutes = 0;
    const allRefuses: string[] = [];
    for (const file of files) {
      try {
        const dataBase64 = await fileToBase64(file);
        const res = await request<{ ok: boolean; ajoutes: number; refuses: string[] }>(
          `/api/matieres/${matiereId}/documents`,
          {
            method: 'POST',
            body: JSON.stringify({
              files: [{ name: file.name, dataBase64 }],
            }),
          }
        );
        totalAjoutes += Number(res.ajoutes || 0);
        if (Array.isArray(res.refuses)) {
          allRefuses.push(...res.refuses);
        }
      } catch (err) {
        allRefuses.push(`${file.name} : ${(err as Error).message || 'échec du téléversement.'}`);
      }
    }
    return { ajoutes: totalAjoutes, refuses: allRefuses };
  },

  deleteDocument(matiereId: number, docId: number): Promise<{ ok: boolean }> {
    return request(`/api/matieres/${matiereId}/documents/${docId}`, { method: 'DELETE' });
  },

  async fetchDocumentBlob(docId: number, download = false): Promise<{ blobUrl: string; mimeType: string; text?: string }> {
    const headers = new Headers({ 'X-Requested-With': 'XMLHttpRequest' });
    if (authToken) {
      headers.set('Authorization', `Bearer ${authToken}`);
    }
    if (activePortailId) {
      headers.set('X-Portail-Id', String(activePortailId));
    }
    const res = await fetch(`/api/documents/${docId}${download ? '?dl=1' : ''}`, {
      headers,
      credentials: 'same-origin',
    });
    if (!res.ok) {
      throw new ApiError('Impossible de charger le document.', res.status);
    }
    const mimeType = res.headers.get('content-type') || 'application/octet-stream';
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    let text: string | undefined;
    if (mimeType.startsWith('text/')) {
      text = await blob.text();
    }
    return { blobUrl, mimeType, text };
  },

  async fetchDocumentPreview(doc: DocumentItem): Promise<DocumentPreviewData> {
    const ext = (doc.ext || doc.document_name.split('.').pop() || '').toLowerCase();

    if (ext === 'doc' || ext === 'ppt') {
      const data = await request<{
        kind: 'doc-legacy' | 'ppt-legacy';
        format?: string;
        text?: string;
        slides?: string[];
      }>(`/api/documents/${doc.id}/preview`);
      return {
        doc,
        kind: data.kind,
        mimeType: ext === 'doc' ? 'application/msword' : 'application/vnd.ms-powerpoint',
        text: data.text,
        slides: data.slides,
        format: data.format,
      };
    }

    const headers = new Headers({ 'X-Requested-With': 'XMLHttpRequest' });
    if (authToken) {
      headers.set('Authorization', `Bearer ${authToken}`);
    }
    if (activePortailId) {
      headers.set('X-Portail-Id', String(activePortailId));
    }
    const res = await fetch(`/api/documents/${doc.id}`, {
      headers,
      credentials: 'same-origin',
    });
    if (!res.ok) {
      throw new ApiError('Impossible de charger le document.', res.status);
    }
    const mimeType = res.headers.get('content-type') || 'application/octet-stream';
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);

    if (ext === 'docx') {
      const arrayBuffer = await blob.arrayBuffer();
      return { doc, kind: 'docx', mimeType, blobUrl, arrayBuffer };
    }
    if (ext === 'pptx') {
      const arrayBuffer = await blob.arrayBuffer();
      return { doc, kind: 'pptx', mimeType, blobUrl, arrayBuffer };
    }
    if (ext === 'txt' || mimeType.startsWith('text/')) {
      const text = await blob.text();
      return { doc, kind: 'text', mimeType, blobUrl, text };
    }
    return { doc, kind: 'pdf', mimeType, blobUrl };
  },

  addNote(matiereId: number, titre: string, contenu: string): Promise<{ ok: boolean }> {
    return request(`/api/matieres/${matiereId}/notes`, {
      method: 'POST',
      body: JSON.stringify({ titre, contenu }),
    });
  },

  editNote(matiereId: number, noteId: number, titre: string, contenu: string): Promise<{ ok: boolean }> {
    return request(`/api/matieres/${matiereId}/notes/${noteId}`, {
      method: 'PUT',
      body: JSON.stringify({ titre, contenu }),
    });
  },

  deleteNote(matiereId: number, noteId: number): Promise<{ ok: boolean }> {
    return request(`/api/matieres/${matiereId}/notes/${noteId}`, { method: 'DELETE' });
  },

  // Vidéos
  listMotivationVideos(): Promise<{ videos: VideoItem[] }> {
    return request('/api/motivation/videos');
  },

  addVideo(payload: {
    matiere_id?: number | null;
    video_url: string;
    video_titre?: string;
  }): Promise<{ ok: boolean; message: string }> {
    return request('/api/videos', { method: 'POST', body: JSON.stringify(payload) });
  },

  renameVideo(id: number, video_titre: string): Promise<{ ok: boolean; message: string }> {
    return request(`/api/videos/${id}`, { method: 'PATCH', body: JSON.stringify({ video_titre }) });
  },

  deleteVideo(id: number): Promise<{ ok: boolean; message: string }> {
    return request(`/api/videos/${id}`, { method: 'DELETE' });
  },

  // Soutenance
  getSoutenance(): Promise<SoutenanceData> {
    return request('/api/soutenance');
  },

  saveSoutenanceInfos(payload: {
    titre: string;
    date_soutenance: string;
    lieu: string;
    jury: string;
    duree_min: string | number;
  }): Promise<{ ok: boolean; message: string } & SoutenanceData> {
    return request('/api/soutenance/infos', { method: 'POST', body: JSON.stringify(payload) });
  },

  addSoutenancePlan(titre: string, minutes: number): Promise<{ ok: boolean } & SoutenanceData> {
    return request('/api/soutenance/plan', { method: 'POST', body: JSON.stringify({ titre, minutes }) });
  },

  seedSoutenancePlan(): Promise<{ ok: boolean } & SoutenanceData> {
    return request('/api/soutenance/plan/seed', { method: 'POST', body: JSON.stringify({}) });
  },

  deleteSoutenancePlan(id: number): Promise<{ ok: boolean } & SoutenanceData> {
    return request(`/api/soutenance/plan/${id}`, { method: 'DELETE' });
  },

  addSoutenanceQuestion(question: string, reponse: string): Promise<{ ok: boolean } & SoutenanceData> {
    return request('/api/soutenance/questions', {
      method: 'POST',
      body: JSON.stringify({ question, reponse }),
    });
  },

  editSoutenanceQuestion(
    id: number,
    question: string,
    reponse: string
  ): Promise<{ ok: boolean; message: string } & SoutenanceData> {
    return request(`/api/soutenance/questions/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ question, reponse }),
    });
  },

  deleteSoutenanceQuestion(id: number): Promise<{ ok: boolean } & SoutenanceData> {
    return request(`/api/soutenance/questions/${id}`, { method: 'DELETE' });
  },

  addSoutenanceTache(texte: string): Promise<{ ok: boolean } & SoutenanceData> {
    return request('/api/soutenance/taches', { method: 'POST', body: JSON.stringify({ texte }) });
  },

  toggleSoutenanceTache(id: number, fait: boolean): Promise<{ ok: boolean } & SoutenanceData> {
    return request(`/api/soutenance/taches/${id}`, { method: 'PATCH', body: JSON.stringify({ fait }) });
  },

  seedSoutenanceTaches(): Promise<{ ok: boolean } & SoutenanceData> {
    return request('/api/soutenance/taches/seed', { method: 'POST', body: JSON.stringify({}) });
  },

  deleteSoutenanceTache(id: number): Promise<{ ok: boolean } & SoutenanceData> {
    return request(`/api/soutenance/taches/${id}`, { method: 'DELETE' });
  },

  // Administration
  getAdminOverview(): Promise<AdminOverviewData> {
    return request('/api/admin/overview');
  },

  inspectUserSpace(userId: number): Promise<SupervisedUserDetail> {
    return request(`/api/admin/users/${userId}/inspect`);
  },

  manageUser(
    userId: number,
    payload: {
      action:
        | 'toggle_active'
        | 'verify_email'
        | 'set_role'
        | 'reset_recovery'
        | 'set_password'
        | 'seed_starter'
        | 'delete_user';
      role?: 'admin' | 'user';
      newPassword?: string;
    }
  ): Promise<{ ok: boolean; message: string; recoveryCode?: string }> {
    return request(`/api/admin/users/${userId}/manage`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  adminDeleteContent(
    userId: number,
    kind: 'portail' | 'document' | 'note' | 'video' | 'semestre' | 'ue' | 'matiere',
    itemId: number
  ): Promise<{ ok: boolean; message: string }> {
    return request(`/api/admin/users/${userId}/delete-content`, {
      method: 'POST',
      body: JSON.stringify({ kind, itemId }),
    });
  },
};
