import test from "node:test";
import assert from "node:assert/strict";
import { avaliar } from "../src/regras.ts";
import { lerNumero, lerRenda } from "../src/numeros.ts";
import { abrir, responder, type Turno } from "../src/conversa.ts";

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
