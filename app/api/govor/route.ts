import { NextRequest, NextResponse } from 'next/server';
import { zahtijevajKorisnika } from '@/lib/auth';
import { speechApiKey } from '@/lib/config';
import { mjeri, zabiljezi } from '@/lib/telemetrija';
import { narrate } from '@/lib/realtime-narrate.mjs';
import { odgovorNaGresku } from '@/lib/greske';

export const runtime = 'nodejs';
export const maxDuration = 180;

const MAX_ZNAKOVA = 1800;

/**
 * POST /api/govor — { tekst } → audio/wav
 *
 * Čitanje pitanja i sažetaka naglas (TTS) u usmenoj vježbi. Generirani zvuk se
 * streama pregledniku i nigdje se ne pohranjuje.
 */
async function POSTImpl(request: NextRequest) {
  const auth = await zahtijevajKorisnika();
  if (!auth.ok) return NextResponse.json({ greska: auth.poruka }, { status: 401 });

  const body = await request.json();
  const tekst: string = (body?.tekst || '').trim().slice(0, MAX_ZNAKOVA);
  if (!tekst) return NextResponse.json({ greska: 'Nedostaje tekst.' }, { status: 400 });

  const kraj = mjeri();
  const zvuk = await narrate(tekst, speechApiKey(), 'Govori prirodno na standardnom hrvatskom kao sveučilišni nastavnik, jasno i umjerenim tempom.');

  await zabiljezi({ vrsta: 'tts', imaKontekst: true, trajanjeMs: kraj() });

  return new NextResponse(new Uint8Array(zvuk), {
    headers: {
      'Content-Type': 'audio/wav',
      'Cache-Control': 'no-store',
    },
  });
}

/** Neuhvaćena greška (npr. nedostajuća ENV varijabla) inače postane prazan 500. */
export async function POST(request: NextRequest) {
  try {
    return await POSTImpl(request);
  } catch (e) {
    return odgovorNaGresku(e, 'Čitanje naglas trenutačno nije dostupno.');
  }
}
