import {
  fetchFullDatabaseSnapshotFromGas,
  forwardToGoogleAppsScript,
  resolveEffectiveServerConfig,
} from '../_driveUtils.js';
import { applySameOriginCors, checkRateLimit, getClientIpAddress } from '../_sessionUtils.js';

function roundToHourIso(iso: string): string {
  const d = new Date(iso);
  d.setMinutes(0, 0, 0);
  return d.toISOString();
}

export default async function handler(req: any, res: any) {
  const originAllowed = applySameOriginCors(req, res, 'GET, POST, OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(originAllowed ? 204 : 403).end();
  }

  if (!originAllowed) {
    return res.status(403).json({ status: 'error', message: 'Origem não autorizada.' });
  }

  const effective = resolveEffectiveServerConfig();

  if (req.method === 'GET') {
    const slug = String(req.query?.slug || '').trim().toLowerCase();
    if (!effective.webappUrl) {
      return res.status(200).json({
        status: 'success',
        configured: false,
        schoolInfo: null,
        courses: [],
        survey: null,
      });
    }

    try {
      const dbRes = await fetchFullDatabaseSnapshotFromGas({
        targetUrl: effective.webappUrl,
        nocache: true,
      });
      const raw = (dbRes.ok && dbRes.data ? dbRes.data : {}) as Record<string, any>;
      const rawSchool =
        raw.schoolInfo && typeof raw.schoolInfo === 'object' ? raw.schoolInfo : null;
      const safeSchoolInfo = rawSchool
        ? {
            name: rawSchool.name || '',
            tradeName: rawSchool.tradeName || rawSchool.fantasia || '',
            logoUrl: rawSchool.logoUrl || '',
            phone: rawSchool.phone || '',
            email: rawSchool.email || '',
            city: rawSchool.city || '',
            state: rawSchool.state || '',
          }
        : null;

      const safeCourses = Array.isArray(raw.courses)
        ? raw.courses
            .filter((c: any) => c && typeof c === 'object' && c.active !== false)
            .map((c: any) => ({
              id: String(c.id || ''),
              name: String(c.name || ''),
            }))
        : [];

      const surveys = Array.isArray(raw.surveys) ? raw.surveys : [];
      const found = slug
        ? surveys.find(
            (s: any) =>
              s &&
              typeof s === 'object' &&
              (String(s.slug || '').toLowerCase() === slug ||
                String(s.id || '').toLowerCase() === slug)
          ) || null
        : null;

      return res.status(200).json({
        status: 'success',
        configured: true,
        schoolInfo: safeSchoolInfo,
        courses: safeCourses,
        survey: found,
      });
    } catch {
      return res.status(200).json({
        status: 'success',
        configured: true,
        schoolInfo: null,
        courses: [],
        survey: null,
      });
    }
  }

  if (req.method === 'POST') {
    const ip = getClientIpAddress(req);
    const limit = checkRateLimit(`public-survey:${ip}`, 30, 10 * 60 * 1000);
    if (!limit.allowed) {
      return res.status(429).json({
        status: 'error',
        message: `Muitas tentativas. Aguarde ${limit.retryAfterSec}s e tente novamente.`,
      });
    }

    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      const surveyId = String(body.surveyId || '').trim().slice(0, 100);
      const respondentType = String(body.respondentType || 'anonimo').trim().slice(0, 32);
      const respondentName = String(body.respondentName || '').trim().slice(0, 120);
      const respondentPhone = String(body.respondentPhone || '').trim().slice(0, 40);
      const respondentEmail = String(body.respondentEmail || '').trim().slice(0, 120);
      const courseOfInterest = String(body.courseOfInterest || '').trim().slice(0, 120);
      const answers = body.answers && typeof body.answers === 'object' ? body.answers : {};
      const computedScorePercent =
        typeof body.computedScorePercent === 'number' && Number.isFinite(body.computedScorePercent)
          ? Math.max(0, Math.min(100, body.computedScorePercent))
          : undefined;
      const npsScore =
        typeof body.npsScore === 'number' && Number.isFinite(body.npsScore)
          ? Math.max(0, Math.min(10, body.npsScore))
          : undefined;
      const isNewLead = Boolean(body.isNewLead);

      if (!surveyId) {
        return res.status(400).json({ status: 'error', message: 'Pesquisa inválida.' });
      }

      const nowIso = new Date().toISOString();
      let driveSynced = false;
      let savedLeadId: string | undefined = undefined;
      let alreadyParticipated = false;

      if (effective.webappUrl) {
        const freshDb = await fetchFullDatabaseSnapshotFromGas({
          targetUrl: effective.webappUrl,
          nocache: true,
        });

        if (freshDb.ok && freshDb.data && typeof freshDb.data === 'object') {
          const base = { ...freshDb.data } as Record<string, any>;
          const surveys = Array.isArray(base.surveys) ? base.surveys : [];
          const survey = surveys.find((s: any) => s && s.id === surveyId);

          if (!survey) {
            return res.status(404).json({ status: 'error', message: 'Pesquisa não encontrada.' });
          }
          if (survey.status === 'encerrada') {
            return res
              .status(400)
              .json({ status: 'error', message: 'Esta pesquisa já foi encerrada.' });
          }

          const privacyMode = String(survey.privacyMode || 'nominal');
          const isAnonymous = privacyMode === 'anonima_com_controle' || (!respondentName && privacyMode === 'geral_aberto');

          const existingParticipations = Array.isArray(base.surveyParticipations)
            ? base.surveyParticipations
            : [];
          const existingResponses = Array.isArray(base.surveyResponses) ? base.surveyResponses : [];

          const cleanPhoneDigits = respondentPhone.replace(/\D/g, '');
          if (privacyMode === 'anonima_com_controle' && (respondentName || cleanPhoneDigits)) {
            alreadyParticipated = existingParticipations.some((p: any) => {
              if (p.surveyId !== surveyId) return false;
              const pDigits = String(p.participantPhone || '').replace(/\D/g, '');
              if (cleanPhoneDigits && pDigits && pDigits === cleanPhoneDigits) return true;
              if (
                respondentName &&
                String(p.participantName || '').trim().toLowerCase() ===
                  respondentName.toLowerCase()
              ) {
                return true;
              }
              return false;
            });
            if (alreadyParticipated) {
              return res.status(409).json({
                status: 'error',
                message: 'Sua participação nesta pesquisa já foi registrada anteriormente.',
              });
            }
          }

          // Create new lead in Comercial if requested and allowed
          if (isNewLead && respondentName && respondentPhone && (survey.allowNewLeads || privacyMode === 'geral_aberto')) {
            const leadId = `lead-srv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
            savedLeadId = leadId;
            const newLead = {
              id: leadId,
              name: respondentName,
              phone: respondentPhone,
              email: respondentEmail,
              courseOfInterest: courseOfInterest || 'Interesse Geral',
              preferredShift: 'Tarde',
              stage: 'novo',
              source: `Pesquisa: ${survey.title}`.slice(0, 80),
              estimatedValue: 0,
              assignedTo: 'Equipe Comercial',
              notes: `Lead captado automaticamente ao responder à pesquisa "${survey.title}".`,
              createdAt: nowIso,
              noFunil: true,
              statusLead: 'ativo',
              classificacao: 'Morno',
              interactions: [
                {
                  id: `int-${Date.now()}`,
                  date: nowIso,
                  type: 'WhatsApp',
                  notes: `Respondeu à pesquisa "${survey.title}" pelo link público.`,
                  user: 'Sistema (Pesquisas)',
                },
              ],
            };
            const existingLeads = Array.isArray(base.leads) ? base.leads : [];
            base.leads = [newLead, ...existingLeads];
          }

          // Record participation (who answered)
          let participationId: string | undefined = undefined;
          if (respondentName || respondentPhone) {
            participationId = `spart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
            const newParticipation = {
              id: participationId,
              surveyId,
              participantType: isNewLead ? 'novo_lead' : respondentType,
              participantName: respondentName || 'Participante',
              participantPhone: respondentPhone || undefined,
              participantEmail: respondentEmail || undefined,
              leadId: savedLeadId,
              respondedAt: nowIso,
            };
            base.surveyParticipations = [newParticipation, ...existingParticipations];
          }

          // Record response — strictly detached when anonymous!
          const responseId = `sresp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          const newResponse = isAnonymous
            ? {
                id: responseId,
                surveyId,
                anonymous: true,
                respondentType: 'anonimo',
                answers,
                computedScorePercent,
                npsScore,
                submittedAt: roundToHourIso(nowIso),
              }
            : {
                id: responseId,
                surveyId,
                anonymous: false,
                participationId,
                respondentType: isNewLead ? 'novo_lead' : respondentType,
                respondentName: respondentName || undefined,
                respondentPhone: respondentPhone || undefined,
                respondentEmail: respondentEmail || undefined,
                leadId: savedLeadId,
                answers,
                computedScorePercent,
                npsScore,
                submittedAt: nowIso,
              };

          base.surveyResponses = [newResponse, ...existingResponses];

          const existingNotifs = Array.isArray(base.notifications) ? base.notifications : [];
          base.notifications = [
            {
              id: `notif-${Date.now()}`,
              title: isNewLead ? 'Novo Lead via Pesquisa' : 'Nova Resposta de Pesquisa',
              message: isAnonymous
                ? `Nova resposta anônima registrada em "${survey.title}".`
                : `${respondentName || 'Visitante'} respondeu à pesquisa "${survey.title}".`,
              type: isNewLead ? 'warning' : 'info',
              link: isNewLead ? '/comercial' : '/marketing',
              timestamp: 'Agora mesmo',
              read: false,
            },
            ...existingNotifs.slice(0, 49),
          ];

          const saveRes = await forwardToGoogleAppsScript({
            targetUrl: effective.webappUrl,
            action: 'save',
            data: base,
            extraBody: { mergeOnly: true },
          });
          driveSynced = saveRes.status === 200 && saveRes.body?.status === 'success';
        }
      }

      return res.status(201).json({
        status: 'success',
        driveSynced,
        leadId: savedLeadId,
      });
    } catch (err: any) {
      return res.status(500).json({
        status: 'error',
        message: err?.message || 'Erro ao registrar resposta da pesquisa.',
      });
    }
  }

  return res.status(405).json({ status: 'error', message: 'Método não permitido.' });
}
