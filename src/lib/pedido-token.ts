import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Token do link público do pedido (SEC-08).
 *
 * O link `/pedido/[id]` mostra nome, itens e endereço. Antes bastava o id
 * (que circula no WhatsApp) — agora o link carrega `?t=<token>`, derivado do
 * id com a chave do servidor. Sem coluna nova e sem migração: o token é
 * determinístico e verificável só no servidor.
 *
 * Usa `CONFIG_SECRET_KEY` quando existir (mesma precedência da cifra do
 * painel); se não, `NEXTAUTH_SECRET`. Trocar a chave invalida links antigos.
 */

function chave(): string {
  const explicita = process.env.CONFIG_SECRET_KEY;
  if (explicita && explicita.length >= 16) return explicita;

  const fallback = process.env.NEXTAUTH_SECRET;
  if (!fallback) {
    throw new Error("Sem CONFIG_SECRET_KEY nem NEXTAUTH_SECRET: não dá para assinar o link do pedido.");
  }
  return fallback;
}

export function tokenPedido(id: string): string {
  return createHmac("sha256", chave()).update(`pedido:${id}`).digest("base64url");
}

export function tokenPedidoValido(id: string, token: string | null | undefined): boolean {
  if (!id || !token) return false;

  let esperado: string;
  try {
    esperado = tokenPedido(id);
  } catch {
    return false;
  }

  const recebidoBuf = Buffer.from(token, "utf8");
  const esperadoBuf = Buffer.from(esperado, "utf8");
  return (
    recebidoBuf.length === esperadoBuf.length &&
    timingSafeEqual(recebidoBuf, esperadoBuf)
  );
}
