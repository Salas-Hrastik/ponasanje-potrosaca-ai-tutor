import { NextRequest, NextResponse } from 'next/server';
import { zahtijevajKorisnika } from '@/lib/auth';
import { speechApiKey } from '@/lib/config';
import { procitajNaglas } from '@/lib/izgovor';
import { mjeri, zabiljezi } from '@/lib/telemetrija';
import { odgovorNaGresku } from '@/lib/greske';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_ZNAKOVA = 1800;

/**
 * POST /api/govor — { tekst } → audio/mpeg
 *
 * Čitanje pitanja i sažetaka naglas u usmenoj vježbi (vidi lib/izgovor.ts).
 * Generirani zvuk nigdje se ne pohranjuje.
 */
async function POSTImpl(request: NextRequest) {
  const auth = await zahtijevajKorisnika();
  if (!auth.ok) return NextResponse.json({ greska: auth.poruka }, { status: 401 });

  const body = await request.json();
  const tekst: string = (body?.tekst || '').trim().slice(0, MAX_ZNAKOVA);
  if (!tekst) return NextResponse.json({ greska: 'Nedostaje tekst.' }, { status: 400 });

  const kraj = mjeri();
  let zvuk: Uint8Array<ArrayBuffer>;
  try {
    zvuk = await procitajNaglas(tekst, speechApiKey());
  } catch (e) {
    console.error('[govor] greška:', e instanceof Error ? e.message : e);
    return NextResponse.json({ greska: 'Čitanje naglas trenutačno nije dostupno.' }, { status: 502 });
  }

  await zabiljezi({ vrsta: 'tts', imaKontekst: true, trajanjeMs: kraj() });

  return new NextResponse(zvuk, {
    headers: {
      'Content-Type': 'audio/mpeg',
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
