/**
 * Zapotal lots — lead form backend (Google Apps Script web app).
 * Receives the form from https://escuelalatribu.xyz/terrenos/, saves a row in the "Zapotal — interesados" sheet,
 * e-mails the person the project details (from the owner's Gmail), and notifies the owner.
 * Deploy: Deploy > New deployment > Web app · Execute as: Me · Who has access: Anyone.
 */
const SHEET_ID = '1E_hjV-9xmYaacfctB90ZRwSkF7nVairkBW0fgtGP9VY';
const DAILY_CAP = 40;                                            // max form sends per day (Gmail limit ~100)
const OWNER = Session.getEffectiveUser().getEmail();
const LINKS = {
  deck: 'https://escuelalatribu.xyz/familias/',
  sim: 'https://perezofir83.github.io/tribu-school/',
  plan: 'https://perezofir83.github.io/tribu-school/plano-lotes.pdf',
  maps: 'https://www.google.com/maps/search/?api=1&query=15.68565,-96.576264',
};
const LOTS = [[1, 1275, 370000, 'sí'], [2, 1333, 370000, 'sí'], [3, 1423, 370000, 'sí'], [4, 1358, 370000, 'sí'],
              [5, 1305, 370000, 'amplia'], [6, 1280, 370000, 'amplia'], [7, 1624, 315000, 'no']];

function doPost(e) {
  const p = (e && e.parameter) || {};
  if (p.botcheck) return out_({ ok: true });                       // honeypot
  const name = clean_(p.nombre, 80), email = clean_(p.email, 120), phone = clean_(p.whatsapp, 40);
  const lang = p.lang === 'en' ? 'en' : 'es';
  if (/https?:|www\.|\.(com|net|org|xyz|ru|io|ly)\b|\//i.test(name)) return out_({ ok: false, error: 'invalid' }); // no links in the name
  if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return out_({ ok: false, error: 'invalid' });
  // Abuse limits: one e-mail per address per 6 h, and at most DAILY_CAP sends per day in total.
  const cache = CacheService.getScriptCache(), key = 'e:' + email.toLowerCase();
  if (cache.get(key)) return out_({ ok: true });                   // already sent today: answer OK, send nothing
  const props = PropertiesService.getScriptProperties();
  const day = Utilities.formatDate(new Date(), 'America/Mexico_City', 'yyyy-MM-dd');
  const lock = LockService.getScriptLock(); lock.tryLock(10000);
  try {
    const n = props.getProperty('d:' + day) === null ? 0 : Number(props.getProperty('d:' + day));
    if (n >= DAILY_CAP) return out_({ ok: false, error: 'busy' });
    props.setProperty('d:' + day, String(n + 1));
    cache.put(key, '1', 21600);
    SpreadsheetApp.openById(SHEET_ID).getSheets()[0]
      .appendRow([new Date(), safe_(name), safe_(email), phone ? "'" + phone : '', lang, p.origen || '']);
  } finally { lock.releaseLock(); }
  const m = mail_(lang, name);
  GmailApp.sendEmail(email, m.subject, m.text, { htmlBody: m.html, name: 'La Tribu · Terrenos Zapotal', replyTo: OWNER });
  GmailApp.sendEmail(OWNER, 'Nuevo interesado · terrenos Zapotal: ' + name,
    [name, email, phone, 'Idioma: ' + lang].filter(String).join('\n'),
    { replyTo: email });
  return out_({ ok: true });
}

function doGet() { return out_({ ok: true, service: 'terrenos-leads' }); }

/** Run once from the editor to give the script permission to use Gmail and Sheets. */
function authorize() { SpreadsheetApp.openById(SHEET_ID).getName(); GmailApp.getAliases(); }

function safe_(v) { return /^[=+\-@]/.test(v) ? "'" + v : v; }  // stop formula injection in the sheet
function clean_(v, n) { return String(v || '').replace(/[<>]/g, '').trim().slice(0, n); }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function money_(v) { return '$' + v.toLocaleString('en-US') + ' MXN'; }

function mail_(lang, name) {
  const es = lang === 'es';
  const T = es ? {
    subject: 'Terrenos en Zapotal · La Tribu',
    hi: 'Hola ' + name + ':',
    intro: 'Gracias por tu interés. Aquí está la información de los terrenos en Zapotal, junto al nuevo centro de aprendizaje La Tribu.',
    facts: ['Terrenos de 1,275 a 1,624 m²', 'De $315,000 a $370,000 MXN por terreno (incluye $5,000 de preparación del terreno)',
            'Acceso por camino desde la entrada', 'Seis de los siete terrenos tienen vista al mar',
            'Se venden por orden de llegada: quien aparta primero, elige primero'],
    th: ['Lote', 'Superficie', 'Precio', 'Vista al mar'],
    links: [['La presentación del proyecto', LINKS.deck], ['El terreno en 3D', LINKS.sim], ['El plano con las medidas', LINKS.plan], ['Ubicación en Google Maps', LINKS.maps]],
    seeH: 'Para conocer el proyecto', next: 'Te enviaremos un mensaje por WhatsApp para saber si quieres venir a conocer el terreno. También puedes responder este correo con cualquier pregunta.',
    note: 'Algunos terrenos ya están apartados. Te confirmamos cuáles siguen disponibles cuando nos escribas.',
    bye: 'Un abrazo,<br>La Tribu',
  } : {
    subject: 'Lots in Zapotal · La Tribu',
    hi: 'Hi ' + name + ',',
    intro: 'Thank you for your interest. Here is the information about the lots in Zapotal, next to the new La Tribu learning center.',
    facts: ['Lots from 1,275 to 1,624 m²', '$315,000 to $370,000 MXN per lot (includes $5,000 for land preparation)',
            'Road access from the entrance', 'Six of the seven lots have a sea view',
            'First come, first served: whoever reserves first, chooses first'],
    th: ['Lot', 'Area', 'Price', 'Sea view'],
    links: [['The project presentation', LINKS.deck], ['The land in 3D', LINKS.sim], ['The plan with all measurements', LINKS.plan], ['Location on Google Maps', LINKS.maps]],
    seeH: 'To see the project', next: 'We will send you a WhatsApp message to see if you would like to come and visit the land. You can also reply to this e-mail with any question.',
    note: 'Some lots are already reserved. We will confirm which ones are still available when you write to us.',
    bye: 'Warm regards,<br>La Tribu',
  };
  const view = (v) => es ? v : ({ 'sí': 'yes', 'amplia': 'wide', 'no': 'no' })[v];
  const rows = LOTS.map(l => `<tr><td>${l[0]}</td><td>${l[1].toLocaleString('en-US')} m²</td><td>${money_(l[2])}</td><td>${view(l[3])}</td></tr>`).join('');
  const td = 'style="padding:6px 12px;border-bottom:1px solid #DCD5C8;text-align:left"';
  const html = `<div style="font-family:Georgia,serif;color:#2F3E46;font-size:16px;line-height:1.55;max-width:600px">
<p>${T.hi}</p><p>${T.intro}</p>
<ul>${T.facts.map(f => `<li>${f}</li>`).join('')}</ul>
<table style="border-collapse:collapse;margin:8px 0 16px">${'<tr>' + T.th.map(h => `<th ${td}>${h}</th>`).join('') + '</tr>'}${rows.replace(/<td>/g, `<td ${td}>`)}</table>
<p style="font-size:14px;color:#5C6B70">${T.note}</p>
<p><strong>${T.seeH}</strong></p>
<ul>${T.links.map(l => `<li><a href="${l[1]}" style="color:#9E5740">${l[0]}</a></li>`).join('')}</ul>
<p>${T.next}</p><p>${T.bye}</p></div>`;
  const text = [T.hi, '', T.intro, '', ...T.facts.map(f => '• ' + f), '',
    ...LOTS.map(l => `${T.th[0]} ${l[0]}: ${l[1]} m² · ${money_(l[2])} · ${T.th[3]}: ${view(l[3])}`), '', T.note, '',
    T.seeH + ':', ...T.links.map(l => '• ' + l[0] + ': ' + l[1]), '', T.next].join('\n');
  return { subject: T.subject, html, text };
}
