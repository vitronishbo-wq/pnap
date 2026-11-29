/**
 * Guarda de Separação Efetiva Desenvolvimento vs. Produção.
 * Garante que o Laboratório de Arquivos e Internamentos e os dados sintéticos
 * funcionam exclusivamente em ambiente de desenvolvimento e nunca executam
 * mutações na base Firestore ou serviços de produção.
 */

export function isDevLabEnvironment(): boolean {
  const isViteDev = Boolean(import.meta.env?.DEV);
  if (isViteDev) return true;

  if (typeof window !== 'undefined' && window.location?.hostname) {
    const host = window.location.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.startsWith('ais-dev-')
    ) {
      return true;
    }
  }

  return false;
}

export function assertDevSandboxOnly(operationName: string): void {
  if (!isDevLabEnvironment()) {
    throw new Error(
      `Operação "${operationName}" bloqueada fora do ambiente de desenvolvimento para proteção de produção.`
    );
  }
}
