/** Logs the message only, so customer data inside error objects never reaches the console. */
export function logError(scope: string, error: unknown): void {
  console.error(`[${scope}]`, error instanceof Error ? error.message : 'Unknown error');
}
