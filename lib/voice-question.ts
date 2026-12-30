// Završni prijepis ima prednost nad modelovom interpretacijom pitanja.
export function upitZaGlasovnuPretragu(prijepis: string, modelUpit: string): string {
  const pitanje = prijepis.trim();
  const model = modelUpit.trim();
  if (!pitanje) return model;
  // Kratka nastavna pitanja ("A zašto?", "Može primjer?") trebaju kontekst
  // koji model izvodi iz ranijih replika.
  const rijeci = pitanje.match(/[\p{L}\p{N}]+/gu) ?? [];
  if (rijeci.length <= 3 && /^(a\s+|i\s+|zašto\b|kako\b|može\b|primjer\b|pojasni\b|objasni\s+to\b)/iu.test(pitanje) && model && model !== pitanje) return (pitanje + ' — ' + model).slice(0, 600);
  return pitanje.slice(0, 600);
}
