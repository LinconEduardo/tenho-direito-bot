// Versão para rodar no PC, útil para testes.
import { ATUALIZACOES, COMANDOS, criarBot, descreverErro } from "./bot.ts";
import { carregarModelo, transcrever } from "./audio.ts";
import type { Estado } from "./conversa.ts";

const token = process.env.BOT_TOKEN;
if (!token) {
  console.error("Falta o BOT_TOKEN no arquivo .env. Veja o README.md.");
  process.exit(1);
}

const UMA_HORA = 3_600_000;
const conversas = new Map<number, { estado: Estado; em: number }>();
setInterval(() => {
  for (const [id, c] of conversas) if (Date.now() - c.em > UMA_HORA) conversas.delete(id);
}, 60_000).unref();

const bot = criarBot({
  token,
  transcrever,
  privacidadeAudio: "O áudio é transcrito no nosso próprio computador e não fica guardado.",
  loja: {
    ler: async (id) => conversas.get(id)?.estado,
    gravar: async (id, estado) => void conversas.set(id, { estado, em: Date.now() }),
    apagar: async (id) => void conversas.delete(id),
  },
});
bot.catch((e) => console.error("Erro:", descreverErro(e)));

// Rodar aqui desligaria, sem aviso, a versão da Cloudflare.
if ((await bot.api.getWebhookInfo()).url) {
  console.error("Este bot está ligado à Cloudflare. Para testar no PC, rode antes: npm run webhook -- remover");
  process.exit(1);
}

await bot.api.setMyCommands(COMANDOS);
console.log("Preparando o reconhecimento de voz (na primeira vez, baixa o modelo)...");
carregarModelo().then(
  () => console.log("Reconhecimento de voz pronto."),
  (e) => console.error("Voz indisponível; os botões e o texto funcionam.", descreverErro(e)),
);
await bot.start({
  allowed_updates: ATUALIZACOES,
  onStart: (eu) => console.log(`Bot no ar: https://t.me/${eu.username}`),
});
