import { NextFunction, Request, RequestHandler, Response, Router } from 'express';
import * as adminCtrl from '../controllers/adminController.ts';
import * as authCtrl from '../controllers/authController.ts';
import * as dedicationCtrl from '../controllers/dedicationController.ts';
import * as matiereCtrl from '../controllers/matiereController.ts';
import * as portailCtrl from '../controllers/portailController.ts';
import * as programmeCtrl from '../controllers/programmeController.ts';
import * as soutenanceCtrl from '../controllers/soutenanceController.ts';
import * as videoCtrl from '../controllers/videoController.ts';

export const apiRouter = Router();

type RouteMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';
type AsyncRouteHandler = (req: Request, res: Response, next: NextFunction) => unknown;

const wrapAsync = (fn: AsyncRouteHandler): RequestHandler => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

for (const method of ['get', 'post', 'put', 'patch', 'delete'] as RouteMethod[]) {
  const orig = apiRouter[method].bind(apiRouter) as (path: unknown, ...handlers: RequestHandler[]) => Router;
  const routerRecord = apiRouter as unknown as Record<
    RouteMethod,
    (pathArg: unknown, ...handlers: AsyncRouteHandler[]) => Router
  >;
  routerRecord[method] = (pathArg, ...handlers) => orig(pathArg, ...handlers.map((h) => wrapAsync(h)));
}

// Santé & Bootstrap
apiRouter.get('/health', authCtrl.health);
apiRouter.get('/bootstrap', authCtrl.bootstrap);
apiRouter.post('/install', authCtrl.installAdmin);

// Authentification, Vérification E-mail & Compte
apiRouter.post('/auth/login', authCtrl.login);
apiRouter.post('/auth/register', authCtrl.register);
apiRouter.post('/auth/verify-email', authCtrl.verifyEmail);
apiRouter.post('/auth/resend-code', authCtrl.resendVerificationCode);
apiRouter.post('/auth/reset', authCtrl.resetPassword);
apiRouter.post('/auth/logout', authCtrl.logout);
apiRouter.post('/account/password', authCtrl.changePassword);
apiRouter.post('/account/recovery', authCtrl.regenerateRecoveryCode);
apiRouter.post('/account/email/request', authCtrl.requestEmailChange);
apiRouter.post('/account/email/verify', authCtrl.verifyEmailChange);

// Gestion des Portails personnels (GLAR Portail + Portails créés par l'utilisateur)
apiRouter.get('/portails', portailCtrl.listPortails);
apiRouter.post('/portails', portailCtrl.createPortail);
apiRouter.patch('/portails/:id', portailCtrl.updatePortail);
apiRouter.delete('/portails/:id', portailCtrl.deletePortail);

// Dédicace verrouillée ("Code source du cœur")
apiRouter.get('/dedication/status', dedicationCtrl.status);
apiRouter.post('/dedication/unlock', dedicationCtrl.unlock);
apiRouter.post('/dedication/lock', dedicationCtrl.lock);
apiRouter.get('/dedication/photo', dedicationCtrl.servePhoto);

// Mon Programme (Semestres, UEs, Matières)
apiRouter.get('/programme', programmeCtrl.getProgramme);
apiRouter.post('/programme/starter', programmeCtrl.importStarter);
apiRouter.post('/semestres', programmeCtrl.addSemestre);
apiRouter.delete('/semestres/:id', programmeCtrl.deleteSemestre);
apiRouter.post('/ues', programmeCtrl.addUe);
apiRouter.delete('/ues/:id', programmeCtrl.deleteUe);
apiRouter.post('/matieres', programmeCtrl.addMatiere);
apiRouter.patch('/matieres/:id/statut', programmeCtrl.updateMatiereStatut);
apiRouter.delete('/matieres/:id', programmeCtrl.deleteMatiere);
apiRouter.patch('/programme/rename', programmeCtrl.renameItem);

// Détail Matière, Documents & Notes
apiRouter.get('/matieres/:id', matiereCtrl.getMatiereDetail);
apiRouter.post('/matieres/:id/documents', matiereCtrl.uploadDocuments);
apiRouter.delete('/matieres/:id/documents/:docId', matiereCtrl.deleteDocument);
apiRouter.get('/documents/:id', matiereCtrl.serveDocument);
apiRouter.get('/documents/:id/preview', matiereCtrl.previewDocumentExtracted);
apiRouter.post('/matieres/:id/notes', matiereCtrl.addNote);
apiRouter.put('/matieres/:id/notes/:noteId', matiereCtrl.editNote);
apiRouter.delete('/matieres/:id/notes/:noteId', matiereCtrl.deleteNote);

// Vidéos (Motivation & Matières)
apiRouter.get('/motivation/videos', videoCtrl.listMotivationVideos);
apiRouter.post('/videos', videoCtrl.addVideo);
apiRouter.patch('/videos/:id', videoCtrl.renameVideo);
apiRouter.delete('/videos/:id', videoCtrl.deleteVideo);

// Soutenance
apiRouter.get('/soutenance', soutenanceCtrl.getSoutenance);
apiRouter.post('/soutenance/infos', soutenanceCtrl.saveInfos);
apiRouter.post('/soutenance/plan', soutenanceCtrl.addPlan);
apiRouter.post('/soutenance/plan/seed', soutenanceCtrl.seedPlan);
apiRouter.delete('/soutenance/plan/:id', soutenanceCtrl.deletePlan);
apiRouter.post('/soutenance/questions', soutenanceCtrl.addQuestion);
apiRouter.put('/soutenance/questions/:id', soutenanceCtrl.editQuestion);
apiRouter.delete('/soutenance/questions/:id', soutenanceCtrl.deleteQuestion);
apiRouter.post('/soutenance/taches', soutenanceCtrl.addTache);
apiRouter.patch('/soutenance/taches/:id', soutenanceCtrl.toggleTache);
apiRouter.post('/soutenance/taches/seed', soutenanceCtrl.seedTaches);
apiRouter.delete('/soutenance/taches/:id', soutenanceCtrl.deleteTache);

// Administration & Supervision globale
apiRouter.get('/admin/overview', adminCtrl.getAdminOverview);
apiRouter.get('/admin/users/:id/inspect', adminCtrl.inspectUserSpace);
apiRouter.post('/admin/users/:id/manage', adminCtrl.manageUser);
apiRouter.post('/admin/users/:id/delete-content', adminCtrl.adminDeleteContent);
