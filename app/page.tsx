import Link from 'next/link';
import { config } from '@/lib/config';
import { dohvatiKorisnika } from '@/lib/auth';
import { getPoglavlja, getNapredakMap, type NapredakStanje } from '@/lib/content';
import { redigiraj } from '@/lib/greske';
import VodicModal from '@/components/VodicModal';
import ZivotopisModal from '@/components/ZivotopisModal';

export const dynamic = 'force-dynamic';

export default async function NaslovnicaPage() {
  const [{ poglavlja, greska }, korisnik] = await Promise.all([
    getPoglavlja(),
    dohvatiKorisnika(),
  ]);
  const napredak: Map<string, NapredakStanje> = korisnik
    ? await getNapredakMap(korisnik.id)
    : new Map();

  /* Neuspio dohvat i prazna baza traže različite upute. Prije su davali isti
     ekran, pa je nedostupan Supabase izgledao kao neodrađen ingest. */
  if (greska) {
    return (
      <div className="page">
        <h1>Sadržaj trenutačno nije dostupan</h1>
        <p>
          Baza kolegija nije odgovorila. Sadržaj je najvjerojatnije na mjestu —{' '}
          <strong>osvježite stranicu za koji trenutak</strong>. Besplatni Supabase projekt uspava se
          nakon duljeg mirovanja i prvi zahtjev nakon toga zna pasti dok se budi.
        </p>
        <p className="usmena-uvod">
          Ako se ponavlja, nastavnik neka provjeri je li Supabase projekt aktivan i vrijede li još
          ključevi u Vercelu (<code>NEXT_PUBLIC_SUPABASE_URL</code>,{' '}
          <code>SUPABASE_SERVICE_ROLE_KEY</code>). Ovo <strong>nije</strong> znak da treba ponovno
          pokretati ingest.
        </p>
        {process.env.DIAGNOSTIKA === '1' && (
          <p className="usmena-uvod">
            <code>{redigiraj(greska)}</code>
          </p>
        )}
      </div>
    );
  }

  if (poglavlja.length === 0) {
    return (
      <div className="page">
        <h1>Sadržaj kolegija još nije učitan</h1>
        <p>
          Baza je dostupna, ali prazna. Nastavnik treba pokrenuti punjenje sadržaja:{' '}
          <code>npm run struktura</code> → <code>npm run ingest</code> nakon postavljanja Supabase
          projekta i sheme iz <code>supabase/schema.sql</code>.
        </p>
      </div>
    );
  }

  const zavrsenih = poglavlja.filter((p) => napredak.get(p.id)?.zavrseno).length;
  const ukupnoPostotak = Math.round((zavrsenih / poglavlja.length) * 100);
  const prva = poglavlja[0];
  const sljedeca = poglavlja.find((p) => !napredak.get(p.id)?.zavrseno) ?? prva;

  // Cjeline se na naslovnici prikazuju grupirane po dijelovima priručnika.
  const dijelovi: { naslov: string; poglavlja: typeof poglavlja }[] = [];
  for (const pog of poglavlja) {
    const zadnji = dijelovi[dijelovi.length - 1];
    if (zadnji && zadnji.naslov === pog.dio) zadnji.poglavlja.push(pog);
    else dijelovi.push({ naslov: pog.dio, poglavlja: [pog] });
  }

  return (
    <div className="page page-naslovnica">
      <section className="hero">
        <div className="hero-tekst">
          <p className="hero-institucija">
            {config.ustanova} · {config.studij}
          </p>
          <a href="/manifest-razvoja.html" title="Manifest načela razvoja" style={{display:"inline-block",fontWeight:850,fontSize:"1.05rem",color:"inherit",textDecoration:"underline",textUnderlineOffset:4,marginBottom:10}}>Interaktivna platforma za učenje</a>
          <h1 className="hero-naslov">Ponašanje potrošača u turizmu</h1>
          <p className="hero-podnaslov">
            Od klasičnih čimbenika odlučivanja do interneta i umjetne inteligencije
          </p>
          {config.autorPrirucnika && (
            <p className="hero-autor">
              <ZivotopisModal ime={config.autorPrirucnika} />
            </p>
          )}
          <div className="hero-opis">
            Učenje po nastavnim cjelinama — ciljevi, sažetak, kartice, mediji i kviz, uz AI
            asistenta koji svaki odgovor <strong>citira iz priručnika</strong> (poglavlje i stranica).
          </div>
          <div className="hero-gumbi">
            <Link href={`/cjelina/${prva.broj}`} className="hero-gumb hero-gumb-bijeli">
              Kreni od početka
            </Link>
            <Link href={`/cjelina/${sljedeca.broj}`} className="hero-gumb hero-gumb-obrub">
              Nastavi učenje →
            </Link>
            <VodicModal />
          </div>
        </div>
        {/* Naslov, ustanova i autor već stoje u tekstu hero-a, pa su korice
            ukras — čitač zaslona ih ne treba ponavljati. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/korice-prirucnik.jpg" alt="" className="hero-korice" aria-hidden="true" />
      </section>

      <section className="napredak-traka-sekcija">
        <div className="put-zaglavlje">
          <h2>Tvoj put kroz priručnik</h2>
          <p className="napredak-tekst">
            {zavrsenih}/{poglavlja.length} cjelina <strong>{ukupnoPostotak}%</strong>
          </p>
        </div>
        <div className="napredak-traka">
          <div className="napredak-traka-ispuna" style={{ width: `${ukupnoPostotak}%` }} />
        </div>
      </section>

      {dijelovi.map((dio) => (
        <section key={dio.naslov} className="dio-sekcija">
          <h2 className="dio-naslov">{dio.naslov}</h2>
          <div className="poglavlja-lista">
            {dio.poglavlja.map((pog) => {
              const stanje = napredak.get(pog.id);
              return (
                <Link
                  key={pog.id}
                  href={`/cjelina/${pog.broj}`}
                  className={`cjelina-kartica ${stanje?.zavrseno ? 'cjelina-zavrsena' : ''}`}
                >
                  <div className="cjelina-vrh">
                    <span className="cjelina-broj">{pog.broj}</span>
                    {stanje?.zavrseno ? (
                      <span className="cjelina-znak" title="Pregledano">
                        ✓
                      </span>
                    ) : stanje?.posjeceno ? (
                      <span className="cjelina-znak cjelina-znak-tih" title="Započeto">
                        ·
                      </span>
                    ) : null}
                  </div>
                  <h3>{pog.naslov}</h3>
                  <p className="cjelina-meta">
                    str. {pog.stranica_od}–{pog.stranica_do} · {pog.odjeljci.length} odjeljaka
                  </p>
                  <ul className="odjeljci-pregled">
                    {pog.odjeljci.slice(0, 4).map((o) => (
                      <li key={o.id}>
                        {o.oznaka ? `${o.oznaka} ` : ''}
                        {o.naslov}
                      </li>
                    ))}
                    {pog.odjeljci.length > 4 && (
                      <li className="odjeljci-jos">+ još {pog.odjeljci.length - 4}</li>
                    )}
                  </ul>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
