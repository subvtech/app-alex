import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';

const TRAIL_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    description: { type: 'string' },
    objective: { type: 'string' },
    audience: { type: 'string' },
    stages: {
      type: 'array',
      minItems: 2,
      maxItems: 12,
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          objective: { type: 'string' },
          activity: { type: 'string' },
          resources: { type: 'string' },
          durationMinutes: { type: 'integer', minimum: 5, maximum: 240 },
        },
        required: ['title', 'objective', 'activity', 'resources', 'durationMinutes'],
        additionalProperties: false,
      },
    },
  },
  required: ['title', 'description', 'objective', 'audience', 'stages'],
  additionalProperties: false,
} as const;

interface TrailReference {
  name: string;
  type: string;
  content?: string;
}

interface GenerateTrailBody {
  planId: number;
  providerId: number;
  prompt: string;
  provider?: {
    type: 'gemini' | 'copilot' | 'grok' | 'claude' | 'local' | 'custom';
    model: string;
    endpoint: string;
  };
  references?: TrailReference[];
  currentPreview?: Record<string, unknown>;
  instructions?: string;
  mode?: 'generate' | 'refine';
}

const SYSTEM_PROMPT = `Voce cria trilhas de aprendizagem para educadores brasileiros.
Gere conteudo em portugues do Brasil, claro, pratico e progressivo.
Retorne apenas o JSON solicitado pelo schema.
Nomes de etapas devem ser objetivos e distintos.
Atividades devem ser aplicaveis em sala de aula ou em estudo autonomo.
Nao invente informacoes que nao estejam no contexto fornecido.`;

const isPositiveInteger = (value: unknown) => Number.isSafeInteger(value) && Number(value) > 0;

const normalizePreview = (preview: any) => {
  if (!preview || typeof preview !== 'object') return null;

  const stages = Array.isArray(preview.stages)
    ? preview.stages
        .map((stage: any) => ({
          title: String(stage?.title ?? '').trim(),
          objective: String(stage?.objective ?? '').trim(),
          activity: String(stage?.activity ?? '').trim(),
          resources: String(stage?.resources ?? '').trim(),
          durationMinutes: Math.min(240, Math.max(5, Number(stage?.durationMinutes) || 30)),
        }))
        .filter((stage: any) => stage.title)
    : [];

  if (!String(preview.title ?? '').trim() || !stages.length) return null;

  return {
    title: String(preview.title).trim(),
    description: String(preview.description ?? '').trim(),
    objective: String(preview.objective ?? '').trim(),
    audience: String(preview.audience ?? '').trim(),
    stages,
  };
};

const parseJsonResponse = (text: string) => {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('A IA retornou uma resposta sem JSON valido.');
  return JSON.parse(text.slice(start, end + 1));
};

export default defineEventHandler(async (event) => {
  const body = await readBody<GenerateTrailBody>(event);
  const prompt = body.mode === 'refine' ? body.instructions?.trim() : body.prompt?.trim();

  if (!isPositiveInteger(body.planId) || !isPositiveInteger(body.providerId)) {
    throw createError({ statusCode: 400, message: 'Plano ou provedor invalido.' });
  }
  if (!prompt) {
    throw createError({ statusCode: 400, message: 'Informe o conteudo ou as instrucoes de melhoria.' });
  }
  if (!body.provider) {
    throw createError({ statusCode: 400, message: 'Selecione um provedor de IA.' });
  }

  const contextParts = [
    body.mode === 'refine'
      ? `Melhore o preview atual desta trilha conforme as instrucoes:\n${prompt}`
      : `Crie uma trilha a partir deste pedido:\n${prompt}`,
  ];

  if (body.mode === 'refine') {
    const preview = normalizePreview(body.currentPreview);
    if (!preview) throw createError({ statusCode: 400, message: 'Preview atual invalido.' });
    contextParts.push(`Preview atual:\n${JSON.stringify(preview)}`);
  }

  const references = (body.references ?? [])
    .filter((reference) => reference?.name)
    .slice(0, 8)
    .map((reference) => {
      const content = reference.content?.trim();
      return content
        ? `Anexo ${reference.name}:\n${content.slice(0, 12000)}`
        : `Anexo ${reference.name} (${reference.type || 'tipo desconhecido'})`;
    });

  if (references.length) contextParts.push(`Contexto dos anexos:\n${references.join('\n\n')}`);
  contextParts.push('A resposta deve conter exatamente os campos do schema, sem texto adicional.');

  const provider = body.provider;
  const userPrompt = contextParts.join('\n\n');
  let text = '';

  try {
    if (provider.type === 'claude') {
      const apiKey = process.env.ANTHROPIC_API_KEY;
      if (!apiKey) throw createError({ statusCode: 503, message: 'ANTHROPIC_API_KEY nao configurada.' });

      const client = new Anthropic({ apiKey });
      const response = await client.messages.create({
        model: provider.model || 'claude-sonnet-4-20250514',
        max_tokens: 16000,
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: userPrompt }],
      });
      const block = response.content.find((item) => item.type === 'text');
      if (!block || block.type !== 'text') throw new Error('A IA nao retornou texto.');
      text = block.text;
    } else if (provider.type === 'gemini') {
      const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY;
      if (!apiKey) throw createError({ statusCode: 503, message: 'GEMINI_API_KEY nao configurada.' });

      const client = new OpenAI({
        apiKey,
        baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai',
      });
      const response = await client.chat.completions.create({
        model: provider.model || 'gemini-2.5-flash',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
        response_format: { type: 'json_object' },
      });
      text = response.choices[0]?.message?.content ?? '';
    } else {
      const apiKey = process.env.OPEN_AI_KEY;
      const endpoint = provider.endpoint?.trim();
      if (!endpoint && !apiKey) {
        throw createError({ statusCode: 503, message: 'Chave ou endpoint do provedor nao configurado.' });
      }

      const client = new OpenAI({
        apiKey: apiKey || 'local-provider',
        baseURL: endpoint || undefined,
      });
      const response = await client.chat.completions.create({
        model: provider.model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
        response_format: { type: 'json_object' },
      });
      text = response.choices[0]?.message?.content ?? '';
    }

    const preview = normalizePreview(parseJsonResponse(text));
    if (!preview) throw createError({ statusCode: 502, message: 'A IA retornou uma trilha incompleta.' });
    return preview;
  } catch (error: any) {
    if (error?.statusCode) throw error;
    console.error('[trails/generate]', error);
    throw createError({
      statusCode: error?.status ?? 502,
      message: error?.message || 'Falha ao gerar a trilha.',
    });
  }
});
