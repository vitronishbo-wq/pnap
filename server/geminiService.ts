import { GoogleGenAI } from '@google/genai';

let cachedClient: GoogleGenAI | null = null;

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_NOT_CONFIGURED');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build'
        }
      }
    });
  }
  return cachedClient;
}

type GeminiInteractionsClient = {
  interactions: Pick<GoogleGenAI['interactions'], 'create'>;
};

export async function generatePnapOperationalBrief(
  params: {
    prompt: string;
    provinceScope: string;
    contextSummary?: string;
  },
  options?: {
    client?: GeminiInteractionsClient;
    timeoutMs?: number;
  }
): Promise<{ text: string; model: string }> {
  const maxPromptLen = 4000;
  const maxContextLen = 8000;
  const trimmedPrompt = typeof params.prompt === 'string' ? params.prompt.trim() : '';
  const trimmedContext =
    typeof params.contextSummary === 'string' ? params.contextSummary.trim() : '';

  if (!trimmedPrompt) {
    throw new Error('GEMINI_VALIDATION_ERROR: Prompt vazio.');
  }
  if (trimmedPrompt.length > maxPromptLen) {
    throw new Error('GEMINI_VALIDATION_ERROR: Prompt excede o limite máximo de tamanho.');
  }
  if (
    params.contextSummary !== undefined &&
    typeof params.contextSummary !== 'string'
  ) {
    throw new Error('GEMINI_VALIDATION_ERROR: Contexto inválido.');
  }
  if (trimmedContext.length > maxContextLen) {
    throw new Error('GEMINI_VALIDATION_ERROR: Contexto excede o limite máximo de tamanho.');
  }

  const ai = options?.client ?? getGeminiClient();
  const model = 'gemini-4-hydrogen';

  const systemInstruction = [
    'És um módulo técnico de apoio administrativo do PNAP (Sistema Nacional de Administração Prisional de Angola - RDPA 2024).',
    'Responde em português formal e técnico, de forma objetiva.',
    `Âmbito territorial autorizado para esta consulta: ${params.provinceScope}.`,
    'Nunca inventes dados de reclusos, processos judiciais ou estatísticas fora do contexto fornecido.'
  ].join(' ');

  const fullContents = trimmedContext
    ? `Contexto autorizado (${params.provinceScope}):\n${trimmedContext}\n\nSolicitação:\n${trimmedPrompt}`
    : trimmedPrompt;

  const controller = new AbortController();
  const timeoutMs =
    typeof options?.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : 30000;
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const interaction = await ai.interactions.create(
      {
        model,
        input: fullContents,
        system_instruction: systemInstruction,
        store: false
      },
      {
        signal: controller.signal
      }
    );

    clearTimeout(timeoutId);

    const text = typeof interaction.output_text === 'string' ? interaction.output_text : '';
    return {
      text,
      model
    };
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    if (controller.signal.aborted) {
      throw new Error('GEMINI_TIMEOUT: A solicitação de IA excedeu o tempo limite.');
    }
    const errStr = err instanceof Error ? err.message : String(err);
    if (
      errStr.includes('401') ||
      errStr.includes('403') ||
      errStr.includes('API_KEY') ||
      errStr.includes('PERMISSION_DENIED')
    ) {
      throw new Error('GEMINI_AUTH_ERROR: Falha de autenticação com a chave de API Gemini.');
    }
    if (
      errStr.includes('429') ||
      errStr.includes('RESOURCE_EXHAUSTED') ||
      errStr.includes('QUOTA')
    ) {
      throw new Error('GEMINI_QUOTA_EXCEEDED: Cota de IA excedida ou limite de taxa atingido.');
    }
    if (
      errStr.includes('503') ||
      errStr.includes('UNAVAILABLE') ||
      errStr.includes('network') ||
      errStr.includes('fetch')
    ) {
      throw new Error('GEMINI_UNAVAILABLE: Serviço de IA temporariamente indisponível.');
    }
    throw new Error('GEMINI_API_ERROR: Erro interno no processamento de IA.');
  }
}
