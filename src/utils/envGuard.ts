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
 * Período ativo de avaliação técnica sem credencial (Direcção Geral do Serviço Penitenciário).
 * Enquanto `true`, o navegador abre diretamente em "Login/Teste" sem palavra-passe, Google ou PIN
 * (com o Portal Administrativo CENTRAL_ADMIN mantido bloqueado).
 * Para reativar autenticação obrigatória ao fim dos testes, alterar para `false`.
 */
export const PASSWORDLESS_TRIAL_ENABLED = true;

/**
 * Flag única centralizada de controlo do Modo de Avaliação Técnica (Sem Senha).
 * Assume `false` por omissão fora do período de testes (fail-closed) e só ativa
 * quando `PASSWORDLESS_TRIAL_ENABLED` está ativo no navegador ou `VITE_ENABLE_EVALUATION_MODE === "true"`.
 */
export function isEvaluationModeEnabled(rawOverride?: unknown): boolean {
  if (rawOverride !== undefined) {
    if (rawOverride === null) {
      return false;
    }
    return String(rawOverride).trim().toLowerCase() === 'true';
  }
  if (PASSWORDLESS_TRIAL_ENABLED && typeof window !== 'undefined') {
    return true;
  }
  const raw =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env.VITE_ENABLE_EVALUATION_MODE
      : undefined;
  if (raw === undefined || raw === null) {
    return false;
  }
  return String(raw).trim().toLowerCase() === 'true';
}

