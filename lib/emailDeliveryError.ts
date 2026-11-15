export class DefinitiveEmailRejectionError extends Error {
  constructor(name: string, statusCode: number) {
    super(`Email provider rejected request: ${name} (${statusCode})`);
    this.name = "DefinitiveEmailRejectionError";
  }
}

export function emailProviderError(error: { name: string; statusCode?: number | null }): Error {
  const status = error.statusCode;
  if (status === 400 || status === 401 || status === 403 || status === 422) {
    return new DefinitiveEmailRejectionError(error.name, status);
  }
  return new Error(`Email provider outcome uncertain: ${error.name} (${status ?? "unknown"})`);
}
