/**
 * Guarda de Separação Efetiva Desenvolvimento vs. Produção.
 * Garante que o Laboratório de Arquivos e Internamentos e os dados sintéticos
 * funcionam exclusivamente em ambiente de desenvolvimento e nunca executam
 * mutações na base Firestore ou serviços de produção.
 */

export function isDevLabEnvironment(): boolean {
  return import.meta.env?.DEV === true;
}

export function assertDevSandboxOnly(operationName: string): void {
  if (!isDevLabEnvironment()) {
    throw new Error(
      `Operação "${operationName}" bloqueada fora do ambiente de desenvolvimento para proteção de produção.`
    );
  }
}
