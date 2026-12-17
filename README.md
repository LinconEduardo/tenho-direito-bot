# Tenho direito ao benefício?

Bot de Telegram que ajuda a pessoa a verificar se vale a pena pedir o BPC. Não é do governo e não decide nada: orienta e encaminha para o CRAS e o INSS.

## Como rodar no PC (testes)

1. No Telegram, abra o **@BotFather** (com selo azul), mande `/newbot`.
2. Nome: `Tenho direito ao benefício?`. Usuário: algo livre terminado em `bot`, como `TenhoDireitoBeneficioBot`.
3. Copie `.env.example` para `.env` e cole o token em `BOT_TOKEN=`. **Não compartilhe o token.**
4. `npm install` e depois `npm start`.

Outros comandos: `npm test` e `npm run check`.

## Como publicar na Cloudflare

1. Crie uma conta gratuita em https://dash.cloudflare.com e preencha o `.env` como acima.
2. `npx wrangler login`
3. `npm run deploy` e copie o endereço `https://...workers.dev` que aparecer.
4. `npx wrangler secret put BOT_TOKEN` e cole o token.
5. `npm run webhook -- https://ENDERECO-COPIADO.workers.dev`

Depois de mudar o código, basta `npm run deploy`. Para ver erros: `npx wrangler tail`.
Para voltar a testar no PC: `npm run webhook -- remover`.

## Estrutura

- `src/regras.ts`: regras do BPC e salário mínimo. **Atualizar todo janeiro.**
- `src/conversa.ts`: perguntas e textos, independente do Telegram.
- `src/extrair.ts`: IA que anota o que a pessoa contou (só na Cloudflare). Não decide nada.
- `src/numeros.ts`: entende valores escritos e falados.
- `src/audio.ts`: transcrição no próprio computador (só na versão do PC).
- `src/bot.ts`: ligação com o Telegram.
- `src/index.ts`: versão do PC.
- `src/worker.ts`: versão da Cloudflare.
- `src/webhook.ts`: liga o Telegram à Cloudflare.

## Antes de divulgar

- Peça a um assistente social do CRAS ou à Defensoria para revisar as regras e os textos.
- Teste com alguns idosos, olhando onde eles travam.
- Escreva uma política de privacidade (LGPD).

## Licença

MIT. Veja o arquivo `LICENSE`.
