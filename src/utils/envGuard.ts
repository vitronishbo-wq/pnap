/**
 * Guarda de Separação Efetiva Desenvolvimento vs. Produção.
 * Garante que o Laboratório de Arquivos e Internamentos e os dados sintéticos
 * funcionam exclusivamente em ambiente de desenvolvimento e nunca executam
 * mutações na base Firestore ou serviços de produção.
 */

export function isDevLabEnvironment(): boolean {
  if (import.meta.env?.PROD === true) {
    return false;
  }
  return import.meta.env?.DEV === true;
}

export function assertDevSandboxOnly(operationName: string): void {
  if (!isDevLabEnvironment()) {
    throw new Error(
      `Operação "${operationName}" bloqueada fora do ambiente de desenvolvimento para proteção de produção.`
    );
  }
}

/**
 * Flag única centralizada de controlo do Modo de Avaliação Técnica (Sem Senha).
 * Para desligar o modo de avaliação em qualquer ambiente após aprovação da DGSP/DNT,
 * basta definir VITE_ENABLE_EVALUATION_MODE="false" sem alterar código de autenticação.
 */
export function isEvaluationModeEnabled(): boolean {
  const raw = import.meta.env?.VITE_ENABLE_EVALUATION_MODE;
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return true;
  }
  const normalized = String(raw).trim().toLowerCase();
  return !['false', '0', 'off', 'no'].includes(normalized);
}

