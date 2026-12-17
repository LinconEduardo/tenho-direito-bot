// Toda a conversa, sem nada do Telegram. Para ir ao WhatsApp, só muda o bot.ts.
import { avaliar, salarioMinimo, type Dados, type Resposta } from "./regras.ts";
import { lerNumero, lerRenda, normalizar } from "./numeros.ts";

export type Passo =
  | "inicio" | "idade" | "deficiencia" | "beneficio" | "pessoas" | "renda" | "confirma" | "cadunico" | "resumo" | "fim";

export interface Estado {
  passo: Passo;
  dados: Dados;
  rendaLida?: number;
  /** O que a IA entendeu e a pessoa ainda não confirmou. */
  pendente?: Partial<Dados>;
}
export interface Botao { texto: string; valor: string }
export interface Mensagem { texto: string; botoes?: Botao[][]; links?: Botao[] }
export interface Turno { estado: Estado; mensagens: Mensagem[] }
export type Entrada = { tipo: "botao"; passo: string; valor: string } | { tipo: "texto"; texto: string; dados?: Partial<Dados> };

const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const coluna = (...b: [string, string][]): Botao[][] => b.map(([texto, valor]) => [{ texto, valor }]);
const SIM_NAO = coluna(["✅ Sim", "sim"], ["❌ Não", "nao"], ["🤔 Não sei", "naosei"]);

export const AVISO =
  "⚠️ Este serviço é gratuito e NÃO é do governo nem do INSS.\n" +
  "Nunca pedimos CPF, senha, foto de documento ou dinheiro. Se alguém pedir, é golpe.";

function resumir(d: Partial<Dados>): string {
  const sn = { sim: "sim", nao: "não", naosei: "não sabe" };
  const l: string[] = [];
  if (d.idoso !== undefined) l.push(`Idade: ${d.idoso ? "65 anos ou mais" : "menos de 65 anos"}`);
  if (d.deficiencia) l.push(`Deficiência ou problema de saúde de 2 anos ou mais: ${sn[d.deficiencia]}`);
  if (d.outroBeneficio) l.push(`Já recebe benefício do INSS: ${sn[d.outroBeneficio]}`);
  if (d.pessoas) l.push(`Pessoas da família na casa: ${d.pessoas}`);
  if (d.renda != null) {
    l.push(d.renda === 0 ? "Renda da família: nenhuma" : `Renda total da família: ${reais(d.renda)} por mês`);
    l.push("(Bolsa Família e BPC não entram nessa conta)");
  }
  if (d.cadunico) l.push(`Cadastro Único atualizado: ${sn[d.cadunico]}`);
  return l.map((t) => (t.startsWith("(") ? `   ${t}` : `• ${t}`)).join("\n");
}

function pergunta(e: Estado): Mensagem {
  switch (e.passo) {
    case "inicio":
      return {
        texto:
          "👋 Olá! Será que você tem direito ao BPC?\n\n" +
          "O BPC paga 1 salário mínimo por mês a idosos de 65 anos ou mais e a pessoas com deficiência, " +
          "de famílias com pouca renda. Não precisa ter pago o INSS.\n\n" +
          "São poucas perguntas. Nem todo mundo tem direito, mas verificar é de graça.\n\n" +
          "Toque no botão, ou conte seu caso por escrito ou por áudio 🎤. Por exemplo:\n" +
          "\"Tenho 70 anos, moro com minha esposa e vivemos com 800 reais.\"\n\n" + AVISO +
          "\n\nComo cuidamos dos seus dados: /privacidade",
        botoes: coluna(["🔎 Quero verificar", "comecar"]),
      };
    case "idade":
      return {
        texto: "Qual é a idade de quem vai receber o benefício?",
        botoes: coluna(["65 anos ou mais", "sim"], ["Menos de 65 anos", "nao"]),
      };
    case "deficiencia":
      return {
        texto:
          "Essa pessoa tem alguma deficiência, ou um problema de saúde que dificulta a vida " +
          "e que dura (ou vai durar) 2 anos ou mais?",
        botoes: SIM_NAO,
      };
    case "beneficio":
      return {
        texto:
          "Essa pessoa já recebe aposentadoria, pensão ou outro benefício do INSS?\n\n" +
          "(Bolsa Família não conta aqui.)",
        botoes: SIM_NAO,
      };
    case "pessoas":
      return {
        texto:
          "Quantas pessoas da família moram na mesma casa?\n\n" +
          "Conte quem vai receber o benefício e também: marido, esposa ou companheiro(a), pais, " +
          "e irmãos, filhos e enteados solteiros.",
        botoes: [["1", "2", "3", "4"], ["5", "6", "7", "8"]].map((l) => l.map((n) => ({ texto: n, valor: n }))),
      };
    case "renda":
      return {
        texto:
          "Somando todas essas pessoas, quanto a família ganha por mês?\n\n" +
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
        texto: "Última pergunta: a família está no Cadastro Único (CadÚnico), atualizado nos últimos 2 anos?",
        botoes: SIM_NAO,
      };
    case "resumo":
      return {
        texto: "Entendi isto:\n\n" + resumir(e.pendente ?? {}) + "\n\nEstá tudo certo?",
        botoes: coluna(["✅ Está certo", "sim"], ["✏️ Não, pergunte de novo", "nao"]),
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

/** Primeira pergunta ainda sem resposta, ou null se já dá para avaliar. */
function proximo(d: Dados): Passo | null {
  if (d.idoso === undefined) return "idade";
  if (!d.idoso && d.deficiencia === undefined) return "deficiencia";
  if (!d.idoso && d.deficiencia === "nao") return null;
  if (d.outroBeneficio === undefined) return "beneficio";
  if (d.pessoas === undefined) return "pessoas";
  if (d.renda === undefined) return "renda";
  return d.cadunico === undefined ? "cadunico" : null;
}

/** Respostas curtas são lidas sem IA. A IA só entra quando a pessoa conta o caso dela. */
export function precisaExtrair(e: Estado, texto: string): boolean {
  const palavras = texto.trim().split(/\s+/).length;
  if (e.passo === "inicio" || e.passo === "fim") return palavras >= 3;
  return palavras > 6 || (palavras >= 2 && interpretar(e.passo, texto) === null);
}
export const perguntaAtual = (e: Estado) => pergunta(e).texto;

export const novo = (): Estado => ({ passo: "inicio", dados: {} });
export const abrir = (): Turno => ({ estado: novo(), mensagens: [pergunta(novo())] });

export function responder(e: Estado, entrada: Entrada): Turno {
  const repetir = (aviso: string): Turno => ({ estado: e, mensagens: [{ texto: aviso }, pergunta(e)] });

  if (entrada.tipo === "botao" && entrada.passo !== e.passo) {
    return repetir("Esse botão era de outra pergunta. Vamos continuar daqui:");
  }
  if (entrada.tipo === "texto" && entrada.dados && Object.keys(entrada.dados).length) {
    const recomeco = e.passo === "inicio" || e.passo === "fim";
    const estado: Estado = {
      passo: "resumo",
      dados: recomeco ? {} : e.dados,
      pendente: { ...e.pendente, ...entrada.dados },
    };
    return { estado, mensagens: [pergunta(estado)] };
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

  const avancar = (novos: Partial<Dados> = {}): Turno => {
    const dados = { ...e.dados, ...novos };
    const passo = proximo(dados);
    return passo ? ir(passo, novos) : encerrar(dados);
  };

  switch (e.passo) {
    case "inicio":
    case "fim": {
      const estado: Estado = { passo: "idade", dados: {} };
      return { estado, mensagens: [pergunta(estado)] };
    }
    case "idade":
      return avancar({ idoso: v === "sim" });
    case "deficiencia":
      return avancar({ deficiencia: v as Resposta });
    case "beneficio":
      return avancar({ outroBeneficio: v as Resposta });
    case "pessoas":
      return avancar({ pessoas: Number(v) });
    case "renda":
      if (v === "naosei") return avancar({ renda: null });
      return entrada.tipo === "botao" ? avancar({ renda: Number(v) }) : ir("confirma", {}, Number(v));
    case "confirma":
      return v === "sim" ? avancar({ renda: e.rendaLida }) : ir("renda");
    case "cadunico":
      return avancar({ cadunico: v as Resposta });
    case "resumo":
      return avancar(v === "sim" ? e.pendente : {});
  }
}
