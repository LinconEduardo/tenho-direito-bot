const PALAVRAS: Record<string, number> = {
  zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9,
  dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17,
  dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70,
  oitenta: 80, noventa: 90, cem: 100, cento: 100, duzentos: 200, trezentos: 300, quatrocentos: 400,
  quinhentos: 500, seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900,
};

export const normalizar = (t: string) =>
  t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

/** Maior valor que ainda pode ser somado depois de n: 600 -> 100, 20 -> 10, 1621 -> 1. */
function casa(n: number): number {
  if (!Number.isInteger(n) || n === 0) return 0;
  if (n >= 10 && n < 20) return 1;
  let c = 1;
  while (n % (c * 10) === 0) c *= 10;
  return c;
}

/** Soma ["mil", "quinhentos"] = 1500. Devolve null se parecerem dois números diferentes. */
function somar(grupo: string[]): number | null {
  let milhares = 0;
  let parte: number | null = null;
  let usouMil = false;
  for (const t of grupo) {
    if (t === "mil") {
      if (usouMil) return null;
      milhares = (parte ?? 1) * 1000;
      parte = null;
      usouMil = true;
      continue;
    }
    const n = PALAVRAS[t] ?? Number(t);
    if (parte === null) {
      if (usouMil && n >= 1000) return null;
      parte = n;
    } else if (n < casa(parte)) parte += n;
    else return null;
  }
  return milhares + (parte ?? 0);
}

/** Lê um único número escrito ou falado. Devolve null se não houver, ou se houver mais de um. */
export function lerNumero(texto: string): number | null {
  const limpo = normalizar(texto)
    .replace(/\be\s+\S+(\s+e\s+\S+)?\s+centavos?\b/g, " ")
    .replace(/\d{1,3}(\.\d{3})+(,\d{1,2})?(?!\d)|\d+,\d{1,2}(?!\d)/g, (m) =>
      m.replace(/\./g, "").replace(",", "."),
    );
  const tokens = limpo.match(/\d+(\.\d+)?|[a-z]+/g) ?? [];
  const grupos: string[][] = [];
  let atual: string[] = [];
  for (const t of tokens) {
    if (/^\d/.test(t) || Object.hasOwn(PALAVRAS, t) || t === "mil") atual.push(t);
    else if (t !== "e" && atual.length) {
      grupos.push(atual);
      atual = [];
    }
  }
  if (atual.length) grupos.push(atual);

  // "uma aposentadoria de 1500": o "uma" é artigo, não número.
  const fortes = grupos.filter((g) => !(g.length === 1 && (g[0] === "um" || g[0] === "uma")));
  const usar = fortes.length ? fortes : grupos;
  return usar.length === 1 ? somar(usar[0]!) : null;
}

/** Como lerNumero, mas entende "um salário mínimo", "dois salários", "meio salário". */
export function lerRenda(texto: string, salarioMinimo: number): number | null {
  const t = normalizar(texto);
  if (/\bsalarios?\b/.test(t)) {
    if (/\bmeio salario/.test(t)) return /\be meio/.test(t) ? null : salarioMinimo / 2;
    if (/\be meio/.test(t)) return null;
    const n = lerNumero(t);
    if (n === null) return /salario minimo/.test(t) ? salarioMinimo : null;
    return n > 0 && n <= 10 ? n * salarioMinimo : n;
  }
  return lerNumero(t);
}
