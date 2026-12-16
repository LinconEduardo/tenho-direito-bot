/** Senha que prova que a chamada veio do Telegram. Derivada do token, para não haver outro segredo a guardar. */
export async function segredoWebhook(token: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`webhook:${token}`));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
