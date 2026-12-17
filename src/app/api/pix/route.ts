import { NextRequest, NextResponse } from "next/server";
import { QrCodePix } from "qrcode-pix";
import QRCode from "qrcode";
import prisma from "@/lib/prisma";
import {
  ErroMercadoPago,
  criarPixMercadoPago,
  lerConfigMercadoPago,
} from "@/lib/mercado-pago";
import { limitarPorIp } from "@/lib/rate-limit-http";

/**
 * Cobrança PIX do checkout.
 *
 * Dois modos, nesta ordem:
 * 1. **Mercado Pago** (conta configurada e ligada no painel): a cobrança nasce
 *    lá com `external_reference` = id do pedido e o webhook fecha o pedido.
 * 2. **Chave estática** (padrão antigo): o QR aponta para a chave da loja; o
 *    dinheiro entra, mas a confirmação é manual.
 */

async function getChavePixAtiva(): Promise<string | null> {
  try {
    const row = await prisma.configuracao.findUnique({
      where: { chave: "pagamentos" },
    });
    if (!row?.valor) return null;
    const val = row.valor as { pix?: { chaves?: { ativo?: boolean; chave?: string }[] } };
    const chaves = val.pix?.chaves || [];
    const ativa = chaves.find((k) => k.ativo);
    return ativa?.chave || null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const bloqueio = await limitarPorIp(req, "pix", 10, 60);
  if (bloqueio) return bloqueio;

  let corpo: {
    nome?: string;
    cidade?: string;
    email?: string;
    documento?: string;
    pedidoId?: string;
  };

  try {
    corpo = await req.json();
  } catch {
    return NextResponse.json({ error: "Corpo inválido" }, { status: 400 });
  }

  // SEGURANÇA: o valor NUNCA vem do cliente. O PIX é gerado pelo total do
  // pedido gravado no banco (que já usa o preço calculado no servidor).
  if (!corpo.pedidoId) {
    return NextResponse.json(
      { error: "Pedido não identificado para gerar a cobrança." },
      { status: 400 }
    );
  }

  let pedido: { id: string; total: number; status: string } | null;
  try {
    pedido = await prisma.pedido.findUnique({
      where: { id: corpo.pedidoId },
      select: { id: true, total: true, status: true },
    });
  } catch (erro) {
    console.error("[pix] falha ao ler pedido:", erro);
    return NextResponse.json(
      { error: "Não foi possível consultar o pedido agora." },
      { status: 500 }
    );
  }

  if (!pedido) {
    return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
  }

  if (pedido.status !== "aguardando_pagamento") {
    return NextResponse.json(
      { error: "Este pedido não está aguardando pagamento." },
      { status: 400 }
    );
  }

  const valor = Number(pedido.total);

  if (!Number.isFinite(valor) || valor < 0.01) {
    return NextResponse.json(
      { error: "Valor do pedido inválido para PIX" },
      { status: 400 }
    );
  }

  // 1) Mercado Pago — só tenta quando a conta está ligada.
  const config = await lerConfigMercadoPago();

  if (config.habilitado && config.accessToken) {
    try {
      const pix = await criarPixMercadoPago({
        config,
        valor,
        descricao: `Pedido ${pedido.id.slice(-6).toUpperCase()} — Car Crew Garage`,
        pedidoId: pedido.id,
        pagador: {
          nome: corpo.nome || "Cliente",
          email: corpo.email || "cliente@carcrew.com.br",
          documento: corpo.documento ?? null,
        },
      });

      return NextResponse.json({
        provedor: "mercadopago",
        paymentId: pix.paymentId,
        qrCode: pix.qrCode,
        payload: pix.payload,
        ticketUrl: pix.ticketUrl,
        chave: "",
        amount: valor,
        expiration: pix.expiraEm ?? "24 horas",
      });
    } catch (erro) {
      // Conta ligada mas recusando: NÃO cai para a chave estática em silêncio.
      const mensagem =
        erro instanceof ErroMercadoPago
          ? erro.status === 401
            ? "Mercado Pago recusou a cobrança: Access Token inválido. Confira a credencial em Pagamentos."
            : `Mercado Pago recusou a cobrança: ${erro.message}`
          : "Falha ao falar com o Mercado Pago.";

      console.error("[pix] mercadopago:", erro);
      return NextResponse.json({ error: mensagem }, { status: 502 });
    }
  }

  // 2) Chave estática.
  try {
    const chavePix = (await getChavePixAtiva()) || "contato@carcrew.com.br";

    const payload = QrCodePix({
      version: "01",
      key: chavePix,
      name: (corpo.nome || "Car Crew Garage").substring(0, 25),
      city: (corpo.cidade || "SaoPaulo").substring(0, 15),
      value: valor,
      message: "Pedido Car Crew Garage",
    });

    const pixPayload = payload.payload();

    const qrCodeBase64 = await QRCode.toDataURL(pixPayload, {
      width: 350,
      margin: 2,
      color: { dark: "#1A1A1A", light: "#ffffff" },
    });

    return NextResponse.json({
      provedor: "chave_estatica",
      qrCode: qrCodeBase64,
      payload: pixPayload,
      chave: chavePix,
      amount: valor,
      expiration: "24 horas",
    });
  } catch (error) {
    console.error("Erro ao gerar PIX:", error);
    return NextResponse.json({ error: "Erro ao gerar pagamento PIX" }, { status: 500 });
  }
}
