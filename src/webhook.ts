// Liga ou desliga o Telegram da versão na Cloudflare.
import { Bot } from "grammy";
import { ATUALIZACOES, COMANDOS } from "./bot.ts";
import { segredoWebhook } from "./segredo.ts";

const token = process.env.BOT_TOKEN;
const alvo = process.argv[2];
if (!token || !alvo || !(alvo === "remover" || alvo.startsWith("https://"))) {
  console.error("Preencha o BOT_TOKEN no .env e use: npm run webhook -- https://SEU-ENDERECO.workers.dev");
  console.error("Para desligar: npm run webhook -- remover");
  process.exit(1);
}
const { api } = new Bot(token);
if (alvo === "remover") {
  await api.deleteWebhook();
  console.log("Desligado da Cloudflare.");
} else {
  await api.setWebhook(alvo, { secret_token: await segredoWebhook(token), allowed_updates: ATUALIZACOES });
  await api.setMyCommands(COMANDOS);
  console.log(`Pronto! Teste em https://t.me/${(await api.getMe()).username}`);
}
