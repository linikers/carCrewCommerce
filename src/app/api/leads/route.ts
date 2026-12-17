import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { soDigitos } from "@/lib/documento";
import { limitarPorIp } from "@/lib/rate-limit-http";

/**
 * Captura de lead (7.1).
 *
 * Todo visitante que não comprava na hora era perdido: não havia newsletter,
 * nem lista, nem forma de avisar sobre lançamento.
 *
 * Regras:
 * - e-mail válido e obrigatório; telefone opcional
 * - consentimento explícito (LGPD) — sem marcar, não grava
 * - e-mail repetido não duplica nem sobrescreve telefone/origem; só completa
 *   o telefone quando ainda está vazio
 * - nunca devolve se o e-mail já existia (não vaza a base)
 */

const CONSENTIMENTO =
  "Aceito receber novidades e ofertas da Car Crew Garage por e-mail. Posso sair quando quiser.";

export async function POST(req: NextRequest) {
  const bloqueio = await limitarPorIp(req, "leads", 10, 60);
  if (bloqueio) return bloqueio;

  try {
    const { email, telefone, origem, consentimento } = await req.json();

    if (!consentimento) {
      return NextResponse.json(
        { error: "Precisamos do seu aceite para enviar as novidades." },
        { status: 400 }
      );
    }

    const emailLimpo = String(email || "").trim().toLowerCase();
    const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailLimpo);
    if (!emailValido) {
      return NextResponse.json({ error: "Informe um e-mail válido." }, { status: 400 });
    }

    const telefoneLimpo = telefone ? soDigitos(String(telefone)) : "";

    const existente = await prisma.lead.findUnique({
      where: { email: emailLimpo },
      select: { telefone: true },
    });

    if (existente) {
      // SEGURANÇA (SEC-10): quem chega depois com o mesmo e-mail não troca o
      // telefone nem a origem do lead — só completa o telefone se vazio.
      if (!existente.telefone && telefoneLimpo) {
        await prisma.lead.update({
          where: { email: emailLimpo },
          data: { telefone: telefoneLimpo },
        });
      }
    } else {
      await prisma.lead.create({
        data: {
          email: emailLimpo,
          telefone: telefoneLimpo || null,
          origem: String(origem || "site").slice(0, 40),
          consentimento: CONSENTIMENTO,
        },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[leads] falha ao salvar:", error);
    return NextResponse.json(
      { error: "Não foi possível salvar agora. Tente de novo." },
      { status: 503 }
    );
  }
}
