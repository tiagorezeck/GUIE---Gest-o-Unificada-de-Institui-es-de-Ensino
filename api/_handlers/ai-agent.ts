import { GoogleGenAI, Type, type FunctionDeclaration } from '@google/genai';
import { applySameOriginCors, checkRateLimit, getClientIpAddress } from '../_sessionUtils.js';

const MODEL_CANDIDATES = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const;
const PER_CALL_TIMEOUT_MS = 15_000;

const AGENT_TOOLS: FunctionDeclaration[] = [
  {
    name: 'navigate_to_screen',
    description:
      'Gera um atalho de navegação direta para abrir uma tela e sub-aba específica do sistema escolar conforme as permissões do usuário.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        route: {
          type: Type.STRING,
          description:
            'Rota principal: "/", "/secretaria", "/comercial", "/marketing", "/professores", "/adm", "/financeiro", "/rh", "/ponto", "/configuracoes", "/aluno", "/familia".',
        },
        subTab: {
          type: Type.STRING,
          description:
            'Sub-aba opcional: Secretaria ("0"=Dashboard, "1"=Alunos, "2"=Turmas, "3"=Pré-Matrículas, "4"=Novo Aluno, "5"=Nova Turma, "6"=Horários/Calendário, "7"=Secretaria Digital, "8"=Conf. Escola); ADM ("0"=Dashboard, "2"=Contratos, "3"=Fluxo Financeiro, "4"=Boletos, "6"=Contas, "7"=Gestão Financeira); Professores ("0"=Visão Geral, "1"=Diário & Turmas, "2"=Exercícios, "3"=Central de Correções, "4"=Meus Alunos, "5"=Ocorrências Pedagógicas); RH ("colaboradores"|"pontos"|"documentos"|"fechamento"|"ocorrencias"|"cargos"); Configurações ("modulos"|"rbac"|"dados"|"acessos"|"escola").',
        },
        label: {
          type: Type.STRING,
          description: 'Texto curto e direto para o botão de navegação (máx. 5 palavras).',
        },
      },
      required: ['route', 'label'],
    },
  },
  {
    name: 'open_entity_modal',
    description:
      'Gera um botão direto para abrir o modal de um registro específico (ficha completa do aluno, edição contratual/cadastral, boleto, contrato ou criação de termo aditivo).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        entityType: {
          type: Type.STRING,
          description:
            'Tipo do modal: "student_details" | "student_edit" | "billet" | "contract" | "contract_addendum".',
        },
        entityId: {
          type: Type.STRING,
          description: 'ID exato do registro encontrado no contexto.',
        },
        entityName: {
          type: Type.STRING,
          description: 'Nome do aluno, contrato ou pagador para exibição ou fallback de busca.',
        },
        label: {
          type: Type.STRING,
          description: 'Texto curto para o botão (ex.: "Abrir Ficha de Maria").',
        },
      },
      required: ['entityType', 'entityName', 'label'],
    },
  },
  {
    name: 'propose_system_action',
    description:
      'Propõe uma ação executável no sistema para o usuário revisar e confirmar antes de qualquer alteração nos dados.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        actionType: {
          type: Type.STRING,
          description:
            'Tipo da ação: "write_off_billet" | "update_doc_status" | "register_occurrence" | "update_pre_enrollment" | "review_ponto_adjustment" | "create_calendar_event".',
        },
        targetId: {
          type: Type.STRING,
          description: 'ID do registro alvo (boleto, pedido de documento, aluno, pré-matrícula ou ajuste de ponto).',
        },
        targetLabel: {
          type: Type.STRING,
          description: 'Nome/identificação legível do alvo.',
        },
        title: {
          type: Type.STRING,
          description: 'Título curto da ação proposta (ex.: "Dar baixa no boleto de Ana").',
        },
        summary: {
          type: Type.STRING,
          description: 'Resumo claro do que será gravado no sistema após a confirmação do usuário.',
        },
        paramsJson: {
          type: Type.STRING,
          description:
            'JSON serializado com parâmetros da ação. Exemplos: write_off_billet -> {"method":"Pix","amount":250}; update_doc_status -> {"status":"Disponível","pickupNotes":"Pronto na recepção"}; register_occurrence -> {"studentId":"...","studentName":"...","classId":"...","className":"...","type":"Atendimento aos Pais","severity":"média","title":"...","description":"..."}; update_pre_enrollment -> {"status":"Em Contato"}; review_ponto_adjustment -> {"decision":"Aprovado","reviewNotes":"..."}; create_calendar_event -> {"title":"...","date":"YYYY-MM-DD","startTime":"14:00","type":"reuniao"}.',
        },
      },
      required: ['actionType', 'targetLabel', 'title', 'summary'],
    },
  },
];

function normalizeRouteAndSubTab(routeRaw: unknown, subTabRaw: unknown, allowedRoutes: string[]) {
  const route = String(routeRaw || '/').trim();
  if (!allowedRoutes.includes(route)) {
    return null;
  }
  const subTabStr = subTabRaw !== undefined && subTabRaw !== null ? String(subTabRaw).trim() : '';
  const numericSubTab = /^\d+$/.test(subTabStr) ? Number(subTabStr) : subTabStr || undefined;
  return { route, subTab: numericSubTab };
}

function parseJsonSafe(raw?: string): Record<string, any> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function isTransientModelError(err: any): boolean {
  const status = Number(err?.status || err?.code || 0);
  if ([429, 500, 502, 503, 504].includes(status)) return true;
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('429') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('resource_exhausted') ||
    msg.includes('timeout') ||
    msg.includes('aborted')
  );
}

function formatFriendlyError(err: any): string {
  const msg = String(err?.message || err || '');
  if (isTransientModelError(err)) {
    return 'O Agente de IA está temporariamente com alta demanda no servidor. Aguarde alguns segundos e tente novamente.';
  }
  if (msg.toLowerCase().includes('api key') || msg.toLowerCase().includes('permission_denied')) {
    return 'Chave da API de IA inválida ou sem permissão no servidor.';
  }
  if (msg.startsWith('{')) {
    return 'Não foi possível obter resposta do Agente de IA neste momento. Tente novamente em instantes.';
  }
  return msg || 'Erro ao processar solicitação no Agente de IA.';
}

async function generateWithFallback(
  ai: GoogleGenAI,
  params: {
    contents: any[];
    systemInstruction: string;
    withTools?: boolean;
  }
) {
  let lastError: any = null;

  for (const model of MODEL_CANDIDATES) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), PER_CALL_TIMEOUT_MS);
      try {
        const res = await Promise.race([
          ai.models.generateContent({
            model,
            contents: params.contents,
            config: {
              systemInstruction: params.systemInstruction,
              ...(params.withTools ? { tools: [{ functionDeclarations: AGENT_TOOLS }] } : {}),
              abortSignal: controller.signal,
            },
          }),
          new Promise<never>((_, reject) => {
            controller.signal.addEventListener(
              'abort',
              () => reject(new Error('timeout')),
              { once: true }
            );
          }),
        ]);
        return { response: res, modelUsed: model };
      } finally {
        clearTimeout(timeoutId);
      }
    } catch (err: any) {
      lastError = err;
      if (!isTransientModelError(err)) {
        throw err;
      }
    }
  }

  throw lastError || new Error('Nenhum modelo de IA disponível no momento.');
}

export default async function aiAgentHandler(req: any, res: any) {
  applySameOriginCors(req, res);
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Método não permitido.' });
  }

  const clientIp = getClientIpAddress(req);
  const limit = checkRateLimit(`ai_agent:${clientIp}`, 40, 60_000);
  if (!limit.allowed) {
    return res.status(429).json({
      ok: false,
      error: 'Muitas consultas seguidas ao Agente. Aguarde alguns segundos e tente novamente.',
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      ok: false,
      error: 'GEMINI_API_KEY não configurada no servidor.',
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};

    // OCR real de comprovantes financeiros no servidor (sem chave no navegador e sem fallback fake)
    if (body.action === 'ocr_receipt') {
      const imageBase64 = String(body.imageBase64 || '').trim();
      const mimeType = String(body.mimeType || 'image/jpeg').trim().toLowerCase();
      const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];

      if (!imageBase64) {
        return res.status(400).json({ ok: false, error: 'Imagem do comprovante não enviada.' });
      }
      if (imageBase64.length > 8_000_000) {
        return res.status(413).json({
          ok: false,
          error: 'Arquivo muito grande para leitura (máximo ~6 MB).',
        });
      }
      if (!allowedMimes.includes(mimeType)) {
        return res.status(400).json({
          ok: false,
          error: `Formato não suportado para OCR: ${mimeType}. Use JPG, PNG, WebP ou PDF.`,
        });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const ocrPrompt = [
        'Analise este comprovante/recibo financeiro escolar e extraia APENAS dados reais visíveis na imagem.',
        'Retorne estritamente um objeto JSON válido com as chaves:',
        '- amount (number em reais, ex: 150.50; use 0 se não estiver legível)',
        '- date (string YYYY-MM-DD; omita ou use "" se não estiver legível)',
        '- description (string curta e objetiva descrevendo o pagamento/recebimento)',
        '- contact (string com o nome do favorecido/fornecedor/pagador; use "" se ilegível)',
        '- type ("saida" ou "entrada")',
        '- paymentMethod ("Pix", "Boleto", "Cartão de Crédito", "Cartão de Débito" ou "Dinheiro")',
        'Nunca invente valores ou nomes que não apareçam no documento.',
      ].join('\n');

      const { response: ocrRes } = await generateWithFallback(ai, {
        contents: [
          {
            role: 'user',
            parts: [
              { text: ocrPrompt },
              {
                inlineData: {
                  mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
                  data: imageBase64,
                },
              },
            ],
          },
        ],
        systemInstruction:
          'Você é um extrator OCR financeiro rigoroso. Responda SOMENTE JSON válido, sem markdown e sem texto adicional.',
        withTools: false,
      });

      const rawText = String(ocrRes.text || '').replace(/```json|```/gi, '').trim();
      const parsed = parseJsonSafe(rawText);
      if (!parsed || typeof parsed !== 'object' || Object.keys(parsed).length === 0) {
        return res.status(422).json({
          ok: false,
          error: 'Não foi possível ler dados legíveis neste comprovante. Tente uma foto mais nítida.',
        });
      }

      const amountNum = Number(parsed.amount);
      const validType =
        parsed.type === 'entrada' || parsed.type === 'saida' ? parsed.type : 'saida';
      return res.status(200).json({
        ok: true,
        draft: {
          amount: Number.isFinite(amountNum) && amountNum > 0 ? amountNum : undefined,
          date: /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.date || ''))
            ? String(parsed.date)
            : undefined,
          description: String(parsed.description || '').trim() || undefined,
          contact: String(parsed.contact || '').trim() || undefined,
          type: validType,
          paymentMethod: String(parsed.paymentMethod || '').trim() || undefined,
          status: 'confirmado',
        },
      });
    }

    const message = String(body.message || '').trim();
    if (!message) {
      return res.status(400).json({ ok: false, error: 'Mensagem vazia.' });
    }

    const history = Array.isArray(body.history) ? body.history.slice(-10) : [];
    const context = body.context && typeof body.context === 'object' ? body.context : {};
    const allowedRoutes: string[] = Array.isArray(context?.user?.allowedRoutes)
      ? context.user.allowedRoutes.map(String)
      : ['/'];

    const systemInstruction = [
      'Você é o Copiloto Operacional do Sistema Escolar (GUIE).',
      'Responda SEMPRE em português do Brasil, de forma objetiva, prática e acionável (tópicos curtos quando listar pendências).',
      'Use EXCLUSIVAMENTE os dados reais fornecidos no contexto JSON. Nunca invente alunos, valores, datas, IDs ou pendências.',
      `O usuário atual tem perfil "${context?.user?.role || 'gestor'}" e só pode acessar as rotas: ${allowedRoutes.join(', ')}. Nunca sugira ou crie atalho para rotas fora dessa lista.`,
      'Quando o usuário perguntar o que há para ver/resolver, explique claramente: (1) o que está acontecendo com nomes e valores reais, e (2) o que fazer na prática.',
      'Sempre que citar uma tela, pendência ou módulo, chame a ferramenta navigate_to_screen para gerar o botão direto até a tela/sub-aba exata.',
      'Sempre que citar um aluno, boleto ou contrato específico disponível no contexto, chame open_entity_modal com o ID exato quando aplicável.',
      'Quando o usuário pedir para executar ou resolver algo (ex.: dar baixa em boleto, atualizar status de documento, registrar ocorrência, aprovar ajuste de ponto, agendar reunião no calendário), NUNCA diga que já executou sozinho: use propose_system_action para apresentar o cartão de confirmação ao usuário.',
      'Contexto Operacional Atual da Escola (JSON):',
      JSON.stringify(context),
    ].join('\n');

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const contents: Array<{ role: 'user' | 'model'; parts: any[] }> = [];
    for (const h of history) {
      const text = String(h?.text || '').trim();
      if (!text) continue;
      contents.push({
        role: h?.role === 'model' ? 'model' : 'user',
        parts: [{ text }],
      });
    }
    contents.push({
      role: 'user',
      parts: [{ text: message }],
    });

    const { response } = await generateWithFallback(ai, {
      contents,
      systemInstruction,
      withTools: true,
    });

    const allCalls: any[] = [...(response.functionCalls || [])];
    let replyText = String(response.text || '').trim();

    if (allCalls.length > 0 && !replyText && response.candidates?.[0]?.content) {
      const fnResponses = allCalls.map((call) => ({
        functionResponse: {
          name: call.name,
          response: {
            prepared: true,
            note: 'Botão de navegação / cartão de confirmação pronto para exibição ao usuário.',
          },
        },
      }));

      try {
        const { response: followUp } = await generateWithFallback(ai, {
          contents: [
            ...contents,
            response.candidates[0].content as any,
            { role: 'user', parts: fnResponses },
          ],
          systemInstruction,
          withTools: false,
        });
        replyText = String(followUp.text || '').trim();
      } catch {
        // Fallback synthesis below if follow-up text generation fails transiently
      }
    }

    const navigations: Array<{ route: string; subTab?: string | number; label: string }> = [];
    const entityOpens: Array<{
      entityType: string;
      entityId?: string;
      entityName: string;
      label: string;
    }> = [];
    const proposedActions: Array<{
      id: string;
      actionType: string;
      targetId?: string;
      targetLabel: string;
      title: string;
      summary: string;
      params: Record<string, any>;
    }> = [];

    allCalls.forEach((call, idx) => {
      const args = (call?.args || {}) as Record<string, any>;
      if (call.name === 'navigate_to_screen') {
        const normalized = normalizeRouteAndSubTab(args.route, args.subTab, allowedRoutes);
        if (normalized) {
          const dup = navigations.some(
            (n) => n.route === normalized.route && String(n.subTab ?? '') === String(normalized.subTab ?? '')
          );
          if (!dup) {
            navigations.push({
              route: normalized.route,
              subTab: normalized.subTab,
              label: String(args.label || 'Abrir Tela'),
            });
          }
        }
      } else if (call.name === 'open_entity_modal') {
        const entityType = String(args.entityType || '').trim();
        const entityName = String(args.entityName || '').trim();
        if (entityType && entityName) {
          entityOpens.push({
            entityType,
            entityId: args.entityId ? String(args.entityId).trim() : undefined,
            entityName,
            label: String(args.label || `Abrir ${entityName}`),
          });
        }
      } else if (call.name === 'propose_system_action') {
        const actionType = String(args.actionType || '').trim();
        const title = String(args.title || 'Confirmar ação').trim();
        if (actionType) {
          proposedActions.push({
            id: `ai-act-${Date.now()}-${idx}`,
            actionType,
            targetId: args.targetId ? String(args.targetId).trim() : undefined,
            targetLabel: String(args.targetLabel || '').trim(),
            title,
            summary: String(args.summary || title).trim(),
            params: parseJsonSafe(args.paramsJson ? String(args.paramsJson) : undefined),
          });
        }
      }
    });

    if (!replyText) {
      if (proposedActions.length > 0) {
        replyText = 'Preparei a ação abaixo para sua confirmação antes de gravar no sistema.';
      } else if (navigations.length > 0 || entityOpens.length > 0) {
        replyText = 'Separei os atalhos diretos abaixo para você acessar rapidamente.';
      } else {
        replyText = 'Análise concluída. Como posso ajudar mais na gestão da escola?';
      }
    }

    return res.status(200).json({
      ok: true,
      reply: replyText,
      navigations,
      entityOpens,
      proposedActions,
    });
  } catch (err: any) {
    console.error('AI Agent Error:', err);
    const status = isTransientModelError(err) ? 503 : 500;
    return res.status(status).json({
      ok: false,
      error: formatFriendlyError(err),
    });
  }
}
