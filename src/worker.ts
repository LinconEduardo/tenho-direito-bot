// Versão para a Cloudflare: o Telegram chama este endereço a cada mensagem.
import { DurableObject } from "cloudflare:workers";
import { Buffer } from "node:buffer";
import type { Bot } from "grammy";
import type { Update } from "grammy/types";
import { criarBot, descreverErro } from "./bot.ts";
import { paraDados, pedido } from "./extrair.ts";
import { salarioMinimo } from "./regras.ts";
import { segredoWebhook } from "./segredo.ts";
import type { Estado } from "./conversa.ts";

export interface Env {
  BOT_TOKEN: string;
  CONVERSAS: DurableObjectNamespace<Conversa>;
  AI: Ai;
  /** Só para testes. */
  TELEGRAM_API_ROOT?: string;
}

const UMA_HORA = 3_600_000;

/** Uma por pessoa. Tudo é apagado após 1 hora sem uso. */
export class Conversa extends DurableObject<Env> {
  /** O Telegram pode reenviar a mesma mensagem; devolve false se já foi vista. */
  async registrar(updateId: number): Promise<boolean> {
    const vistos = (await this.ctx.storage.get<number[]>("vistos")) ?? [];
    if (vistos.includes(updateId)) return false;
    await this.ctx.storage.put("vistos", [...vistos, updateId].slice(-20));
    await this.ctx.storage.setAlarm(Date.now() + UMA_HORA);
    return true;
  }
  async ler(): Promise<Estado | undefined> {
    return this.ctx.storage.get<Estado>("estado");
  }
  async gravar(estado: Estado): Promise<void> {
    await this.ctx.storage.put("estado", estado);
  }
  async apagar(): Promise<void> {
    await this.ctx.storage.delete("estado");
  }
  override async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll();
  }
}

let bot: Bot | undefined;

function obterBot(env: Env): Bot {
  const conversa = (id: number) => env.CONVERSAS.get(env.CONVERSAS.idFromName(String(id)));
  return (bot ??= criarBot({
    token: env.BOT_TOKEN,
    apiRoot: env.TELEGRAM_API_ROOT,
    privacidadeIA: "Áudios e textos podem ser lidos por uma IA da Cloudflare, só para entender a resposta. Nós não guardamos.",
    extrair: async (texto, pergunta) =>
      paraDados(
        await env.AI.run("@cf/mistralai/mistral-small-3.1-24b-instruct", pedido(texto, pergunta, salarioMinimo().valor)),
        texto,
      ),
    loja: {
      ler: async (id) => (await conversa(id).ler()) as Estado | undefined,
      gravar: (id, estado) => conversa(id).gravar(estado),
      apagar: (id) => conversa(id).apagar(),
    },
    transcrever: async (ogg) => {
      const r = await env.AI.run("@cf/openai/whisper-large-v3-turbo", {
        audio: Buffer.from(ogg).toString("base64"),
        language: "pt",
        task: "transcribe",
      });
      return r.text.trim();
    },
  }));
}

export default {
  async fetch(req, env): Promise<Response> {
    if (req.method !== "POST") return new Response("ok");
    if (!env.BOT_TOKEN) {
      console.error("Falta o segredo BOT_TOKEN");
      return new Response("não configurado", { status: 500 });
    }
    if (req.headers.get("X-Telegram-Bot-Api-Secret-Token") !== (await segredoWebhook(env.BOT_TOKEN))) {
      return new Response("proibido", { status: 403 });
    }
    try {
      const u = await req.json<Update>();
      const chat = u.message?.chat ?? u.callback_query?.message?.chat;
      if (chat?.type !== "private") return new Response("ok");
      const b = obterBot(env);
      if (!b.isInited()) await b.init();
      if (await env.CONVERSAS.get(env.CONVERSAS.idFromName(String(chat.id))).registrar(u.update_id)) {
        await b.handleUpdate(u);
      }
    } catch (e) {
      // Responde 200 mesmo assim, para o Telegram não repetir a mensagem sem parar.
      console.error("Erro:", descreverErro(e));
    }
    return new Response("ok");
  },
} satisfies ExportedHandler<Env>;
