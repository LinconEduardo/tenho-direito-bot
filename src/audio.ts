// Transcrição feita neste computador: o áudio não é enviado a nenhum serviço de IA.
import { pipeline, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";
import { OggOpusDecoder } from "ogg-opus-decoder";

let modelo: Promise<AutomaticSpeechRecognitionPipeline> | undefined;

export function carregarModelo() {
  modelo ??= (pipeline("automatic-speech-recognition", "Xenova/whisper-small", {
    dtype: "q8",
  }) as Promise<AutomaticSpeechRecognitionPipeline>).catch((e) => {
    modelo = undefined; // permite tentar de novo
    throw e;
  });
  return modelo;
}

/** 48 kHz -> 16 kHz, pela média de cada 3 amostras. */
export function reduzir(pcm: Float32Array): Float32Array {
  const out = new Float32Array(Math.floor(pcm.length / 3));
  for (let i = 0; i < out.length; i++) out[i] = (pcm[i * 3]! + pcm[i * 3 + 1]! + pcm[i * 3 + 2]!) / 3;
  return out;
}

export async function transcreverPcm(pcm16k: Float32Array): Promise<string> {
  const asr = await carregarModelo();
  const r = await asr(pcm16k, { language: "portuguese", task: "transcribe", chunk_length_s: 30 });
  return (Array.isArray(r) ? r.map((x) => x.text).join(" ") : r.text).trim();
}

export async function transcrever(ogg: Uint8Array): Promise<string> {
  const dec = new OggOpusDecoder();
  await dec.ready;
  try {
    const { channelData, samplesDecoded } = await dec.decodeFile(ogg);
    if (!samplesDecoded || !channelData[0]) throw new Error("Áudio vazio");
    return await transcreverPcm(reduzir(channelData[0]));
  } finally {
    dec.free();
  }
}
