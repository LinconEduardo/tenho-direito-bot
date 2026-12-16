// Regras do BPC. Lei 8.742/1993, art. 20. Revise sempre que a lei ou o salário mínimo mudar.
const SALARIO_MINIMO: Record<number, number> = {
  2026: 1621,
};

export function salarioMinimo(ano = new Date().getFullYear()): { valor: number; ano: number } {
  const valor = SALARIO_MINIMO[ano];
  if (valor !== undefined) return { valor, ano };
  const ultimo = Math.max(...Object.keys(SALARIO_MINIMO).map(Number));
  console.warn(`ATENÇÃO: falta o salário mínimo de ${ano} em src/regras.ts. Usando o de ${ultimo}.`);
  return { valor: SALARIO_MINIMO[ultimo]!, ano: ultimo };
}

export type Resposta = "sim" | "nao" | "naosei";

export interface Dados {
  idoso?: boolean;
  deficiencia?: Resposta;
  outroBeneficio?: Resposta;
  pessoas?: number;
  /** null = a pessoa não sabe */
  renda?: number | null;
  cadunico?: Resposta;
}

export type Resultado = "indicios" | "talvez" | "improvavel";

export interface Avaliacao {
  resultado: Resultado;
  motivos: string[];
}

export function avaliar(d: Dados, sm = salarioMinimo().valor): Avaliacao {
  const duvidas: string[] = [];

  if (!d.idoso && d.deficiencia === "nao") {
    return {
      resultado: "improvavel",
      motivos: ["O BPC é para quem tem 65 anos ou mais, ou para pessoas com deficiência de qualquer idade."],
    };
  }
  if (!d.idoso && d.deficiencia === "naosei") {
    duvidas.push("É preciso uma avaliação do INSS para saber se o seu caso conta como deficiência.");
  }
  if (d.outroBeneficio !== "nao") {
    duvidas.push("Em geral, o BPC não pode ser recebido junto com aposentadoria, pensão ou outro benefício do INSS.");
  }
  if (d.renda == null || !d.pessoas) {
    duvidas.push("Falta saber a renda da família.");
  } else if (d.renda / d.pessoas > sm / 4) {
    duvidas.push(
      "A renda por pessoa parece passar do limite. Mas alguns valores não entram na conta, e gastos com saúde podem ser descontados.",
    );
  }
  return duvidas.length ? { resultado: "talvez", motivos: duvidas } : { resultado: "indicios", motivos: [] };
}
