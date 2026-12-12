import { forwardToGoogleAppsScript, resolveEffectiveServerConfig } from '../_driveUtils.js';
import { applySameOriginCors, checkRateLimit, getClientIpAddress } from '../_sessionUtils.js';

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
    if (!effective.webappUrl) {
      return res.status(200).json({
        status: 'success',
        configured: false,
        schoolInfo: null,
        courses: [],
      });
    }

    try {
      const dbRes = await forwardToGoogleAppsScript({
        targetUrl: effective.webappUrl,
        action: 'get',
        nocache: false,
      });
      const raw = (dbRes.body?.data || {}) as Record<string, any>;
      const rawSchool = raw.schoolInfo && typeof raw.schoolInfo === 'object' ? raw.schoolInfo : null;
      const safeSchoolInfo = rawSchool
        ? {
            name: rawSchool.name || '',
            tradeName: rawSchool.tradeName || rawSchool.fantasia || '',
            logoUrl: rawSchool.logoUrl || '',
            phone: rawSchool.phone || '',
            email: rawSchool.email || '',
            address: rawSchool.address || '',
            city: rawSchool.city || '',
            state: rawSchool.state || '',
            cnpj: rawSchool.cnpj || '',
          }
        : null;

      const safeCourses = Array.isArray(raw.courses)
        ? raw.courses
            .filter((c: any) => c && typeof c === 'object' && c.active !== false)
            .map((c: any) => ({
              id: String(c.id || ''),
              name: String(c.name || ''),
              description: String(c.description || ''),
              monthlyFee: Number(c.monthlyFee || 0),
              durationMonths: Number(c.durationMonths || 12),
              level: String(c.level || ''),
              category: String(c.category || ''),
              active: c.active !== false,
            }))
        : [];

      return res.status(200).json({
        status: 'success',
        configured: true,
        schoolInfo: safeSchoolInfo,
        courses: safeCourses,
      });
    } catch {
      return res.status(200).json({
        status: 'success',
        configured: true,
        schoolInfo: null,
        courses: [],
      });
    }
  }

  if (req.method === 'POST') {
    const ip = getClientIpAddress(req);
    const limit = checkRateLimit(`public-enroll:${ip}`, 15, 10 * 60 * 1000);
    if (!limit.allowed) {
      return res.status(429).json({
        status: 'error',
        message: `Muitas solicitações. Aguarde ${limit.retryAfterSec}s e tente novamente.`,
      });
    }

    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      const studentName = String(body.studentName || '').trim().slice(0, 120);
      const email = String(body.email || '').trim().slice(0, 120);
      const phone = String(body.phone || '').trim().slice(0, 40);
      const courseId = String(body.courseId || '').trim().slice(0, 80);
      const courseName = String(body.courseName || '').trim().slice(0, 120);
      const preferredShift = String(body.preferredShift || 'Manhã').trim().slice(0, 40);
      const cpf = String(body.cpf || '').trim().slice(0, 20);
      const birthDate = String(body.birthDate || '').trim().slice(0, 20);
      const notes = String(body.notes || '').trim().slice(0, 500);

      if (studentName.length < 3 || (!phone && !email)) {
        return res.status(400).json({
          status: 'error',
          message: 'Informe o nome completo e ao menos um telefone ou e-mail para contato.',
        });
      }

      const newPre = {
        id: `pre-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        studentName,
        email,
        phone,
        cpf: cpf || undefined,
        birthDate: birthDate || undefined,
        courseId,
        courseName,
        preferredShift,
        notes: notes || undefined,
        createdAt: new Date().toISOString(),
        status: 'Pendente',
      };

      let driveSynced = false;
      if (effective.webappUrl) {
        const freshDb = await forwardToGoogleAppsScript({
          targetUrl: effective.webappUrl,
          action: 'get',
          nocache: true,
        });
        if (freshDb.status === 200) {
          const base =
            freshDb.body?.data && typeof freshDb.body.data === 'object'
              ? { ...(freshDb.body.data as Record<string, any>) }
              : {};
          const existingPre = Array.isArray(base.preEnrollments) ? base.preEnrollments : [];
          base.preEnrollments = [newPre, ...existingPre];
          const existingNotifs = Array.isArray(base.notifications) ? base.notifications : [];
          base.notifications = [
            {
              id: `notif-${Date.now()}`,
              title: 'Nova Pré-Matrícula Online',
              message: `${newPre.studentName} enviou solicitação para ${newPre.courseName || 'curso'}.`,
              type: 'info',
              link: '/secretaria',
              timestamp: 'Agora mesmo',
              read: false,
            },
            ...existingNotifs.slice(0, 49),
          ];
          const saveRes = await forwardToGoogleAppsScript({
            targetUrl: effective.webappUrl,
            action: 'save',
            data: base,
          });
          driveSynced = saveRes.status === 200 && saveRes.body?.status === 'success';
        }
      }

      return res.status(201).json({
        status: 'success',
        driveSynced,
        preEnrollment: newPre,
      });
    } catch (err: any) {
      return res.status(500).json({
        status: 'error',
        message: err?.message || 'Erro ao registrar pré-matrícula.',
      });
    }
  }

  return res.status(405).json({ status: 'error', message: 'Método não permitido.' });
}
