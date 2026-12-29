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
  if (
    import.meta.env?.MODE === 'test' ||
    (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test')
  ) {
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

export function isProductionRuntime(): boolean {
  return import.meta.env?.PROD === true;
}

/**
 * Flag única centralizada de controlo do Modo de Avaliação Técnica (Sem Senha).
 * Assume `false` por omissão (fail-closed em produção) e só ativa quando
 * `VITE_ENABLE_EVALUATION_MODE === "true"` de forma explícita.
 */
export function isEvaluationModeEnabled(rawOverride?: unknown): boolean {
  const raw =
    rawOverride !== undefined
      ? rawOverride
      : import.meta.env?.VITE_ENABLE_EVALUATION_MODE;
  if (raw === undefined || raw === null) {
    return false;
  }
  return String(raw).trim().toLowerCase() === 'true';
}

