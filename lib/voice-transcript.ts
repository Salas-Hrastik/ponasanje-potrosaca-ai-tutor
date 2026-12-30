export type GlasovnaPoruka = {
  id: string;
  autor: 'student' | 'asistent';
  tekst: string;
  aktivna: boolean;
  napomena?: string;
  responseId?: string;
};
type JsonRecord = Record<string, unknown>;

// Koristimo identifikator audio stavke, a ne posljednju poruku. Transkripcija
// pitanja i odgovora može stići različitim redoslijedom preko iste veze.
export function obradiTranskript(stare: GlasovnaPoruka[], event: JsonRecord): GlasovnaPoruka[] {
  const type = event.type;
  if (typeof type !== 'string') return stare;
  if (type === 'response.done') {
    const response = event.response;
    const id = response && typeof response === 'object' && 'id' in response ? response.id : undefined;
    if (typeof id !== 'string') return stare;
    return stare.map(p => p.responseId === id && p.aktivna ? { ...p, aktivna: false } : p);
  }
  const ulaz = type === 'input_audio_buffer.speech_started' ||
    type === 'input_audio_buffer.committed' ||
    type.startsWith('conversation.item.input_audio_transcription.');
  const izlaz = type.startsWith('response.output_audio_transcript.') ||
    type.startsWith('response.audio_transcript.');
  if ((!ulaz && !izlaz) || typeof event.item_id !== 'string') return stare;
  const id = (ulaz ? 'student:' : 'asistent:') + event.item_id;
  const autor = ulaz ? 'student' : 'asistent';
  const indeks = stare.findIndex(p => p.id === id);
  const prethodna: GlasovnaPoruka = stare[indeks] ?? { id, autor, tekst: '', aktivna: true,
    ...(izlaz && typeof event.response_id === 'string' ? { responseId: event.response_id } : {}) };
  let nova: GlasovnaPoruka = prethodna;
  if (type.endsWith('.delta') && typeof event.delta === 'string') {
    // Ako je konačni prijepis već stigao, kasni fragment ne smije duplicirati tekst.
    if (!prethodna.aktivna) return stare;
    nova = { ...prethodna, tekst: prethodna.tekst + uHrvatskuLatinicu(event.delta), napomena: undefined };
  } else if (type.endsWith('.completed') || type.endsWith('.done')) {
    const tekst = typeof event.transcript === 'string' ? uHrvatskuLatinicu(event.transcript).trim() : prethodna.tekst.trim();
    nova = { ...prethodna, tekst: tekst || prethodna.tekst.trim(), aktivna: false,
      napomena: !tekst && !prethodna.tekst.trim() ? 'Prijepis nije dostupan.' : undefined };
  } else if (type.endsWith('.failed')) {
    nova = { ...prethodna, aktivna: false, napomena: 'Prijepis pitanja nije uspio. Možete ponoviti pitanje.' };
  } else if (type !== 'input_audio_buffer.speech_started' && type !== 'input_audio_buffer.committed') {
    return stare;
  }
  if (indeks < 0) return [...stare, nova];
  if (nova === prethodna) return stare;
  return stare.map((p, i) => i === indeks ? nova : p);
}

const CIRILICA_U_LATINICU: Record<string, string> = {
  А: 'A', Б: 'B', В: 'V', Г: 'G', Д: 'D', Ђ: 'Đ', Е: 'E', Ж: 'Ž', З: 'Z', И: 'I', Ј: 'J', К: 'K', Л: 'L', Љ: 'Lj', М: 'M', Н: 'N', Њ: 'Nj', О: 'O', П: 'P', Р: 'R', С: 'S', Т: 'T', Ћ: 'Ć', У: 'U', Ф: 'F', Х: 'H', Ц: 'C', Ч: 'Č', Џ: 'Dž', Ш: 'Š',
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ђ: 'đ', е: 'e', ж: 'ž', з: 'z', и: 'i', ј: 'j', к: 'k', л: 'l', љ: 'lj', м: 'm', н: 'n', њ: 'nj', о: 'o', п: 'p', р: 'r', с: 's', т: 't', ћ: 'ć', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'č', џ: 'dž', ш: 'š',
  Ё: 'Jo', Й: 'J', Щ: 'Šč', Ы: 'Y', Э: 'E', Ю: 'Ju', Я: 'Ja', ё: 'jo', й: 'j', щ: 'šč', ы: 'y', э: 'e', ю: 'ju', я: 'ja',
  Ѓ: 'Gj', Ѕ: 'Dz', Ќ: 'Kj', Ѐ: 'E', Ѝ: 'I', ѓ: 'gj', ѕ: 'dz', ќ: 'kj', ѐ: 'e', ѝ: 'i',
};

export function uHrvatskuLatinicu(tekst: string) {
  return tekst.replace(/[\u0400-\u04FF]/g, (znak) => CIRILICA_U_LATINICU[znak] ?? '');
}
