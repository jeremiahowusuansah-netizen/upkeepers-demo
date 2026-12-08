// echt.js: koppelt de goedgekeurde schermen aan de echte basis (Supabase).
// Zonder adres en sleutel in config.js doet dit bestand niets, en blijft de app het prototype.
// Geen extra pakketten: alleen fetch naar de openbare Auth- en REST-adressen van Supabase.
(function () {
  const C = window.UPK_CONFIG || {};
  if (!C.url || !C.sleutel) return;

  const BASIS = C.url.replace(/\/+$/, '');
  const SESSIE = 'upk-sessie';
  const ADRES = 'upk-adres';
  let sessie = lees();

  function lees() { try { return JSON.parse(localStorage.getItem(SESSIE) || 'null'); } catch (e) { return null; } }
  function bewaar(s) {
    sessie = s;
    try { if (s) localStorage.setItem(SESSIE, JSON.stringify(s)); else localStorage.removeItem(SESSIE); } catch (e) {}
  }

  // Nooit eeuwig laden (Probeersels r. 3124, "Never load forever"): elk verzoek geeft het na 30 seconden op,
  // met een duidelijke zin. Het scherm toont dan een knop om het opnieuw te proberen.
  const WACHTTIJD_MS = 30000;
  async function haal(adres, opt) {
    const stop = new AbortController();
    const t = setTimeout(() => stop.abort(), WACHTTIJD_MS);
    try {
      // Ook het lezen van het antwoord valt binnen de 30 seconden.
      const res = await fetch(adres, Object.assign({}, opt, { signal: stop.signal }));
      return { ok: res.ok, status: res.status, tekst: await res.text() };
    } catch (e) {
      throw fout(stop.signal.aborted ? -1 : 0);
    } finally {
      clearTimeout(t);
    }
  }
  // Een fout die het scherm kan tonen; opnieuw = het kan aan de verbinding liggen, dus nog eens proberen helpt.
  function fout(status, data) {
    const e = new Error(melding(status, data));
    e.opnieuw = status <= 0 || status >= 500;
    return e;
  }

  // Foutmeldingen in gewone taal: wat iemand merkt, niet wat het veroorzaakt.
  function melding(status, data) {
    const code = (data && (data.error_code || data.code || data.error)) || '';
    if (status === -1) return 'Het duurt te lang. Controleer je internet en probeer het opnieuw.';
    if (status === 0) return 'Geen verbinding. Probeer het zo nog eens.';
    if (code === 'otp_expired' || code === 'invalid_grant') return 'Deze code klopt niet of is verlopen. Vraag een nieuwe aan.';
    if (status === 403) return 'Dat mag niet met dit account.';
    if (code === 'over_email_send_rate_limit' || status === 429) return 'Er zijn net veel codes verstuurd. Wacht een minuut en probeer het opnieuw.';
    if (code === 'validation_failed' || code === 'email_address_invalid') return 'Dit e-mailadres klopt niet.';
    if (code === 'otp_disabled' || code === 'signup_disabled') return 'Dit e-mailadres kennen we nog niet. Ga terug en kies Begin met je woning.';
    if (status === 401) return 'Je bent uitgelogd. Log opnieuw in.';
    return 'Er ging iets mis. Probeer het zo nog eens.';
  }

  async function vraag(pad, opt) {
    opt = opt || {};
    const headers = { apikey: C.sleutel, 'Content-Type': 'application/json' };
    if (opt.prefer) headers.Prefer = opt.prefer;
    if (opt.ingelogd) headers.Authorization = 'Bearer ' + (await token());
    const res = await haal(BASIS + pad, { method: opt.method || 'GET', headers, body: opt.body ? JSON.stringify(opt.body) : undefined });
    const tekst = res.tekst;
    let data = null;
    try { data = tekst ? JSON.parse(tekst) : null; } catch (e) {}
    if (!res.ok) {
      if (res.status === 401 && opt.ingelogd) bewaar(null);
      throw fout(res.status, data);
    }
    return data;
  }

  function opslaan(s) {
    const meta = (s.user && s.user.user_metadata) || {};
    bewaar({
      access_token: s.access_token,
      refresh_token: s.refresh_token,
      expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600),
      id: s.user ? s.user.id : (sessie && sessie.id),
      email: s.user ? s.user.email : (sessie && sessie.email),
      naam: meta.naam || (sessie && sessie.naam) || '',
      beheerder: !!(sessie && sessie.beheerder)
    });
  }

  // Een geldig toegangsbewijs; vernieuwt het een minuut voor het verloopt.
  async function token() {
    if (!sessie) throw new Error(melding(401));
    if (Date.now() / 1000 > sessie.expires_at - 60) {
      const s = await vraag('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: sessie.refresh_token } })
        .catch((e) => { bewaar(null); throw new Error(melding(401)); });
      opslaan(s);
    }
    return sessie.access_token;
  }

  const momentNaarTekst = (m) => String(m).replace('-', ' · ').toUpperCase();

  window.UPKecht = {
    ingelogd: () => !!sessie,
    beheerder: () => !!(sessie && sessie.beheerder),
    email: () => (sessie && sessie.email) || '',

    // Stap 1 van inloggen: stuur een code naar dit adres. Bestaat het account nog niet, dan wordt het gemaakt
    // met deze gegevens (naam, telefoon, postcode, huisnummer); de database zet ze in de tabel leden.
    // Met bestaand (Ik heb al een account) wordt er geen account gemaakt: een onbekend adres krijgt een duidelijke zin.
    stuurCode: (email, gegevens, bestaand) => vraag('/auth/v1/otp', {
      method: 'POST',
      body: bestaand
        ? { email: String(email || '').trim(), create_user: false }
        : { email: String(email || '').trim(), create_user: true, data: gegevens || {} }
    }),

    // Stap 2: controleer de code. Daarna is het lid ingelogd en weet de app of het een beheerder is.
    controleerCode: async (email, code) => {
      const s = await vraag('/auth/v1/verify', { method: 'POST', body: { type: 'email', email: String(email || '').trim(), token: String(code || '').trim() } });
      opslaan(s);
      const b = await vraag('/rest/v1/rpc/is_beheerder', { method: 'POST', ingelogd: true, body: {} }).catch(() => false);
      sessie.beheerder = b === true;
      bewaar(sessie);
      if (window.UPK) window.UPK.naam = sessie.naam;
      return { beheerder: sessie.beheerder };
    },

    uitloggen: async () => {
      try { await vraag('/auth/v1/logout', { method: 'POST', ingelogd: true }); } catch (e) {}
      bewaar(null);
      adresVraag = null;
      try { localStorage.removeItem(ADRES); } catch (e) {}
      if (window.UPK) delete window.UPK.adres;
    },

    // Fix 5 (05-12-2026, "het adres is niet overal consistent"): het adres van het lid, één bron en één notatie voor elk scherm.
    // De tabel leden kent postcode en huisnummer; de straat komt van PDOK (zoals bij het aanmelden). Uitkomst in window.UPK.adres:
    // { straat: 'Voorbeeldstraat 12', regel: 'Voorbeeldstraat 12, 1102 AB' }. Eén keer per bezoek gevraagd, en bewaard voor de volgende keer.
    mijnAdres: () => adresVraag || (adresVraag = (async () => {
      const g = await window.UPKecht.mijnGegevens();
      let a = null;
      try { a = await window.UPKecht.zoekAdres(g.postcode, g.huisnummer); } catch (e) {}
      const r = adresVan(g, a);
      if (!a && window.UPK.adres && window.UPK.adres.postcode === r.postcode && window.UPK.adres.nummer === r.nummer) return window.UPK.adres; // PDOK even weg: de bewaarde straat
      window.UPK.adres = r;
      if (a) try { localStorage.setItem(ADRES, JSON.stringify(Object.assign({ id: sessie && sessie.id }, r))); } catch (e) {}
      return r;
    })().catch((e) => { adresVraag = null; throw e; })),

    // Het ingelogde lid zelf: de rij uit leden (naam, telefoon, postcode, huisnummer en wat er nog bij komt),
    // plus het mailadres uit de sessie. select=* zodat een nieuwe kolom dit niet breekt zolang hij nog niet bestaat.
    mijnGegevens: async () => {
      const rijen = await vraag('/rest/v1/leden?select=*&id=eq.' + encodeURIComponent((sessie && sessie.id) || ''), { ingelogd: true });
      return Object.assign({}, (rijen && rijen[0]) || {}, { email: (sessie && sessie.email) || '' });
    },

    // Een schakelaar onder Meldingen in Account: bewaart de keuze bij het lid (supabase/02-voorkeuren.sql).
    bewaarMelding: (kolom, aan) => {
      if (!['melding_herinnering', 'melding_onderweg', 'seizoenstips'].includes(kolom)) return Promise.reject(new Error(melding(400)));
      return vraag('/rest/v1/leden?id=eq.' + encodeURIComponent((sessie && sessie.id) || ''), {
        method: 'PATCH', ingelogd: true, prefer: 'return=minimal', body: { [kolom]: !!aan }
      });
    },

    // Het adres bij postcode en huisnummer, uit de gratis PDOK Locatieserver van de overheid (geen sleutel nodig).
    // Geeft { straat, nummer, plaats } terug, of null als er niets is gevonden; gooit een fout als PDOK niet antwoordt.
    zoekAdres: async (postcode, huisnummer) => {
      const pc = String(postcode || '').replace(/\s/g, '').toUpperCase();
      const hn = String(huisnummer || '').trim().match(/^(\d{1,5})(.*)$/);
      if (!/^\d{4}[A-Z]{2}$/.test(pc) || !hn) return null;
      const extra = hn[2].replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      const adres = 'https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?q=' + encodeURIComponent('postcode:' + pc + ' and huisnummer:' + hn[1])
        + '&fq=type:adres&rows=50&fl=straatnaam,huisnummer,huisletter,huisnummertoevoeging,woonplaatsnaam';
      const res = await haal(adres);
      if (!res.ok) throw fout(res.status);
      let data = {};
      try { data = JSON.parse(res.tekst) || {}; } catch (e) {}
      const docs = (data.response || {}).docs || [];
      const nummer = (x) => x.huisnummer + (x.huisletter || '') + (x.huisnummertoevoeging ? '-' + x.huisnummertoevoeging : '');
      const d = docs.find((x) => ((x.huisletter || '') + (x.huisnummertoevoeging || '')).toUpperCase() === extra);
      // Ronde 4 (08-12-2026): zonder letter getypt terwijl er op dit nummer meer adressen zijn (12, 12A, 12-2): noem ze.
      // Bestaat het nummer zonder letter niet (alleen 1A, 1B), dan is het adres nog niet compleet.
      const alle = [...new Set(docs.map(nummer))];
      const lijst = alle.slice(0, 4).join(', ') + (alle.length > 4 ? ' en meer' : '');
      if (!d) return !extra && alle.length ? { straat: docs[0].straatnaam, nummer: hn[1], plaats: docs[0].woonplaatsnaam, meer: lijst, onvolledig: true } : null;
      return { straat: d.straatnaam, nummer: nummer(d), plaats: d.woonplaatsnaam, meer: !extra && alle.length > 1 ? lijst : '' };
    },

    // Een melding uit het scherm Klus melden. Geeft het klusnummer terug, zoals KL-2026-0007.
    meldKlus: async (m) => {
      const rij = await vraag('/rest/v1/klussen', {
        method: 'POST', ingelogd: true, prefer: 'return=representation',
        body: {
          ruimte: String(m.ruimte || '').slice(0, 60),
          onderdeel: String(m.onderdeel || '').slice(0, 60),
          plan: m.plan ? String(m.plan).slice(0, 40) : null,
          omschrijving: String(m.omschrijving || '').trim().slice(0, 2000),
          momenten: (m.momenten || []).slice(0, 3).map((x) => String(x).slice(0, 40)),
          voorkeur_vakman: !!m.voorkeur_vakman
        }
      });
      const k = rij && rij[0];
      return k ? klusnummer(k) : '';
    },

    // Voor het beheer: de nieuwe meldingen, oudste eerst, met wie het meldde.
    nieuweKlussen: async () => {
      const rijen = await vraag('/rest/v1/klussen?select=id,ruimte,onderdeel,plan,omschrijving,momenten,voorkeur_vakman,aangemaakt,leden(naam,telefoon,postcode,huisnummer)&status=eq.nieuw&order=aangemaakt.asc', { ingelogd: true });
      return (rijen || []).map((k) => {
        const lid = k.leden || {};
        const dagen = Math.floor((Date.now() - new Date(k.aangemaakt).getTime()) / 86400000);
        const wie = [lid.naam, lid.telefoon].filter(Boolean).join(' · ');
        return {
          id: k.id,
          code: klusnummer(k) + ' · ' + String(k.ruimte || '').toUpperCase(),
          type: k.onderdeel || k.ruimte,
          waar: [lid.postcode, lid.huisnummer].filter(Boolean).join(' ').toUpperCase() || 'ADRES ONBEKEND',
          omschrijving: (k.omschrijving || 'Geen omschrijving.') + (wie ? ' Gemeld door ' + wie + '.' : '') + ((k.momenten || []).length ? ' Kan op: ' + k.momenten.map(momentNaarTekst).join(', ') + '.' : '') + (k.voorkeur_vakman ? '' : ' Wil liever een andere vakman.'),
          wacht: dagen <= 0 ? 'Vandaag' : dagen === 1 ? 'Wacht 1 dag' : 'Wacht ' + dagen + ' dagen',
          urgent: dagen >= 1,
          slots: (k.momenten || []).map(momentNaarTekst),
          vakmensen: []
        };
      });
    }
  };

  let adresVraag = null;
  // Postcode altijd als 1102 AB; met straat 'Straat 12, 1102 AB', zonder straat (PDOK onbereikbaar) '1102 AB 12'.
  function adresVan(g, a) {
    const postcode = String(g.postcode || '').replace(/\s/g, '').toUpperCase().replace(/^(\d{4})([A-Z]{2})$/, '$1 $2');
    const nummer = String(g.huisnummer || '').trim();
    const straat = a && a.straat ? a.straat + ' ' + a.nummer : '';
    const reserve = [postcode, nummer].filter(Boolean).join(' ');
    return { straat: straat || reserve, regel: straat ? straat + (postcode ? ', ' + postcode : '') : reserve, postcode, nummer };
  }

  function klusnummer(k) {
    const jaar = new Date(k.aangemaakt || Date.now()).getFullYear();
    return 'KL-' + jaar + '-' + String(k.id).padStart(4, '0');
  }

  // Waar de app opent: niet ingelogd bij het aanmelden, beheer bij de meldingen, een lid op zijn startscherm.
  window.UPK = window.UPK || {};
  window.UPK.echt = true;
  if (sessie) {
    window.UPK.naam = sessie.naam;
    try { const a = JSON.parse(localStorage.getItem(ADRES) || 'null'); if (a && a.id === sessie.id) window.UPK.adres = a; } catch (e) {}
    window.UPK_START = 'CStart'; // Ronde 4 (08-12-2026): ook het beheer opent op het startscherm van de klant.
  } else {
    window.UPK_START = 'GInlog';
  }
})();
