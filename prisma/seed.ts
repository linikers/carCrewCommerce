// Seed script — migra dados dos JSONs pro PostgreSQL
// Uso: npx prisma db seed
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { readFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { hash } from "bcryptjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DATA_PATH = join(__dirname, "..", "src", "data");

function readJSON(filename: string) {
  const filePath = join(DATA_PATH, filename);
  if (!existsSync(filePath)) return [];
  return JSON.parse(readFileSync(filePath, "utf-8"));
}

async function main() {
  const url = process.env.POSTGRES_PRISMA_URL;
  if (!url) {
    console.error("POSTGRES_PRISMA_URL não configurada");
    process.exit(1);
  }

  const pool = new Pool({ connectionString: url });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  console.log("🌱 Seeding database...");

  // 1. Categorias
  // O seed roda no build da Vercel. Se a tabela já tem dado, ele NÃO sobrescreve:
  // senão todo deploy reverte o que o dono editou no painel (#161).
  const categorias = readJSON("categorias.json");
  const categoriasExistentes = await prisma.categoria.count();
  if (categoriasExistentes > 0) {
    console.log(`  ⏭  ${categoriasExistentes} categorias já existem — seed de categorias pulado`);
  } else
  for (const cat of categorias) {
    await prisma.categoria.upsert({
      where: { slug: cat.slug },
      update: {
        nome: cat.nome,
        icone: cat.icone || "🔧",
        descricao: cat.descricao || null,
        ordem: cat.ordem ?? 0,
      },
      create: {
        slug: cat.slug,
        nome: cat.nome,
        icone: cat.icone || "🔧",
        descricao: cat.descricao || null,
        ordem: cat.ordem ?? 0,
      },
    });
  }
  console.log(`  ✅ ${await prisma.categoria.count()} categorias`);

  // 2. Produtos
  const produtos = readJSON("produtos.json");
  const produtosExistentes = await prisma.produto.count();
  if (produtosExistentes > 0) {
    console.log(`  ⏭  ${produtosExistentes} produtos já existem — seed de produtos pulado`);
  } else
  for (const p of produtos) {
    await prisma.produto.upsert({
      where: { id: p.id },
      update: {
        nome: p.nome,
        descricao: p.descricao || null,
        preco: p.preco,
        imgUrl: p.imgUrl || null,
        categorySlug: p.category,
        parcelamento: p.parcelamento ?? 1,
        estoque: p.estoque ?? 0,
        veiculos: p.veiculos || [],
        ativo: p.ativo ?? true,
        criadoEm: p.criadoEm ? new Date(p.criadoEm) : new Date(),
      },
      create: {
        id: p.id,
        nome: p.nome,
        descricao: p.descricao || null,
        preco: p.preco,
        imgUrl: p.imgUrl || null,
        categorySlug: p.category,
        parcelamento: p.parcelamento ?? 1,
        estoque: p.estoque ?? 0,
        veiculos: p.veiculos || [],
        ativo: p.ativo ?? true,
        criadoEm: p.criadoEm ? new Date(p.criadoEm) : new Date(),
      },
    });
  }
  console.log(`  ✅ ${await prisma.produto.count()} produtos`);

  // 3. Banners
  const banners = readJSON("banners.json");
  const bannersExistentes = await prisma.banner.count();
  if (bannersExistentes > 0) {
    console.log(`  ⏭  ${bannersExistentes} banners já existem — seed de banners pulado`);
  } else
  for (const b of banners) {
    await prisma.banner.upsert({
      where: { id: b.id },
      update: {
        titulo: b.titulo,
        subtitulo: b.subtitulo || null,
        imgDesktop: b.imgDesktop || null,
        imgMobile: b.imgMobile || null,
        link: b.link || null,
        corFundo: b.corFundo || "#1A1A1A",
        corTexto: b.corTexto || "#ffffff",
        ativo: b.ativo ?? true,
        ordem: b.ordem ?? 0,
      },
      create: {
        id: b.id,
        titulo: b.titulo,
        subtitulo: b.subtitulo || null,
        imgDesktop: b.imgDesktop || null,
        imgMobile: b.imgMobile || null,
        link: b.link || null,
        corFundo: b.corFundo || "#1A1A1A",
        corTexto: b.corTexto || "#ffffff",
        ativo: b.ativo ?? true,
        ordem: b.ordem ?? 0,
      },
    });
  }
  console.log(`  ✅ ${await prisma.banner.count()} banners`);

  // 4. Usuários
  // SEGURANÇA: a senha NUNCA vem do repositório (ele é público) e o seed roda
  // no build da Vercel — então também não pode sobrescrever quem já existe:
  // trocar a senha no painel tem de sobreviver ao próximo deploy. Usuário
  // novo só nasce com a senha vinda de env; sem ela, é pulado.
  const usuarios = readJSON("usuarios.json") as {
    nome: string;
    email: string;
    admin?: boolean;
    criadoEm?: string;
  }[];
  let usuariosCriados = 0;
  for (const u of usuarios) {
    const existente = await prisma.user.findUnique({ where: { email: u.email } });
    if (existente) {
      console.log(`  ⏭  usuário ${u.email} já existe — senha e admin preservados`);
      continue;
    }
    const senha = u.admin
      ? process.env.SEED_ADMIN_PASSWORD
      : process.env.SEED_USER_PASSWORD;
    if (!senha) {
      console.log(
        `  ⏭  usuário ${u.email} não criado: defina ${
          u.admin ? "SEED_ADMIN_PASSWORD" : "SEED_USER_PASSWORD"
        } e rode o seed`
      );
      continue;
    }
    await prisma.user.create({
      data: {
        name: u.nome,
        email: u.email,
        senha: await hash(senha, 12),
        admin: u.admin ?? false,
        criadoEm: u.criadoEm ? new Date(u.criadoEm) : new Date(),
      },
    });
    usuariosCriados++;
  }
  console.log(
    `  ✅ ${usuariosCriados} usuários criados (${usuarios.length - usuariosCriados} pulados)`
  );

  await prisma.$disconnect();
  console.log("🎉 Seed completo!");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
