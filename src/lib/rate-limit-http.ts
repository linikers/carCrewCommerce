import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

/**
 * Limite por IP nas rotas públicas de escrita (SEC-06).
 *
 * O contador usa a tabela `tentativas_login`, que já existe em produção —
 * não precisa de migração nem de serviço novo (Upstash/Redis), e sobrevive
 * entre instâncias serverless. As chaves `rl:<rota>:<ip>` não colidem com os
 * e-mails do limite de login.
 *
 * Em falha de banco a rota passa (fail-open): o limite é mitigação de abuso,
 * não pode derrubar a loja quando o contador está fora.
 */

function obterIp(req: Request): string {
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);

  const encaminhado = req.headers
    .get("x-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  return (encaminhado || "desconhecido").slice(0, 64);
}

/**
 * Devolve uma resposta 429 quando o IP passou de `maximo` requisições na
 * janela; devolve `null` quando a requisição pode seguir.
 */
export async function limitarPorIp(
  req: Request,
  rota: string,
  maximo: number,
  janelaSegundos: number
): Promise<NextResponse | null> {
  const chave = `rl:${rota}:${obterIp(req)}`;
  const janelaMs = janelaSegundos * 1000;
  const agora = new Date();

  try {
    const row = await prisma.tentativaLogin.findUnique({ where: { chave } });

    if (!row || agora.getTime() - row.primeiraEm.getTime() > janelaMs) {
      await prisma.tentativaLogin.upsert({
        where: { chave },
        create: { chave, falhas: 1, primeiraEm: agora },
        update: { falhas: 1, primeiraEm: agora, bloqueadoAte: null },
      });
      return null;
    }

    if (row.falhas >= maximo) {
      const restante = Math.max(
        1,
        Math.ceil((janelaMs - (agora.getTime() - row.primeiraEm.getTime())) / 1000)
      );
      return NextResponse.json(
        { error: "Muitas tentativas. Aguarde um pouco e tente de novo." },
        { status: 429, headers: { "Retry-After": String(restante) } }
      );
    }

    await prisma.tentativaLogin.update({
      where: { chave },
      data: { falhas: { increment: 1 } },
    });
    return null;
  } catch (e) {
    console.error("[rate-limit-http] falha ao contar:", e);
    return null;
  }
}
