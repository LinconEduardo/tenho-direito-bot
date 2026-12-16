// Toda a conversa, sem nada do Telegram. Para ir ao WhatsApp, só muda o bot.ts.
import { avaliar, salarioMinimo, type Dados, type Resposta } from "./regras.ts";
import { lerNumero, lerRenda, normalizar } from "./numeros.ts";

export type Passo =
  | "inicio" | "idade" | "deficiencia" | "beneficio" | "pessoas" | "renda" | "confirma" | "cadunico" | "fim";

export interface Estado { passo: Passo; dados: Dados; rendaLida?: number }
export interface Botao { texto: string; valor: string }
export interface Mensagem { texto: string; botoes?: Botao[][]; links?: Botao[] }
export interface Turno { estado: Estado; mensagens: Mensagem[] }
export type Entrada = { tipo: "botao"; passo: string; valor: string } | { tipo: "texto"; texto: string };

const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const coluna = (...b: [string, string][]): Botao[][] => b.map(([texto, valor]) => [{ texto, valor }]);
const SIM_NAO = coluna(["✅ Sim", "sim"], ["❌ Não", "nao"], ["🤔 Não sei", "naosei"]);

export const AVISO =
  "⚠️ Este serviço é gratuito e NÃO é do governo nem do INSS.\n" +
  "Nunca pedimos CPF, senha, foto de documento ou dinheiro. Se alguém pedir, é golpe.";

function pergunta(e: Estado): Mensagem {
  switch (e.passo) {
    case "inicio":
      return {
        texto:
          "👋 Olá! Será que você tem direito ao BPC?\n\n" +
          "O BPC paga 1 salário mínimo por mês a idosos de 65 anos ou mais e a pessoas com deficiência, " +
          "de famílias com pouca renda. Não precisa ter pago o INSS.\n\n" +
          "São poucas perguntas. Nem todo mundo tem direito, mas verificar é de graça.\n\n" +
          "Você pode tocar nos botões, escrever ou mandar um áudio. 🎤\n\n" + AVISO +
          "\n\nComo cuidamos dos seus dados: /privacidade",
        botoes: coluna(["🔎 Quero verificar", "comecar"]),
      };
    case "idade":
      return {
        texto: "1️⃣ Qual é a idade de quem vai receber o benefício?",
        botoes: coluna(["65 anos ou mais", "sim"], ["Menos de 65 anos", "nao"]),
      };
    case "deficiencia":
      return {
        texto:
          "2️⃣ Essa pessoa tem alguma deficiência, ou um problema de saúde que dificulta a vida " +
          "e que dura (ou vai durar) 2 anos ou mais?",
        botoes: SIM_NAO,
      };
    case "beneficio":
      return {
        texto:
          "3️⃣ Essa pessoa já recebe aposentadoria, pensão ou outro benefício do INSS?\n\n" +
          "(Bolsa Família não conta aqui.)",
        botoes: SIM_NAO,
      };
    case "pessoas":
      return {
        texto:
          "4️⃣ Quantas pessoas da família moram na mesma casa?\n\n" +
          "Conte quem vai receber o benefício e também: marido, esposa ou companheiro(a), pais, " +
          "e irmãos, filhos e enteados solteiros.",
        botoes: [["1", "2", "3", "4"], ["5", "6", "7", "8"]].map((l) => l.map((n) => ({ texto: n, valor: n }))),
      };
    case "renda":
      return {
        texto:
          "5️⃣ Somando todas essas pessoas, quanto a família ganha por mês?\n\n" +
          "Escreva ou fale só o total. Exemplo: 800 reais.\n\n" +
          "NÃO some:\n• Bolsa Família\n• BPC ou benefício do INSS de até 1 salário mínimo " +
          "que outro idoso ou pessoa com deficiência da casa já recebe",
        botoes: coluna(["Ninguém tem renda", "0"], ["🤔 Não sei", "naosei"]),
      };
    case "confirma":
      return {
        texto: `Entendi ${reais(e.rendaLida ?? 0)} por mês, somando toda a família. Está certo?`,
        botoes: coluna(["✅ Está certo", "sim"], ["✏️ Corrigir", "nao"]),
      };
    case "cadunico":
      return {
        texto: "6️⃣ Última pergunta: a família está no Cadastro Único (CadÚnico), atualizado nos últimos 2 anos?",
        botoes: SIM_NAO,
      };
    case "fim":
      return { texto: "Quer verificar de novo?", botoes: coluna(["🔄 Verificar de novo", "comecar"]) };
  }
}

function resultado(d: Dados): Mensagem {
  const { valor, ano } = salarioMinimo();
  const { resultado: r, motivos } = avaliar(d, valor);
  const p: string[] = [];

  if (r === "improvavel") {
    p.push("📋 Pelas suas respostas, parece que o BPC não é para este caso.", motivos.join("\n"));
    p.push("Mas pode haver outra ajuda, como o Bolsa Família. Procure o CRAS da sua cidade e pergunte. É de graça.");
  } else {
    p.push(
      r === "indicios"
        ? "🟢 Pelas suas respostas, VALE A PENA pedir o BPC.\n\nIsso não é garantia. Quem decide é o INSS."
        : "🟡 TALVEZ haja direito. É melhor conferir com o CRAS antes de desistir.",
    );
    if (motivos.length) p.push(motivos.map((m) => `• ${m}`).join("\n"));
    const passos = [
      d.cadunico === "sim"
        ? "Confira no CRAS se o Cadastro Único está em dia."
        : "Vá ao CRAS fazer ou atualizar o Cadastro Único. Leve documento e CPF de todos da casa.",
      "Confira se quem vai receber tem documento com biometria (digital), como a nova Carteira de Identidade. O CRAS pode orientar.",
      "Peça o BPC ligando para o 135 ou pelo site ou aplicativo Meu INSS. É de graça, não precisa pagar ninguém.",
    ];
    if (!d.idoso) passos.push("Separe laudos, exames e receitas. O INSS vai marcar uma avaliação.");
    p.push("👉 O que fazer agora:\n" + passos.map((t, i) => `${i + 1}. ${t}`).join("\n"));
    p.push("Se o INSS negar e você não concordar, a Defensoria Pública pode ajudar de graça.");
  }
  p.push(`Limite de renda usado: ${reais(valor / 4)} por pessoa (1/4 do salário mínimo de ${ano}).`, AVISO);
  return {
    texto: p.join("\n\n"),
    links: [
      { texto: "📱 Abrir o Meu INSS (site oficial)", valor: "https://meu.inss.gov.br" },
      { texto: "📖 Lei do BPC", valor: "https://www.planalto.gov.br/ccivil_03/leis/l8742compilado.htm" },
    ],
  };
}

function lerSimNao(texto: string): Resposta | null {
  const t = normalizar(texto);
  if (/\bnao (sei|tenho certeza|lembro)\b|\btalvez\b/.test(t)) return "naosei";
  const nao = /\b(nao|nunca|nenhum|nenhuma)\b/.test(t);
  const sim = /\b(sim|tenho|tem|recebo|recebe|esta|estou|certo|isso|claro)\b/.test(t);
  if (nao) return /\bsim\b/.test(t) ? null : "nao";
  return sim ? "sim" : null;
}

/** Converte o que foi escrito ou falado no mesmo valor que o botão daria. */
function interpretar(passo: Passo, texto: string): string | null {
  switch (passo) {
    case "inicio":
    case "fim":
      return "comecar";
    case "idade": {
      const n = lerNumero(texto);
      return n === null || n > 120 ? null : n >= 65 ? "sim" : "nao";
    }
    case "pessoas": {
      const n = /\b(sozinho|sozinha)\b/.test(normalizar(texto)) ? 1 : lerNumero(texto);
      return n !== null && Number.isInteger(n) && n >= 1 && n <= 30 ? String(n) : null;
    }
    case "renda": {
      const t = normalizar(texto);
      if (/\bnao sei\b/.test(t)) return "naosei";
      const n = lerRenda(texto, salarioMinimo().valor);
      if (n !== null) return n <= 1_000_000 ? String(n) : null;
      return /\b(nada|ninguem|sem renda)\b/.test(t) ? "0" : null;
    }
    default:
      return lerSimNao(texto);
  }
}

export const novo = (): Estado => ({ passo: "inicio", dados: {} });
export const abrir = (): Turno => ({ estado: novo(), mensagens: [pergunta(novo())] });

export function responder(e: Estado, entrada: Entrada): Turno {
  const repetir = (aviso: string): Turno => ({ estado: e, mensagens: [{ texto: aviso }, pergunta(e)] });

  if (entrada.tipo === "botao" && entrada.passo !== e.passo) {
    return repetir("Esse botão era de outra pergunta. Vamos continuar daqui:");
  }
  const v = entrada.tipo === "botao" ? entrada.valor : interpretar(e.passo, entrada.texto);
  if (v === null) return repetir("Desculpe, não entendi. 🙏 Pode tocar em um botão ou responder de outro jeito?");

  const ir = (passo: Passo, dados: Partial<Dados> = {}, rendaLida?: number): Turno => {
    const estado: Estado = { passo, dados: { ...e.dados, ...dados }, rendaLida };
    return { estado, mensagens: [pergunta(estado)] };
  };
  // Os dados são apagados assim que o resultado é mostrado.
  const encerrar = (dados: Dados): Turno => {
    const estado: Estado = { passo: "fim", dados: {} };
    return { estado, mensagens: [resultado(dados), pergunta(estado)] };
  };

  switch (e.passo) {
    case "inicio":
    case "fim": {
      const estado: Estado = { passo: "idade", dados: {} };
      return { estado, mensagens: [pergunta(estado)] };
    }
    case "idade":
      return v === "sim" ? ir("beneficio", { idoso: true }) : ir("deficiencia", { idoso: false });
    case "deficiencia":
      return v === "nao"
        ? encerrar({ ...e.dados, deficiencia: "nao" })
        : ir("beneficio", { deficiencia: v as Resposta });
    case "beneficio":
      return ir("pessoas", { outroBeneficio: v as Resposta });
    case "pessoas":
      return ir("renda", { pessoas: Number(v) });
    case "renda":
      if (v === "naosei") return ir("cadunico", { renda: null });
      return entrada.tipo === "botao" ? ir("cadunico", { renda: Number(v) }) : ir("confirma", {}, Number(v));
    case "confirma":
      return v === "sim" ? ir("cadunico", { renda: e.rendaLida }) : ir("renda");
    case "cadunico":
      return encerrar({ ...e.dados, cadunico: v as Resposta });
  }
}
