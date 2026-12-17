import test from "node:test";
import assert from "node:assert/strict";
import { avaliar } from "../src/regras.ts";
import { lerNumero, lerRenda } from "../src/numeros.ts";
import { paraDados } from "../src/extrair.ts";
import { abrir, precisaExtrair, responder, type Turno } from "../src/conversa.ts";

const SM = 1621;
const base = { idoso: true, outroBeneficio: "nao", pessoas: 4, cadunico: "sim" } as const;

test("regras: limite de 1/4 por pessoa é inclusivo", () => {
  assert.equal(avaliar({ ...base, renda: 1621 }, SM).resultado, "indicios");
  assert.equal(avaliar({ ...base, renda: 1621.04 }, SM).resultado, "talvez");
  assert.equal(avaliar({ ...base, renda: null }, SM).resultado, "talvez");
  assert.equal(avaliar({ ...base, renda: 0, outroBeneficio: "sim" }, SM).resultado, "talvez");
  assert.equal(avaliar({ idoso: false, deficiencia: "nao" }, SM).resultado, "improvavel");
});

test("números escritos e falados", () => {
  const casos: [string, number | null][] = [
    ["R$ 1.500,00", 1500], ["1500", 1500], ["800 reais", 800], ["1.621 reais.", 1621], ["405,25", 405.25],
    ["mil e quinhentos reais", 1500], ["mil seiscentos e vinte e um", 1621], ["dois mil", 2000], ["2 mil e 300", 2300],
    ["uma aposentadoria de 1500", 1500], ["tenho setenta e dois anos", 72], ["somos três", 3],
    ["600 e 800", null], ["seiscentos e oitocentos", null], ["recebo 600 e meu marido 800", null],
    ["quinhentos reais e cinquenta centavos", 500], ["oi", null],
  ];
  for (const [t, n] of casos) assert.equal(lerNumero(t), n, t);
  assert.equal(lerRenda("um salário mínimo", SM), SM);
  assert.equal(lerRenda("dois salários", SM), 2 * SM);
  assert.equal(lerRenda("meio salário", SM), SM / 2);
  assert.equal(lerRenda("salário de 1500", SM), 1500);
});

const falar = (t: Turno, texto: string) => responder(t.estado, { tipo: "texto", texto });
const ultima = (t: Turno) => t.mensagens.map((m) => m.texto).join("\n");

test("conversa completa por voz/texto", () => {
  let t = abrir();
  for (const f of ["oi", "tenho 70 anos", "não", "somos três", "oitocentos reais"]) t = falar(t, f);
  assert.equal(t.estado.passo, "confirma");
  assert.match(ultima(t), /800,00/);
  t = falar(falar(t, "sim"), "não sei");
  assert.equal(t.estado.passo, "fim");
  assert.deepEqual(t.estado.dados, {});
  assert.match(ultima(t), /VALE A PENA/);
  assert.match(ultima(t), /não é garantia/);
});

test("botão antigo e resposta confusa não mudam o estado", () => {
  const t = falar(abrir(), "oi");
  assert.equal(responder(t.estado, { tipo: "botao", passo: "cadunico", valor: "sim" }).estado, t.estado);
  assert.equal(falar(t, "blá").estado, t.estado);
});

test("menos de 65 sem deficiência encerra cedo", () => {
  let t = falar(falar(abrir(), "oi"), "40");
  t = falar(t, "não");
  assert.match(ultima(t), /Bolsa Família/);
});

test("caso contado de uma vez: confirma e pergunta só o que falta", () => {
  const dados = { idoso: true, pessoas: 2, renda: 800 };
  let t = responder(abrir().estado, { tipo: "texto", texto: "...", dados });
  assert.equal(t.estado.passo, "resumo");
  assert.deepEqual(t.estado.dados, {}); // nada vale antes de confirmar
  assert.match(ultima(t), /800,00/);
  const recusou = falar(t, "não");
  assert.equal(recusou.estado.passo, "idade");
  assert.deepEqual(recusou.estado.dados, {});
  t = falar(t, "sim");
  assert.equal(t.estado.passo, "beneficio");
  t = falar(t, "não");
  assert.equal(t.estado.passo, "cadunico");
  assert.match(ultima(falar(t, "sim")), /VALE A PENA/);
});

test("IA só é usada para mensagens livres", () => {
  const ini = abrir().estado;
  assert.equal(precisaExtrair(ini, "oi"), false);
  assert.equal(precisaExtrair(ini, "tenho 70 anos e moro sozinha"), true);
  const idade = falar(abrir(), "oi").estado;
  assert.equal(precisaExtrair(idade, "tenho 70 anos"), false);
  assert.equal(precisaExtrair({ passo: "renda", dados: {} }, "ganho 800 e ele 600"), true);
});

test("resposta da IA é validada", () => {
  const r = (o: object) => paraDados({ response: JSON.stringify(o) }, "");
  assert.deepEqual(r({ idade: 40, deficiencia: "nao" }), { idoso: false }); // a IA não pode descartar ninguém
  assert.deepEqual(r({ idade: 70, deficiencia: "sim" }), { idoso: true });
  assert.deepEqual(r({ idade: 999, pessoas_na_casa: -1, cadunico: "talvez" }), {});
  assert.deepEqual(r({ rendas: [{ valor: 800, tipo: "trabalho" }, { valor: 600, tipo: "bolsa_familia" }], renda_completa: true }), { renda: 800 });
  assert.deepEqual(r({ rendas: [{ valor: 800, tipo: "trabalho" }], renda_completa: false }), {});
  const zero = { response: { rendas: [], renda_completa: true } };
  assert.deepEqual(paraDados(zero, "tiro uns 300 por mês"), {});
  assert.deepEqual(paraDados(zero, "ninguém tem renda"), { renda: 0 });
  assert.deepEqual(paraDados({ response: "não sei" }, ""), {});
});
