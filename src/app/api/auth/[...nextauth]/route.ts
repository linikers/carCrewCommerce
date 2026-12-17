import NextAuth from "next-auth";
import type { NextRequest } from "next/server";
import { authOptions } from "@/lib/auth";
import { limitarPorIp } from "@/lib/rate-limit-http";

const handler = NextAuth(authOptions);

type Contexto = { params: Promise<{ nextauth: string[] }> };

export async function GET(req: NextRequest, ctx: Contexto) {
  return handler(req, ctx);
}

export async function POST(req: NextRequest, ctx: Contexto) {
  // SEGURANÇA (SEC-09): força bruta / credential stuffing por IP só no
  // callback de credenciais (20 tentativas a cada 15 min). O bloqueio por
  // e-mail continua em `authorize`, mas a senha correta sempre entra.
  if (req.nextUrl.pathname === "/api/auth/callback/credentials") {
    const bloqueio = await limitarPorIp(req, "login", 20, 900);
    if (bloqueio) return bloqueio;
  }
  return handler(req, ctx);
}
