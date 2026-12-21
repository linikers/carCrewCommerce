/**
 * Texto para `<title>` e `<meta name="description">`: o layout aplica o sufixo
 * " | Car Crew Garage" (18 chars), então o título-base precisa caber em 42
 * para o total não passar de 60 — acima disso o Google corta a marca.
 */
export const TITULO_BASE_MAX = 42;
export const DESCRICAO_MAX = 158;

/** Limpa espaços/quebras e corta em limite de palavra, sem passar de `max`. */
export function limitarTexto(texto: string, max: number): string {
  const limpo = texto.replace(/\s+/g, " ").trim();
  if (limpo.length <= max) return limpo;
  const corte = limpo.slice(0, max - 1);
  const espaco = corte.lastIndexOf(" ");
  const base = espaco > max * 0.6 ? corte.slice(0, espaco) : corte;
  return `${base.trim()}…`;
}

/** Descrição de produto pode ter várias linhas; meta description é uma só. */
export function descricaoMeta(texto: string | null | undefined, max = DESCRICAO_MAX): string {
  if (!texto) return "";
  return limitarTexto(texto, max);
}
