import { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import { PrismaAdapter } from "@next-auth/prisma-adapter";
import prisma from "@/lib/prisma";
import { compare, hash } from "bcryptjs";
import { limparTentativas, registrarFalha, segundosBloqueado } from "@/lib/rate-limit";

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    }),
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Senha", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        // 5 falhas em 15 min contam como bloqueio temporário da conta — mas a
        // senha correta continua entrando (ver abaixo): senão qualquer um
        // trancava o login do dono com 5 POSTs errados (SEC-09).
        const bloqueio = await segundosBloqueado(credentials.email);

        const usuario = await prisma.user.findUnique({
          where: { email: credentials.email },
        });

        if (!usuario?.senha) return null;

        // A senha era gravada e comparada em texto puro. Contas antigas
        // continuam entrando e são migradas para hash no primeiro login.
        const senhaEmHash = usuario.senha.startsWith("$2");
        const confere = senhaEmHash
          ? await compare(credentials.password, usuario.senha)
          : usuario.senha === credentials.password;

        if (!confere) {
          // Durante o bloqueio, erro não estende o castigo. O limite por IP
          // do callback do NextAuth segura a força bruta.
          if (bloqueio === 0) await registrarFalha(credentials.email);
          else console.warn("[auth] tentativa errada durante bloqueio — ignorada");
          return null;
        }

        if (bloqueio > 0) {
          console.warn("[auth] senha correta durante bloqueio — acesso liberado");
        }

        await limparTentativas(credentials.email);

        if (!senhaEmHash) {
          await prisma.user.update({
            where: { id: usuario.id },
            data: { senha: await hash(credentials.password, 12) },
          });
        }

        return {
          id: usuario.id,
          name: usuario.name,
          email: usuario.email,
          admin: usuario.admin,
        };
      },
    }),
  ],
  // Sem fallback: um segredo público no código permitia forjar JWT com
  // admin:true quando a env faltasse. Se faltar, o NextAuth falha alto.
  secret: process.env.NEXTAUTH_SECRET,
  session: {
    strategy: "jwt",
    // 7.13: o default do NextAuth é 30 dias — notebook da loja logado por um
    // mês. Um turno de 8h cobre o uso real e reduz a janela de um token
    // roubado. Revogação por `tokenVersion` fica como próximo passo.
    maxAge: 8 * 60 * 60,
  },
  pages: {
    signIn: "/login",
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.admin = (user as { admin?: boolean }).admin || false;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        const usuario = session.user as { id?: string; admin?: boolean };
        usuario.id = token.sub as string;
        usuario.admin = Boolean(token.admin);
      }
      return session;
    },
  },
};
