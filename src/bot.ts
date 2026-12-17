// Ligação com o Telegram, usada tanto no PC (index.ts) quanto na Cloudflare (worker.ts).
import { Bot, BotError, GrammyError, InlineKeyboard, type Context } from "grammy";
import {
  abrir, novo, perguntaAtual, precisaExtrair, responder, type Entrada, type Estado, type Turno,
} from "./conversa.ts";
import type { Dados } from "./regras.ts";

export interface Loja {
  ler(chat: number): Promise<Estado | undefined>;
  gravar(chat: number, estado: Estado): Promise<void>;
  apagar(chat: number): Promise<void>;
}

export interface Opcoes {
  token: string;
  loja: Loja;
  transcrever(ogg: Uint8Array): Promise<string>;
  /** Anota os dados de uma mensagem livre. Sem isso, só respostas curtas são entendidas. */
  extrair?(texto: string, pergunta: string): Promise<Partial<Dados>>;
  /** Frase que explica onde áudio e texto são processados. */
  privacidadeIA: string;
  apiRoot?: string;
}

export const ATUALIZACOES = ["message", "callback_query"] as const;
export const COMANDOS = [
  { command: "start", description: "Verificar se tenho direito" },
  { command: "apagar", description: "Apagar minhas respostas" },
  { command: "privacidade", description: "Como cuidamos dos seus dados" },
];

/** Descreve o erro sem incluir o conteúdo das mensagens. */
export function descreverErro(e: unknown): string {
  const erro = e instanceof BotError ? e.error : e;
  if (erro instanceof GrammyError) return erro.description;
  return erro instanceof Error ? `${erro.name}: ${erro.message}` : "desconhecido";
}

export function criarBot({ token, loja, transcrever, extrair, privacidadeIA, apiRoot }: Opcoes): Bot {
  const raiz = apiRoot || "https://api.telegram.org";
  const bot = new Bot(token, { client: { apiRoot: raiz } });

  async function enviar(ctx: Context, turno: Turno) {
    await loja.gravar(ctx.chat!.id, turno.estado);
    for (const m of turno.mensagens) {
      const teclado = new InlineKeyboard();
      for (const linha of m.botoes ?? []) {
        for (const b of linha) teclado.text(b.texto, `${turno.estado.passo}:${b.valor}`);
        teclado.row();
      }
      for (const l of m.links ?? []) teclado.url(l.texto, l.valor).row();
      await ctx.reply(m.texto, { reply_markup: teclado, link_preview_options: { is_disabled: true } });
    }
  }

  const tratar = async (ctx: Context, entrada: Entrada) =>
    enviar(ctx, responder((await loja.ler(ctx.chat!.id)) ?? novo(), entrada));

  async function tratarTexto(ctx: Context, texto: string) {
    const estado = (await loja.ler(ctx.chat!.id)) ?? novo();
    let dados: Partial<Dados> | undefined;
    if (extrair && precisaExtrair(estado, texto)) {
      await ctx.replyWithChatAction("typing").catch(() => {});
      try {
        dados = await extrair(texto, perguntaAtual(estado));
      } catch (e) {
        console.error("Erro ao entender o texto:", descreverErro(e)); // segue pelas perguntas normais
      }
    }
    await tratar(ctx, { tipo: "texto", texto, dados });
  }

  const privado = bot.chatType("private");

  privado.command(["start", "recomecar"], (ctx) => enviar(ctx, abrir()));
  privado.command("apagar", async (ctx) => {
    await loja.apagar(ctx.chat.id);
    await ctx.reply("Pronto, apaguei suas respostas. Para começar de novo, toque em /start");
  });
  privado.command("privacidade", (ctx) =>
    ctx.reply(
      "🔒 Seus dados\n\n" +
        "• Usamos suas respostas só para fazer esta verificação.\n" +
        "• Apagamos as respostas ao mostrar o resultado, ou após 1 hora sem uso.\n" +
        `• ${privacidadeIA}\n` +
        "• As mensagens continuam na sua conversa do Telegram. Você pode apagar a conversa quando quiser.\n" +
        "• Para apagar as respostas agora, toque em /apagar",
    ),
  );

  privado.on("callback_query:data", async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {}); // o toque pode ter expirado
    const [passo = "", valor = ""] = ctx.callbackQuery.data.split(":");
    await tratar(ctx, { tipo: "botao", passo, valor });
  });

  privado.on("message:text", async (ctx) => {
    if (/(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/.test(ctx.message.text)) {
      await ctx.deleteMessage().catch(() => {});
      await ctx.reply("🔒 Isso parece um CPF. Não precisamos dele, e você não deve mandar para desconhecidos.");
      return;
    }
    await tratarTexto(ctx, ctx.message.text);
  });

  privado.on("message:voice", async (ctx) => {
    if (ctx.message.voice.duration > 60) {
      await ctx.reply("Esse áudio é um pouco longo. Pode mandar um de até 1 minuto?");
      return;
    }
    await ctx.reply("🎧 Estou ouvindo, só um momento...");
    let texto: string;
    try {
      const arquivo = await ctx.getFile();
      const r = await fetch(`${raiz}/file/bot${token}/${arquivo.file_path}`);
      if (!r.ok) throw new Error(`download falhou: ${r.status}`);
      texto = await transcrever(new Uint8Array(await r.arrayBuffer()));
      if (!texto) throw new Error("transcrição vazia");
    } catch (e) {
      console.error("Erro no áudio:", descreverErro(e));
      await ctx.reply("Não consegui ouvir o áudio. 🙏 Pode tocar em um botão ou escrever?");
      return;
    }
    await ctx.reply(`🎤 Ouvi: "${texto}"`);
    await tratarTexto(ctx, texto);
  });

  privado.on("message", (ctx) =>
    ctx.reply("🔒 Não precisa mandar foto nem documento. Pode tocar nos botões, escrever ou mandar um áudio."),
  );

  return bot;
}
