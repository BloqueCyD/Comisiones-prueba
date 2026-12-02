/* Tablero de Comisiones · lector de convocatorias
 * Funciones puras (sin DOM) para: detectar comisión, tipo de reunión, fecha, hora y expedientes,
 * y para armar el mensaje corto (WhatsApp) de cada reunión. */
(function (root) {
  'use strict';

  var SEP = ' | ';

  /* ---------- Catálogo ---------- */
  var COMISIONES = [
    { id: 'ambiente', nombre: 'Ambiente', alias: ['ambiente'] },
    { id: 'asuntos-constitucionales', nombre: 'Asuntos Constitucionales', alias: ['asuntos constitucionales'] },
    { id: 'asuntos-metropolitanos', nombre: 'Asuntos Metropolitanos y Relaciones Interjurisdiccionales', alias: ['asuntos metropolitanos'] },
    { id: 'comunicacion-social', nombre: 'Comunicación Social, Medios de Comunicación y Tecnologías de la Comunicación', alias: ['comunicacion social'] },
    { id: 'cultura', nombre: 'Cultura', alias: ['cultura'] },
    { id: 'defensa-consumidores', nombre: 'Defensa de Consumidores y Usuarios', alias: ['defensa de consumidores', 'defensa del consumidor'] },
    { id: 'derechos-humanos', nombre: 'Derechos Humanos, Garantías y Antidiscriminación', alias: ['derechos humanos'] },
    { id: 'desarrollo-economico', nombre: 'Desarrollo Económico y Mercosur', alias: ['desarrollo economico'] },
    { id: 'descentralizacion', nombre: 'Descentralización y Participación Ciudadana', alias: ['descentralizacion'] },
    { id: 'discapacidad', nombre: 'Discapacidad', alias: ['discapacidad'] },
    { id: 'educacion', nombre: 'Educación, Ciencia y Tecnología', alias: ['educacion'] },
    { id: 'justicia', nombre: 'Justicia', alias: ['justicia'] },
    { id: 'trabajo', nombre: 'Legislación del Trabajo y Políticas de Empleo', alias: ['legislacion del trabajo'] },
    { id: 'legislacion-general', nombre: 'Legislación General', alias: ['legislacion general'] },
    { id: 'mujeres', nombre: 'Mujeres, Géneros y Diversidades', alias: ['mujeres'] },
    { id: 'ninez', nombre: 'Niñez, Adolescencia y Juventud', alias: ['ninez'] },
    { id: 'obras', nombre: 'Obras y Servicios Públicos', alias: ['obras y servicios'] },
    { id: 'personas-mayores', nombre: 'Personas Mayores', alias: ['personas mayores'] },
    { id: 'planeamiento', nombre: 'Planeamiento Urbano', alias: ['planeamiento'] },
    { id: 'promocion-social', nombre: 'Políticas de Promoción e Integración Social', alias: ['politicas de promocion', 'promocion e integracion social'] },
    { id: 'presupuesto', nombre: 'Presupuesto, Hacienda, Administración Financiera y Política Tributaria', alias: ['presupuesto'] },
    { id: 'espacio-publico', nombre: 'Protección y Uso del Espacio Público', alias: ['proteccion y uso', 'espacio publico'] },
    { id: 'salud', nombre: 'Salud', alias: ['salud'] },
    { id: 'seguridad', nombre: 'Seguridad', alias: ['seguridad'] },
    { id: 'transito', nombre: 'Tránsito y Transporte', alias: ['transito y transporte', 'transito'] },
    { id: 'turismo', nombre: 'Turismo y Deportes', alias: ['turismo y deportes', 'turismo'] },
    { id: 'vivienda', nombre: 'Vivienda', alias: ['vivienda'] },
    { id: 'junta-reglamento', nombre: 'Junta de Interpretación y Reglamento', kind: 'junta', alias: ['interpretacion y reglamento', 'interpretacion'] },
    { id: 'junta-etica', nombre: 'Junta de Ética, Acuerdos y Organismos de Control', kind: 'junta', alias: ['etica', 'organismos de control'] }
  ];
  var COM_BY_ID = {};
  COMISIONES.forEach(function (c) { COM_BY_ID[c.id] = c; });

  var TIPOS_REUNION = ['Diputados', 'Asesores', 'Conjunta'];
  var TIPOS_PROYECTO = ['Ley', 'Declaración', 'Resolución', 'Otro', 'Sin especificar'];

  /* ---------- Utilidades ---------- */
  function norm(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function clean(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function trimSeps(s) { return s.replace(/^[\s|;,:\-–—.]+|[\s|;,\-–—]+$/g, ''); }

  var ACR = {};
  ('CABA GCBA AGC AUSA UBA SBASE IVC ANSES PAMI DNU ONG ONU OEA AFA SUBE AMBA IOMA CONICET INTI INTA SAME EEUU UCEP BAP DGCC PBA AYSA ENARGAS ENRE ARBA AFIP ARCA DGI OSBA SIGEN ACUMAR ABL IGJ CGP CPAU CPIC UTN SA SRL II III IV VI VII VIII IX XI XII ' +
    'COVID VIH SIDA ADN DNI CUIT CUIL GBA APH ECO PYME PYMES TIC TICS ICBC').split(' ').forEach(function (a) { ACR[a] = 1; });

  function smartCase(s, mode) {
    if (!s) return s;
    var letters = s.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, '');
    if (letters.length < 6 || /[a-záéíóúüñ]/.test(s)) return s;
    var low = s.toLowerCase();
    if (mode === 'name') {
      return low.replace(/(^|[\s\-'’.])([a-záéíóúüñ])/g, function (m, a, b) { return a + b.toUpperCase(); });
    }
    var t = low.replace(/(^|[.!?]\s+)([a-záéíóúüñ])/g, function (m, a, b) { return a + b.toUpperCase(); });
    t = t.replace(/[a-záéíóúüñ]{2,}/g, function (w) { return ACR[w.toUpperCase()] ? w.toUpperCase() : w; });
    return t;
  }

  /* ---------- Expedientes ---------- */
  var EXP_SRC = '(^|[^\\w/\\-])(\\d{1,5})\\s?[-–/]\\s?([A-Z]{1,3})\\s?[-–/]\\s?(\\d{4}|\\d{2})(?!\\w)';

  function normExp(s) {
    var m = /(\d{1,5})\s*[-–/]\s*([A-Za-z]{1,3})\s*[-–/]\s*(\d{4}|\d{2})(?!\d)/.exec(String(s || ''));
    if (!m) return null;
    var y = m[3];
    if (y.length === 2) y = '20' + y;
    return parseInt(m[1], 10) + '-' + m[2].toUpperCase() + '-' + y;
  }

  function findExp(text) {
    var re = new RegExp(EXP_SRC, 'g');
    var m = re.exec(text);
    if (!m) return null;
    var start = m.index + m[1].length;
    return { start: start, end: m.index + m[0].length, key: normExp(text.slice(start, m.index + m[0].length)) };
  }

  var PREFIX_OK = /^[\s|•·*\-–—.:)\d]*(?:(?:expedientes?|expte?s?\.?|exp\.?|proyecto|carpeta|punto|item|ítem|tema|orden|n[°ºo]\.?|nro\.?|numero)\s*[:.\-–°º]*\s*)*[\s|•·*\-–—.:)\d]*$/i;

  function itemStart(line) {
    var cells = line.indexOf(SEP) >= 0 ? line.split(SEP) : [line];
    for (var ci = 0; ci < cells.length; ci++) {
      var f = findExp(cells[ci]);
      if (!f || !f.key) continue;
      var prefix = cells[ci].slice(0, f.start);
      if (prefix.length <= 50 && PREFIX_OK.test(prefix)) return { ci: ci, cells: cells, f: f };
    }
    return null;
  }

  function headerMapOf(line) {
    if (line.indexOf(SEP) < 0) return null;
    var cells = line.split(SEP).map(function (c) { return norm(c).trim(); });
    function find(re) { for (var i = 0; i < cells.length; i++) if (re.test(cells[i])) return i; return -1; }
    var exp = find(/^(n[°ºo.]?\s*(de\s*)?)?(expediente|expte|exp|numero|nro)\b/);
    var autor = find(/^autor/);
    var sum = find(/^(sumario|caratula|extracto|asunto|tema|objeto|descripcion|titulo|proyecto)\b/);
    var tipo = find(/^tipo\b/);
    var hits = [exp, autor, sum, tipo].filter(function (i) { return i >= 0; }).length;
    if ((exp >= 0 && hits >= 2) || (autor >= 0 && sum >= 0)) return { n: cells.length, exp: exp, autor: autor, sumario: sum, tipo: tipo };
    return null;
  }

  var TIPO_CELL = /^(proyecto\s+de\s+)?(ley|declaracion|resolucion|comunicacion)\.?$/;

  function normTipo(raw) {
    var n = norm(raw);
    if (!n.trim()) return '';
    if (/\bley\b/.test(n)) return 'Ley';
    if (/declaraci/.test(n)) return 'Declaración';
    if (/resoluci/.test(n)) return 'Resolución';
    if (/comunicaci|\botro\b/.test(n)) return 'Otro';
    return '';
  }

  function inferTipo(sumario) {
    var n = norm(sumario).trim();
    if (!n) return 'Sin especificar';
    if (/^(declara(r|se)?\s+de\s+interes|se\s+declara\s+de\s+interes|expresa(r|se)?\b|manifiesta|reconoce|adhiere|beneplacito|repudio|rechaza|saluda|homenaje|declara\s+su\b)/.test(n)) return 'Declaración';
    if (/^(solicita|solicitase|solicitar|requiere|se\s+solicita|pedido\s+de\s+informes?|dirigirse|insta|recomienda|encomienda|se\s+dirige|informe)/.test(n)) return 'Resolución';
    if (/^(modifica|modificase|incorpora|incorporase|crea|createse|establece|establecese|deroga|derogase|instituye|denomina|impone|autoriza|regula|regimen|declara\s+(patrimonio|ciudadan|personalidad|monumento|bien|area|sitio)|ley\b|programa|sistema|protocolo)/.test(n)) return 'Ley';
    return 'Sin especificar';
  }

  function looksLikeAuthor(s) {
    s = clean(s);
    if (s.length < 3 || s.length > 140) return false;
    var n = norm(s);
    if (/\d/.test(n)) return false;
    if (/^(dip\b|dip\.|diputad|legislad|sra?\.|autor)/.test(n)) return true;
    if (/\b(proyecto|ley|solicita|declara|crea|modifica|establece|articulo|programa|poder ejecutivo|ministerio|gobierno|ciudad)\b/.test(n)) return false;
    var words = s.split(/[\s,;]+/).filter(Boolean);
    if (words.length < 2 || words.length > 12) return false;
    var cap = words.filter(function (w) {
      return /^[A-ZÁÉÍÓÚÑ]/.test(w) || /^(de|del|la|las|los|y|e|da|di|van|von)$/i.test(w);
    }).length;
    return cap / words.length >= 0.8;
  }

  var LABELS = 'autor(?:es|a|as)?(?:\\/a|\\/as)?|autoria|presentado por|firmantes?|sumario|caratula|extracto|asunto|tema|objeto|titulo|descripcion|detalle|tipo(?: de proyecto)?|giro|origen|estado';
  function labelKey(l) {
    if (/^(autor|autoria|presentado|firmante)/.test(l)) return 'autor';
    if (/^(sumario|caratula|extracto|asunto|tema|objeto|titulo|descripcion|detalle)/.test(l)) return 'sumario';
    if (/^tipo/.test(l)) return 'tipo';
    return null;
  }
  function parseLabels(text) {
    var n = norm(text);
    var re = new RegExp('(^|[\\s|;(—–-])(' + LABELS + ')\\s*:\\s*', 'g');
    var marks = [], m;
    while ((m = re.exec(n))) marks.push({ label: m[2], start: m.index + m[1].length, valStart: m.index + m[0].length });
    if (!marks.length) return { labeled: false, head: text };
    var out = { labeled: true, head: text.slice(0, marks[0].start).trim() };
    marks.forEach(function (mk, k) {
      var end = k + 1 < marks.length ? marks[k + 1].start : text.length;
      var val = trimSeps(text.slice(mk.valStart, end));
      var key = labelKey(mk.label);
      if (key && !out[key]) out[key] = val;
    });
    return out;
  }

  var STOP_RE = /^(varios|asuntos varios|sin otro particular|saludo|atentamente|cordialmente|firma)\b/;

  function buildItem(st, blockLines, hm) {
    var cells = st.cells, ci = st.ci, f = st.f;
    var expCell = cells[ci];
    var remainder = trimSeps(expCell.slice(f.end));
    var autor = '', sumario = '', tipoRaw = '';
    var cont = blockLines.map(function (l) { return l.split(SEP).join(' '); }).join(' ');
    var done = false;

    if (cells.length >= 2) {
      if (hm && hm.n === cells.length) {
        if (hm.autor >= 0) autor = cells[hm.autor];
        if (hm.sumario >= 0) sumario = cells[hm.sumario];
        if (hm.tipo >= 0) tipoRaw = cells[hm.tipo];
        if (hm.exp === hm.sumario) sumario = remainder;
        done = !!(autor || sumario);
      } else {
        var rest = [];
        cells.forEach(function (c, idx) {
          var t = clean(idx === ci ? remainder : c);
          if (!t || /^\d{1,3}[.)]?$/.test(t)) return;
          rest.push(t);
        });
        var k = rest.findIndex(function (c) { return TIPO_CELL.test(norm(c).trim()); });
        if (k >= 0) { tipoRaw = rest[k]; rest.splice(k, 1); }
        k = rest.findIndex(function (c) { return looksLikeAuthor(c); });
        if (k >= 0 && rest.length > 1) { autor = rest[k]; rest.splice(k, 1); }
        rest.sort(function (a, b) { return b.length - a.length; });
        sumario = rest[0] || '';
        done = !!sumario;
      }
      if (done && cont) sumario = clean(sumario + ' ' + cont.replace(/^\W+/, ''));
    }

    var all = clean([remainder, cont].join(' '));
    if (!done || (!sumario && !autor)) {
      var pl = parseLabels(all);
      if (pl.labeled) {
        autor = pl.autor || autor;
        sumario = pl.sumario || pl.head || sumario;
        tipoRaw = pl.tipo || tipoRaw;
      } else {
        var txt = all;
        var tm = /^\W*proyecto\s+de\s+(ley|declaraci[oó]n|resoluci[oó]n|comunicaci[oó]n)\b[\s.:\-–—]*/i.exec(txt);
        if (tm) { tipoRaw = tm[1]; txt = txt.slice(tm[0].length); }
        var am = /^[\s\-–—:.,]*((?:Dip\.?|Diputad[oa]s?)\s+)?([A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñ'’.-]+(?:\s+[A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñ'’.-]+){1,5})\s*[-–—.:]\s+(.+)$/.exec(txt);
        if (am && looksLikeAuthor(am[2])) { autor = am[2]; sumario = am[3]; }
        else sumario = txt;
      }
    }

    sumario = trimSeps(clean(String(sumario).split(SEP).join(' ')));
    autor = trimSeps(clean(String(autor).split(SEP).join(' ')));
    autor = autor.replace(/^(dip\.?|diputad[oa]s?)\s+/i, '');
    var tipo = normTipo(tipoRaw), inferido = false;
    if (!tipo) {
      var tm2 = /^\W*proyecto\s+de\s+(ley|declaraci[oó]n|resoluci[oó]n)\b/i.exec(sumario);
      if (tm2) { tipo = normTipo(tm2[1]); sumario = trimSeps(sumario.slice(tm2[0].length)); }
    }
    if (!tipo) { tipo = inferTipo(sumario); inferido = tipo !== 'Sin especificar'; }
    if (sumario.length > 1200) sumario = sumario.slice(0, 1197) + '…';
    return {
      exp: f.key,
      tipo: tipo,
      tipoInferido: inferido || undefined,
      autor: smartCase(autor, 'name'),
      sumario: smartCase(sumario, 'sentence')
    };
  }

  function parseItems(lines) {
    var starts = [], map = null, i;
    for (i = 0; i < lines.length; i++) {
      var hm = headerMapOf(lines[i]);
      if (hm) { map = hm; continue; }
      var st = itemStart(lines[i]);
      if (st) starts.push({ i: i, st: st, map: map });
    }
    var items = [];
    for (var s = 0; s < starts.length; s++) {
      var j = s + 1 < starts.length ? starts[s + 1].i : lines.length;
      var block = lines.slice(starts[s].i + 1, j).filter(function (l) { return !headerMapOf(l); });
      var stop = -1;
      for (var b = 0; b < block.length; b++) { if (STOP_RE.test(norm(block[b]).trim())) { stop = b; break; } }
      if (stop >= 0) block = block.slice(0, stop);
      block = block.slice(0, 25);
      var it = buildItem(starts[s].st, block, starts[s].map);
      if (it) items.push(it);
    }
    var byKey = {}, out = [];
    items.forEach(function (it) {
      var prev = byKey[it.exp];
      if (!prev) { byKey[it.exp] = it; out.push(it); return; }
      if (!prev.autor && it.autor) prev.autor = it.autor;
      if ((it.sumario || '').length > (prev.sumario || '').length) prev.sumario = it.sumario;
      if ((!prev.tipo || prev.tipo === 'Sin especificar') && it.tipo) { prev.tipo = it.tipo; prev.tipoInferido = it.tipoInferido; }
    });
    return { items: out, firstIdx: starts.length ? starts[0].i : -1 };
  }

  /* ---------- Cabecera: comisión, tipo, fecha, hora, lugar ---------- */
  function detectComisiones(lines, fileName) {
    var found = [];
    var text = lines.map(norm);
    var art = '(?:de\\s+(?:la\\s+|las\\s+|los\\s+)?|del\\s+)?';
    COMISIONES.forEach(function (c) {
      var lead = c.kind === 'junta' ? 'junta' : 'comision(?:es)?';
      for (var k = 0; k < c.alias.length; k++) {
        var re = new RegExp('\\b' + lead + '\\s+' + art + esc(c.alias[k]) + '\\b');
        if (text.some(function (t) { return re.test(t); })) { found.push(c.id); return; }
      }
    });
    // "Comisiones de Salud y de Presupuesto": nombres encadenados tras "comisiones"
    text.forEach(function (t) {
      var at = t.indexOf('comisiones');
      if (at < 0) return;
      var tail = t.slice(at);
      COMISIONES.forEach(function (c) {
        if (c.kind === 'junta' || found.indexOf(c.id) >= 0) return;
        for (var k = 0; k < c.alias.length; k++) {
          var re = new RegExp('(?:\\by\\s+|\\be\\s+|,\\s*|;\\s*)' + art + esc(c.alias[k]) + '\\b');
          if (re.test(tail)) { found.push(c.id); return; }
        }
      });
    });
    var via = 'texto';
    if (!found.length && fileName) {
      var fn = norm(fileName).replace(/[_\-.]+/g, ' ');
      COMISIONES.forEach(function (c) {
        if (c.alias.some(function (a) { return new RegExp('\\b' + esc(a) + '\\b').test(fn); })) found.push(c.id);
      });
      if (found.length) via = 'nombre del archivo';
    }
    return { ids: found, via: via };
  }

  function detectTipo(headLines) {
    var t = headLines.map(norm).join(' \n ');
    if (/reuni\w*\s+conjunt|conjunt\w*\s+(de\s+)?(asesor|comision|diputad)|\bconjunta\b/.test(t)) return 'Conjunta';
    var first = headLines.map(norm);
    if (/reuni\w*\s+(de\s+)?(los\s+y\s+las\s+)?asesor|asesores?\s+y\s+asesoras|asesor(es)?\/as|convoc\w*\s+(a\s+)?(los\s+)?asesor/.test(t) ||
      first.some(function (l) { return /^\W*asesores?(\s+y\s+asesoras)?\W*$/.test(l); })) return 'Asesores';
    if (/reuni\w*\s+(ordinaria\s+|extraordinaria\s+)?(de\s+)?(la\s+)?(comision|diputad)|reuni\w*\s+de\s+(los\s+)?diputad|convoca\w*\s+a\s+(los\s+)?(y\s+las\s+)?diputad|diputados\s+y\s+diputadas/.test(t)) return 'Diputados';
    return '';
  }

  var MES = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };
  var DIAS = 'lunes|martes|miercoles|jueves|viernes|sabado|domingo';
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function validDate(y, m, d) {
    var dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  function horaIn(line) {
    var n = norm(line), m;
    function ok(h, mi) { return h >= 0 && h <= 23 && mi >= 0 && mi <= 59 ? pad(h) + ':' + pad(mi) : ''; }
    if ((m = /(?:^|[^\d/.])(\d{1,2}):(\d{2})(?!\d)/.exec(n))) { var r = ok(+m[1], +m[2]); if (r) return r; }
    if ((m = /(?:^|[^\d/.])(\d{1,2})[.,](\d{2})\s*(?:hs|hrs|horas|h)\b/.exec(n))) { var r2 = ok(+m[1], +m[2]); if (r2) return r2; }
    if ((m = /(?:^|[^\d/.])(\d{1,2})\s*(?:hs|hrs|horas)\b/.exec(n))) { var r3 = ok(+m[1], 0); if (r3) return r3; }
    if ((m = /\ba\s+las\s+(\d{1,2})\b/.exec(n))) { var r4 = ok(+m[1], 0); if (r4) return r4; }
    return '';
  }

  function detectFecha(head, defaultYear) {
    var reA = new RegExp('(?:(' + DIAS + ')\\s*,?\\s*(?:dia\\s+)?)?(\\d{1,2})\\s*(?:º|°)?\\s+de\\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(?:\\s+(?:de|del)\\s+(\\d{4}))?', 'g');
    var reB = new RegExp('(?:(' + DIAS + ')\\s*,?\\s*)?(?:^|[^\\d])(\\d{1,2})[/\\-.](\\d{1,2})[/\\-.](\\d{4}|\\d{2})(?!\\d)', 'g');
    var best = null;
    head.forEach(function (line, li) {
      var n = norm(line), m, hasH = !!horaIn(line);
      function consider(y, mo, d, wk, sinAnio) {
        var year = y || defaultYear;
        if (!validDate(year, mo, d)) return;
        var score = (wk ? 3 : 0) + (/reuni|convoc|llevara|cita|invita|fecha|dia/.test(n) ? 2 : 0) + (/^buenos aires/.test(n) ? -3 : 0) + (hasH ? 1 : 0);
        var cand = { fecha: year + '-' + pad(mo) + '-' + pad(d), sinAnio: sinAnio, score: score, order: li };
        if (!best || cand.score > best.score) best = cand;
      }
      reA.lastIndex = 0;
      while ((m = reA.exec(n))) consider(m[4] ? +m[4] : 0, MES[m[3]], +m[2], m[1], !m[4]);
      reB.lastIndex = 0;
      while ((m = reB.exec(n))) { var yy = +m[4]; if (m[4].length === 2) yy += 2000; consider(yy, +m[3], +m[2], m[1], false); }
    });
    return best;
  }

  function detectLugar(head) {
    for (var i = 0; i < head.length; i++) {
      var n = norm(head[i]);
      var m = /\b(salon|sala|aula|auditorio)\s+[^.;,]{2,60}/.exec(n);
      if (m) {
        var s1 = clean(head[i].slice(m.index, m.index + m[0].length));
        var mm = /\b(modalidad\s+\w+|virtual|presencial|mixta|zoom)\b/.exec(n.slice(m.index + m[0].length));
        return s1 + (mm ? ' (' + mm[1] + ')' : '');
      }
      if (/\b(zoom|virtual|presencial|modalidad|plataforma|remota|mixta)\b/.test(n) && n.length < 90) {
        return clean(head[i].replace(/^(lugar|ubicacion)\s*:\s*/i, ''));
      }
    }
    return '';
  }

  var PAGE_RE = /^\s*(p[aá]g(ina)?\.?\s*)?\d+\s*(\/|de)\s*\d+\s*$/i;

  function parseDocument(rawLines, opts) {
    opts = opts || {};
    var defaultYear = opts.defaultYear || new Date().getFullYear();
    var lines = rawLines.map(function (l) {
      return String(l).normalize('NFC').replace(/[ \t]+/g, ' ').replace(/ {2,}/g, ' ').trim();
    }).filter(function (l) { return l && !PAGE_RE.test(l); });

    var pi = parseItems(lines);
    var end = pi.firstIdx >= 0 ? pi.firstIdx : Math.min(lines.length, 40);
    end = Math.max(Math.min(end, 60), Math.min(lines.length, 8));
    var head = lines.slice(0, end);
    var tail = lines.slice(-8);

    var com = detectComisiones(head.concat(tail), opts.fileName);
    var tipo = detectTipo(head);
    var fe = detectFecha(head, defaultYear);
    var hora = '';
    if (fe) {
      var hl = head.filter(function (l) { return horaIn(l); });
      // preferir la línea de la fecha
      for (var i = 0; i < head.length; i++) {
        var nn = norm(head[i]);
        if (fe && horaIn(head[i]) && /reuni|llevara|convoc|hora|hs|dia/.test(nn)) { hora = horaIn(head[i]); break; }
      }
      if (!hora && hl.length) hora = horaIn(hl[0]);
    } else {
      for (var k = 0; k < head.length; k++) { if (horaIn(head[k])) { hora = horaIn(head[k]); break; } }
    }

    var w = [];
    if (!com.ids.length) w.push('No pude identificar la comisión: elegila manualmente.');
    else if (com.via !== 'texto') w.push('La comisión se dedujo del ' + com.via + ': verificala.');
    if (!tipo) w.push('No se detectó si es reunión de diputados, de asesores o conjunta: elegila.');
    if (!fe) w.push('No pude detectar la fecha de la reunión: completala.');
    else if (fe.sinAnio) w.push('La fecha no indica el año; se asumió ' + defaultYear + '.');
    if (!pi.items.length) w.push('No se detectaron expedientes. Podés cargarlos a mano con «Agregar proyecto».');
    var sinAutor = pi.items.filter(function (x) { return !x.autor; }).length;
    var sinSum = pi.items.filter(function (x) { return !x.sumario; }).length;
    var inf = pi.items.filter(function (x) { return x.tipoInferido; }).length;
    if (sinAutor) w.push(sinAutor + ' proyecto(s) sin autor detectado.');
    if (sinSum) w.push(sinSum + ' proyecto(s) sin sumario detectado.');
    if (inf) w.push('En ' + inf + ' proyecto(s) el tipo (ley/declaración/resolución) se dedujo del sumario: revisalo.');

    return {
      comisiones: com.ids,
      tipo: tipo || '',
      fecha: fe ? fe.fecha : '',
      hora: hora,
      lugar: detectLugar(head),
      items: pi.items,
      warnings: w,
      texto: lines.join('\n')
    };
  }

  /* ---------- Extracción de texto ---------- */
  function itemsToLines(items) {
    var its = [];
    items.forEach(function (i) {
      if (i.str === undefined || !i.transform) return;
      if (i.str.trim() === '') return; // los ítems de solo espacios tapan los huecos entre columnas
      its.push({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width || 0, h: Math.abs(i.height) || Math.abs(i.transform[3]) || 10 });
    });
    its.sort(function (a, b) { return b.y - a.y; });
    var rows = [];
    its.forEach(function (it) {
      var last = rows[rows.length - 1];
      if (last && Math.abs(last.y - it.y) <= Math.max(2.5, last.h * 0.45)) last.items.push(it);
      else rows.push({ y: it.y, h: it.h, items: [it] });
    });
    return rows.map(function (r) {
      r.items.sort(function (a, b) { return a.x - b.x; });
      var s = '', prevEnd = null;
      r.items.forEach(function (it) {
        if (prevEnd !== null) {
          var gap = it.x - prevEnd;
          if (gap > Math.max(12, r.h * 1.7)) s += SEP;
          else if (gap > r.h * 0.12 && !/\s$/.test(s) && !/^\s/.test(it.s)) s += ' ';
        }
        s += it.s;
        prevEnd = it.x + it.w;
      });
      return s.replace(/\s+/g, ' ').replace(/(?: ?\| ?){2,}/g, ' | ').replace(/^ ?\| ?| ?\| ?$/g, '').trim();
    }).filter(function (l) { return l.length; });
  }

  function docxXmlToLines(xml, DP) {
    var doc = new DP().parseFromString(xml, 'application/xml');
    var out = [];
    function kids(n) { return Array.prototype.slice.call(n.childNodes || []); }
    function isEl(n) { return n.nodeType === 1; }
    function paraText(p, boxes) {
      var s = '';
      (function rec(n) {
        kids(n).forEach(function (c) {
          if (!isEl(c)) return;
          var ln = c.localName;
          if (ln === 'Fallback' || ln === 'pPr' || ln === 'rPr' || ln === 'instrText') return;
          if (ln === 'txbxContent') { boxes.push(c); return; }
          if (ln === 't') s += c.textContent;
          else if (ln === 'tab' || ln === 'br' || ln === 'cr') s += ' ';
          else if (ln === 'noBreakHyphen') s += '-';
          else rec(c);
        });
      })(p);
      return s.replace(/\s+/g, ' ').trim();
    }
    function walk(n, sink) {
      kids(n).forEach(function (c) {
        if (!isEl(c)) return;
        var ln = c.localName;
        if (ln === 'Fallback') return;
        if (ln === 'p') {
          var boxes = [];
          var t = paraText(c, boxes);
          if (t) sink.push(t);
          boxes.forEach(function (b) { walk(b, sink); });
        } else if (ln === 'tbl') tbl(c, sink);
        else walk(c, sink);
      });
    }
    function tbl(t, sink) {
      kids(t).forEach(function (tr) {
        if (!isEl(tr) || tr.localName !== 'tr') return;
        var cells = [];
        kids(tr).forEach(function (tc) {
          if (!isEl(tc) || tc.localName !== 'tc') return;
          var inner = [];
          walk(tc, inner);
          cells.push(inner.join(' ').replace(/\s+/g, ' ').trim());
        });
        while (cells.length && !cells[cells.length - 1]) cells.pop();
        if (cells.length) sink.push(cells.join(SEP));
      });
    }
    walk(doc.documentElement, out);
    return out;
  }

  /* ---------- Mensaje corto para WhatsApp ---------- */
  function comLabel(id) {
    var c = COM_BY_ID[id];
    if (!c) return id;
    return c.kind === 'junta' ? c.nombre : 'Comisión de ' + c.nombre;
  }
  function cap1(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function fmtFecha(iso, long) {
    if (!iso) return 'Sin fecha';
    var d = new Date(iso + 'T12:00:00');
    if (isNaN(d)) return iso;
    var o = long ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } : { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' };
    return cap1(d.toLocaleDateString('es-AR', o).replace(/\./g, ''));
  }
  function tipoReunionLabel(t) {
    return t === 'Diputados' ? 'Reunión de *Diputados/as*' : t === 'Asesores' ? 'Reunión de *Asesores/as*' : 'Reunión *conjunta*';
  }
  var CL_EMOJI = { acompanar: '🟢 Acompañar', no_acompanar: '🔴 No acompañar', intervencion: '🟠 Requiere intervención', pendiente: '' };
  function cut(s, n) { s = clean(s); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; }
  var NUMS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];

  function buildMensaje(m, getInfo) {
    var coms = (m.comisiones || []).map(comLabel);
    var L = [];
    L.push('📋 *' + (coms.length ? coms.join(' + ') : 'Comisión sin asignar').toUpperCase() + '*');
    L.push('🗓 ' + fmtFecha(m.fecha, true) + (m.hora ? ' · ' + m.hora + ' hs' : ''));
    L.push('👥 ' + tipoReunionLabel(m.tipo) + (m.lugar ? ' · ' + cut(m.lugar, 70) : ''));
    var items = m.items || [];
    L.push('');
    L.push(items.length ? '📌 *Temario (' + items.length + ' proyecto' + (items.length === 1 ? '' : 's') + ')*' : '📌 Sin proyectos en el temario');
    var counts = { acompanar: 0, no_acompanar: 0, intervencion: 0, pendiente: 0 };
    items.forEach(function (it, i) {
      var info = (getInfo && getInfo(it.exp)) || { clasif: 'pendiente' };
      counts[info.clasif] = (counts[info.clasif] || 0) + 1;
      var head = (NUMS[i] || (i + 1) + ')') + ' *' + it.exp + '* · ' + (it.tipo || 'Sin especificar');
      L.push('');
      L.push(head);
      if (it.autor) L.push('   Autor/a: ' + cut(it.autor, 70));
      if (it.sumario) L.push('   ' + cut(it.sumario, 150));
      var flags = [];
      if (CL_EMOJI[info.clasif]) flags.push(CL_EMOJI[info.clasif]);
      if (info.controversia) flags.push('⚠️ controversia');
      if (info.larreta) flags.push('Larreta');
      if (flags.length) L.push('   ' + flags.join(' · '));
    });
    var analizados = counts.acompanar + counts.no_acompanar + counts.intervencion;
    if (analizados) {
      L.push('');
      L.push('Definiciones: 🟢 ' + counts.acompanar + ' · 🟠 ' + counts.intervencion + ' · 🔴 ' + counts.no_acompanar + (counts.pendiente ? ' · ⚪ ' + counts.pendiente + ' sin definir' : ''));
    }
    return L.join('\n');
  }

  function fileNameFor(m) {
    var first = (m.comisiones || [])[0] || 'reunion';
    return 'reunion_' + first + ((m.comisiones || []).length > 1 ? '+' + (m.comisiones.length - 1) : '') + '_' + (m.fecha || 'sin-fecha') + '_' + norm(m.tipo || 'tipo') + '.txt';
  }

  function meetingId(m) {
    var base = [(m.comisiones || []).slice().sort().join('+'), m.fecha, m.tipo, m.hora || ''].join('|');
    var h = 5381;
    for (var i = 0; i < base.length; i++) h = ((h * 33) ^ base.charCodeAt(i)) >>> 0;
    return 'r-' + (m.fecha || 'sf') + '-' + h.toString(36);
  }

  var api = {
    SEP: SEP, COMISIONES: COMISIONES, COM_BY_ID: COM_BY_ID, TIPOS_REUNION: TIPOS_REUNION, TIPOS_PROYECTO: TIPOS_PROYECTO,
    norm: norm, normExp: normExp, parseDocument: parseDocument, itemsToLines: itemsToLines, docxXmlToLines: docxXmlToLines,
    buildMensaje: buildMensaje, fileNameFor: fileNameFor, meetingId: meetingId, comLabel: comLabel, fmtFecha: fmtFecha,
    smartCase: smartCase, inferTipo: inferTipo, horaIn: horaIn
  };
  root.TCParser = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

/* Tablero de Comisiones · interfaz */
(function () {
  'use strict';
  var P = window.TCParser;
  var COMS = P.COMISIONES;

  /* ============ Utilidades de DOM ============ */
  var PROPS = { value: 1, checked: 1, disabled: 1, type: 1, placeholder: 1, rows: 1, min: 1, max: 1, multiple: 1, accept: 1, selected: 1, hidden: 1, open: 1, id: 1, name: 1, title: 1, readOnly: 1, spellcheck: 1 };
  function safeUrl(u) { return typeof u === 'string' && /^https:\/\//i.test(u) ? u : null; }
  function h(tag, props) {
    var el = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'href') { var u = safeUrl(v); if (u) { el.setAttribute('href', u); el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer'); } }
      else if (PROPS[k]) { try { el[k] = v; } catch (e) { el.setAttribute(k, v); } }
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, kid) {
    if (kid == null || kid === false) return;
    if (Array.isArray(kid)) { kid.forEach(function (k) { add(el, k); }); return; }
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  function $(s, r) { return (r || document).querySelector(s); }
  var toastTimer;
  function toast(msg) {
    var t = $('#toast'); t.textContent = msg;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.textContent = ''; }, 4200);
  }
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  var lsGet = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var lsSet = function (k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };

  /* ============ Definición del proyecto ============ */
  var CL = {
    acompanar: { label: 'Acompañar', short: 'Acompañar', icon: '✓', cls: 'ok' },
    no_acompanar: { label: 'No acompañar', short: 'No acompañar', icon: '✕', cls: 'bad' },
    intervencion: { label: 'Requiere intervención', short: 'Requiere intervención', icon: '!', cls: 'warn' },
    pendiente: { label: 'Sin definir', short: 'Sin definir', icon: '…', cls: 'idle' }
  };
  function clChip(key) {
    var c = CL[key] || CL.pendiente;
    return h('span', { class: 'chip ' + c.cls, title: c.label }, h('span', { 'aria-hidden': 'true' }, c.icon), c.short);
  }

  /* ============ Almacenamiento (solo en este navegador) ============ */
  var state = { view: 'inicio', mode: 'reuniones', tipo: 'all', clasif: 'all', q: '', drafts: [], collapsed: {}, allCollapsed: false, auto: lsGet('tc_auto') === '1' };
  var store = { reuniones: new Map(), notas: new Map(), canWrite: true, saveFailed: false, lastBackup: lsGet('tc_backup') || '' };
  var renderQueued = false;
  function changed() { idxCache = null; scheduleRender(); }
  function scheduleRender() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(function () { renderQueued = false; render(true); });
  }

  function slimMeetings() {
    var out = [];
    store.reuniones.forEach(function (m) { var c = JSON.parse(JSON.stringify(m)); delete c.texto; out.push(c); });
    return out;
  }
  function persist() {
    var ok = lsSet('tc_reuniones_v1', JSON.stringify(slimMeetings())) &&
      lsSet('tc_notas_v1', JSON.stringify(Array.from(store.notas.entries())));
    store.saveFailed = !ok;
    if (!ok) toast('No se pudo guardar en este navegador (¿modo privado o sin espacio?). Descargá una copia de seguridad ahora.');
    return ok;
  }
  function loadLocal() {
    try { JSON.parse(lsGet('tc_reuniones_v1') || '[]').forEach(function (m) { store.reuniones.set(m.id, m); }); } catch (e) { /* vacío */ }
    try { JSON.parse(lsGet('tc_notas_v1') || '[]').forEach(function (p) { store.notas.set(p[0], p[1]); }); } catch (e) { /* vacío */ }
  }
  store.init = async function () {
    loadLocal(); idxCache = null;
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { /* opcional */ }
  };
  store.saveMeeting = async function (m, oldId) {
    var doc = JSON.parse(JSON.stringify(m));
    store.reuniones.set(doc.id, doc);
    if (oldId && oldId !== doc.id) store.reuniones.delete(oldId);
    persist(); changed();
  };
  store.deleteMeeting = async function (id) { store.reuniones.delete(id); persist(); changed(); };
  store.saveNota = async function (exp, nota) {
    if (!nota) store.notas.delete(exp); else store.notas.set(exp, nota);
    persist(); changed();
  };
  store.exportJson = function () {
    var notas = {};
    store.notas.forEach(function (v, k) { notas[k] = v; });
    return JSON.stringify({ app: 'tablero-comisiones', version: 1, exportado: new Date().toISOString(), reuniones: slimMeetings(), notas: notas }, null, 1);
  };
  store.importJson = function (text) {
    var o = JSON.parse(text);
    if (!o || o.app !== 'tablero-comisiones' || !Array.isArray(o.reuniones)) throw new Error('El archivo no es una copia de seguridad de este tablero.');
    var nm = 0, nn = 0;
    o.reuniones.forEach(function (m) { if (m && m.id && Array.isArray(m.items)) { store.reuniones.set(m.id, m); nm++; } });
    Object.keys(o.notas || {}).forEach(function (k) { if (/^\d+-[A-Z]{1,3}-\d{4}$/.test(k)) { store.notas.set(k, o.notas[k]); nn++; } });
    persist(); changed();
    return { reuniones: nm, notas: nn };
  };
  function saveError() { toast('No se pudo guardar. Probá de nuevo.'); }

  /* ============ Índices derivados ============ */
  var idxCache = null;
  function getIndex() {
    if (idxCache && idxCache.src === store.reuniones) return idxCache.map;
    var map = new Map();
    var ms = Array.from(store.reuniones.values()).sort(byFechaDesc);
    ms.forEach(function (m) {
      (m.items || []).forEach(function (it) {
        if (!it.exp) return;
        var p = map.get(it.exp);
        if (!p) { p = { exp: it.exp, tipo: '', autor: '', sumario: '', apariciones: [] }; map.set(it.exp, p); }
        if (!p.tipo || p.tipo === 'Sin especificar') p.tipo = it.tipo || p.tipo;
        if (!p.autor) p.autor = it.autor || '';
        if ((it.sumario || '').length > p.sumario.length) p.sumario = it.sumario;
        p.apariciones.push({ mid: m.id, fecha: m.fecha, hora: m.hora, tipo: m.tipo, comisiones: m.comisiones || [] });
      });
    });
    idxCache = { src: store.reuniones, map: map };
    return map;
  }
  function byFechaDesc(a, b) { return (b.fecha || '').localeCompare(a.fecha || '') || (b.hora || '').localeCompare(a.hora || ''); }
  function infoOf(exp) {
    var n = store.notas.get(exp) || null;
    var key = n && n.definicion && CL[n.definicion] ? n.definicion : 'pendiente';
    return { key: key, clasif: key, nota: n, tieneFicha: !!(n && (n.resumen || n.observaciones)) };
  }
  function comCounts() {
    var c = {};
    store.reuniones.forEach(function (m) { (m.comisiones || []).forEach(function (id) { c[id] = (c[id] || 0) + 1; }); });
    return c;
  }

  /* ============ Navegación ============ */
  function setView(id) {
    state.view = id; state.tipo = 'all'; state.clasif = 'all';
    state.q = ''; $('#q').value = '';
    try { location.hash = id; } catch (e) { /* sin hash */ }
    render();
    window.scrollTo(0, 0);
  }
  function viewFromHash() {
    var id = (location.hash || '').replace('#', '');
    return (id && P.COM_BY_ID[id]) ? id : 'inicio';
  }
  window.addEventListener('hashchange', function () {
    var v = viewFromHash();
    if (v !== state.view) { state.view = v; state.tipo = 'all'; state.clasif = 'all'; render(); }
  });

  function renderNav() {
    var nav = $('#nav'), counts = comCounts();
    nav.replaceChildren();
    function btn(id, label, count) {
      return h('button', { class: 'navbtn', type: 'button', 'aria-current': state.view === id ? 'page' : null, onclick: function () { setView(id); } },
        h('span', null, label), count != null ? h('span', { class: 'count' + (count ? ' has' : ''), 'aria-label': count + ' reuniones' }, String(count)) : null);
    }
    nav.append(btn('inicio', 'Inicio y carga', null));
    nav.append(h('div', { class: 'navgroup' }, 'Comisiones'));
    COMS.filter(function (c) { return c.kind !== 'junta'; }).forEach(function (c) { nav.append(btn(c.id, c.nombre, counts[c.id] || 0)); });
    nav.append(h('div', { class: 'navgroup' }, 'Juntas'));
    COMS.filter(function (c) { return c.kind === 'junta'; }).forEach(function (c) { nav.append(btn(c.id, c.nombre, counts[c.id] || 0)); });

    var sel = $('#navSelect');
    if (!sel.dataset.built) {
      sel.append(h('option', { value: 'inicio' }, 'Inicio y carga'));
      var g1 = h('optgroup', { label: 'Comisiones' }), g2 = h('optgroup', { label: 'Juntas' });
      COMS.forEach(function (c) { (c.kind === 'junta' ? g2 : g1).append(h('option', { value: c.id }, c.nombre)); });
      sel.append(g1, g2); sel.dataset.built = '1';
      sel.addEventListener('change', function () { setView(sel.value); });
    }
    sel.value = state.view;
  }

  function renderStatus() {
    var s = $('#status');
    if (store.saveFailed) { s.className = 'status warn'; s.textContent = 'No se pudo guardar'; return; }
    s.className = 'status ok'; s.textContent = 'Guardado en este navegador';
    s.title = 'Los datos viven solo en este navegador. Descargá una copia de seguridad desde Inicio.';
  }

  function render(soft) {
    var a = document.activeElement;
    var main = $('#main');
    if (soft && a && main.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'file' && a.type !== 'checkbox') {
      // no pisar lo que la persona está escribiendo
      a.addEventListener('blur', function once() { a.removeEventListener('blur', once); scheduleRender(); });
      renderStatus(); renderNav();
      return;
    }
    renderNav(); renderStatus();
    main.replaceChildren();
    if (state.q.trim().length >= 2) main.append(viewSearch());
    else if (state.view === 'inicio') main.append(viewHome());
    else main.append(viewComision(state.view));
  }

  /* ============ Mensajes y descargas ============ */
  function msgFor(m) {
    return P.buildMensaje(m, function (exp) { return { clasif: infoOf(exp).key }; });
  }
  function openText(title, text) {
    var ta = h('textarea', { class: 'big', readOnly: true, rows: 14, 'aria-label': title }); ta.value = text;
    var close = openModal(h('div', { class: 'panel' },
      h('div', { class: 'panel-head' }, h('h2', null, title), h('button', { class: 'btn small', type: 'button', onclick: function () { close(); } }, 'Cerrar')),
      h('p', { class: 'note' }, 'Seleccioná el texto y copialo, o usá el botón.'),
      ta,
      h('div', { class: 'mact' }, h('button', { class: 'btn primary', type: 'button', onclick: function () { copyText(text, ta); } }, 'Copiar'))), true);
    ta.focus(); ta.select();
  }
  async function copyText(text, ta) {
    try { await navigator.clipboard.writeText(text); toast('Copiado al portapapeles.'); return; } catch (e) { /* alternativa */ }
    try { if (ta) { ta.focus(); ta.select(); if (document.execCommand('copy')) { toast('Copiado al portapapeles.'); return; } } } catch (e) { /* nada */ }
    if (!ta) openText('Texto para copiar', text); else toast('No pude copiar solo: el texto quedó seleccionado, copialo con Ctrl+C.');
  }
  function saveFile(name, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name; a.style.display = 'none';
    document.body.append(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function downloadMensaje(m) {
    var text = msgFor(m), name = P.fileNameFor(m);
    try { saveFile(name, text); toast('Descargando ' + name); }
    catch (e) { openText('Mensaje de la reunión', text); }
  }
  function downloadBackup() {
    saveFile('tablero-comisiones_copia_' + todayISO() + '.json', store.exportJson(), 'application/json');
    store.lastBackup = new Date().toISOString(); lsSet('tc_backup', store.lastBackup);
    toast('Copia de seguridad descargada.'); changed();
  }

  /* ============ Modal ============ */
  var lastFocus = null, closeCurrent = null;
  function openModal(panel, center) {
    if (closeCurrent) closeCurrent();
    lastFocus = document.activeElement;
    var root = $('#modal-root');
    var bd = h('div', { class: 'backdrop' + (center ? ' center' : ''), onclick: function (ev) { if (ev.target === bd) close(); } }, panel);
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.tabIndex = -1;
    var heading = panel.querySelector('h2'); if (heading) { heading.id = 'dlg-title'; panel.setAttribute('aria-labelledby', 'dlg-title'); }
    function onKey(ev) { if (ev.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);
    function close() {
      document.removeEventListener('keydown', onKey);
      bd.remove(); closeCurrent = null;
      if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) { /* nada */ }
    }
    closeCurrent = close;
    root.replaceChildren(bd);
    panel.focus();
    return close;
  }
  function confirmBox(title, text, okLabel, onOk) {
    var close = openModal(h('div', { class: 'panel' },
      h('h2', null, title), h('p', null, text),
      h('div', { class: 'mact' },
        h('button', { class: 'btn danger', type: 'button', onclick: async function () { close(); await onOk(); } }, okLabel),
        h('button', { class: 'btn', type: 'button', onclick: function () { close(); } }, 'Cancelar'))), true);
  }

  /* ============ Piezas de vista ============ */
  function comChips(ids, exceptId) {
    return (ids || []).map(function (id) {
      var c = P.COM_BY_ID[id]; if (!c) return null;
      return h('button', { class: 'badge com', type: 'button', title: 'Ir a ' + P.comLabel(id), onclick: function () { setView(id); } }, c.nombre.length > 40 ? c.nombre.slice(0, 38) + '…' : c.nombre);
    });
  }
  function tipoBadge(t) { return h('span', { class: 'badge ' + t }, t === 'Conjunta' ? 'Reunión conjunta' : 'Reunión de ' + t); }

  function itemRow(it) {
    var info = infoOf(it.exp), n = info.nota || {};
    var sum = h('p', { class: 'sumario clamp' }, it.sumario || 'Sin sumario detectado');
    var more = null;
    if ((it.sumario || '').length > 220) {
      more = h('button', { class: 'link', type: 'button', onclick: function () {
        var open = sum.classList.toggle('clamp'); more.textContent = open ? 'Ver completo' : 'Ver menos';
      } }, 'Ver completo');
    }
    return h('div', { class: 'item' },
      h('div', { class: 'item-top' },
        h('span', { class: 'exp' }, it.exp),
        h('span', { class: 'badge tp', title: it.tipoInferido ? 'Tipo deducido del sumario' : null }, (it.tipo || 'Sin especificar') + (it.tipoInferido ? ' (deducido)' : '')),
        clChip(info.key),
        info.tieneFicha ? h('span', { class: 'chip idle', title: 'Tiene resumen u observaciones' }, '📝 Con ficha') : null),
      it.autor ? h('div', { class: 'autor' }, 'Autor/a: ', it.autor) : null,
      sum, more,
      n.resumen ? h('p', { class: 'fichanote' }, h('b', null, 'Resumen: '), n.resumen.length > 200 ? n.resumen.slice(0, 197) + '…' : n.resumen) : null,
      h('div', null, h('button', { class: 'link', type: 'button', onclick: function () { openDrawer(it.exp); } }, info.tieneFicha || info.key !== 'pendiente' ? 'Editar ficha →' : 'Completar ficha (resumen, observaciones, definición) →')));
  }

  function meetingCard(m, filterFn) {
    var items = (m.items || []).filter(function (it) { return !filterFn || filterFn(it); });
    var collapsed = state.collapsed[m.id] != null ? state.collapsed[m.id] : state.allCollapsed;
    var body = h('div', { class: 'mitems' }, items.length ? items.map(function (it) { return itemRow(it); }) : h('div', { class: 'item note' }, 'No hay proyectos que coincidan con el filtro.'));
    body.hidden = collapsed;
    var tog = h('button', { class: 'btn small', type: 'button', 'aria-expanded': String(!collapsed), onclick: function () {
      collapsed = !collapsed; state.collapsed[m.id] = collapsed; body.hidden = collapsed;
      tog.setAttribute('aria-expanded', String(!collapsed)); tog.textContent = collapsed ? 'Ver proyectos (' + (m.items || []).length + ')' : 'Ocultar proyectos';
    } }, collapsed ? 'Ver proyectos (' + (m.items || []).length + ')' : 'Ocultar proyectos');
    return h('article', { class: 'meeting t-' + m.tipo },
      h('div', { class: 'mhead' },
        h('div', { class: 'mdate' }, P.fmtFecha(m.fecha, true), m.hora ? ' · ' + m.hora + ' hs' : ''),
        h('div', { class: 'mmeta' }, tipoBadge(m.tipo), m.lugar ? h('span', null, '📍 ' + m.lugar) : null,
          h('span', null, (m.items || []).length + ' proyecto' + ((m.items || []).length === 1 ? '' : 's')),
          (m.comisiones || []).length > 1 ? [h('span', null, '· Con:'), comChips(m.comisiones)] : null),
        h('div', { class: 'mact' },
          h('button', { class: 'btn small primary', type: 'button', onclick: function () { downloadMensaje(m); } }, '⬇ Descargar .txt (WhatsApp)'),
          h('button', { class: 'btn small', type: 'button', onclick: function () { copyText(msgFor(m)); } }, 'Copiar mensaje'),
          tog,
          store.canWrite ? h('button', { class: 'btn small', type: 'button', onclick: function () { editMeeting(m); } }, 'Editar') : null,
          store.canWrite ? h('button', { class: 'btn small danger', type: 'button', onclick: function () {
            confirmBox('¿Eliminar esta reunión?', P.fmtFecha(m.fecha, true) + ' · ' + m.tipo + '. Se borran la reunión y sus proyectos cargados (las fichas de cada expediente se conservan).', 'Eliminar', async function () {
              try { await store.deleteMeeting(m.id); toast('Reunión eliminada.'); } catch (e) { saveError(e); }
            });
          } }, 'Eliminar') : null)),
      body);
  }

  function seg(label, options, current, onPick) {
    return h('div', { class: 'seg', role: 'group', 'aria-label': label },
      options.map(function (o) { return h('button', { type: 'button', 'aria-pressed': String(current === o[0]), onclick: function () { onPick(o[0]); } }, o[1]); }));
  }

  /* ============ Vista de comisión ============ */
  function viewComision(cid) {
    var c = P.COM_BY_ID[cid], idx = getIndex();
    var all = Array.from(store.reuniones.values()).filter(function (m) { return (m.comisiones || []).indexOf(cid) >= 0; }).sort(byFechaDesc);
    var projs = Array.from(idx.values()).filter(function (p) { return p.apariciones.some(function (a) { return a.comisiones.indexOf(cid) >= 0; }); });
    var root = h('div', { class: 'view' });
    root.append(h('div', { class: 'hero' }, h('h1', null, c.nombre),
      h('p', { class: 'lede' }, (c.kind === 'junta' ? 'Junta' : 'Comisión') + ' · ' + all.length + ' reunión' + (all.length === 1 ? '' : 'es') + ' cargada' + (all.length === 1 ? '' : 's') + ' · ' + projs.length + ' proyecto' + (projs.length === 1 ? '' : 's') + ' en el historial')));

    var clFilter = function (it) { return state.clasif === 'all' || infoOf(it.exp).key === state.clasif; };
    var tb = h('div', { class: 'toolbar' },
      seg('Vista', [['reuniones', 'Por reunión'], ['proyectos', 'Historial de proyectos']], state.mode, function (v) { state.mode = v; render(); }),
      seg('Tipo de reunión', [['all', 'Todas'], ['Diputados', 'Diputados'], ['Asesores', 'Asesores'], ['Conjunta', 'Conjuntas']], state.tipo, function (v) { state.tipo = v; render(); }),
      h('label', { class: 'check' }, 'Definición:',
        (function () {
          var s = h('select', { 'aria-label': 'Filtrar por definición', onchange: function () { state.clasif = s.value; render(); } },
            [['all', 'Todas']].concat(Object.keys(CL).map(function (k) { return [k, CL[k].label]; })).map(function (o) { return h('option', { value: o[0], selected: state.clasif === o[0] }, o[1]); }));
          return s;
        })()),
      state.mode === 'reuniones' && all.length ? h('button', { class: 'btn small', type: 'button', onclick: function () { state.allCollapsed = !state.allCollapsed; state.collapsed = {}; render(); } }, state.allCollapsed ? 'Expandir todo' : 'Contraer todo') : null);
    root.append(tb);

    if (!all.length) {
      root.append(h('div', { class: 'empty' }, 'Todavía no hay convocatorias cargadas para esta ' + (c.kind === 'junta' ? 'junta' : 'comisión') + '. ',
        h('button', { class: 'link', type: 'button', onclick: function () { setView('inicio'); } }, 'Cargar documentos')));
      return root;
    }

    if (state.mode === 'reuniones') {
      var any = false;
      [['Diputados', 'Reuniones de diputados'], ['Asesores', 'Reuniones de asesores'], ['Conjunta', 'Reuniones conjuntas']].forEach(function (sec) {
        if (state.tipo !== 'all' && state.tipo !== sec[0]) return;
        var ms = all.filter(function (m) { return m.tipo === sec[0] && (state.clasif === 'all' || (m.items || []).some(clFilter)); });
        var total = all.filter(function (m) { return m.tipo === sec[0]; }).length;
        if (!ms.length && total === 0 && state.tipo === 'all') return;
        any = true;
        var s = h('section', { class: 'tsec' }, h('h2', null, sec[1], h('span', { class: 'n' }, ms.length + ' reunión' + (ms.length === 1 ? '' : 'es'))));
        if (!ms.length) s.append(h('div', { class: 'empty' }, 'Nada para mostrar con los filtros actuales.'));
        ms.forEach(function (m) { s.append(meetingCard(m, state.clasif === 'all' ? null : clFilter)); });
        root.append(s);
      });
      if (!any) root.append(h('div', { class: 'empty' }, 'No hay reuniones con los filtros actuales.'));
    } else {
      var list = projs.filter(function (p) {
        var apps = p.apariciones.filter(function (a) { return a.comisiones.indexOf(cid) >= 0; });
        if (state.tipo !== 'all' && !apps.some(function (a) { return a.tipo === state.tipo; })) return false;
        return state.clasif === 'all' || infoOf(p.exp).key === state.clasif;
      }).sort(function (a, b) { return (b.apariciones[0].fecha || '').localeCompare(a.apariciones[0].fecha || ''); });
      var s2 = h('section', { class: 'tsec' }, h('h2', null, 'Historial de proyectos', h('span', { class: 'n' }, list.length + ' expediente' + (list.length === 1 ? '' : 's'))));
      if (!list.length) s2.append(h('div', { class: 'empty' }, 'No hay proyectos con los filtros actuales.'));
      list.forEach(function (p) {
        var apps = p.apariciones.filter(function (a) { return a.comisiones.indexOf(cid) >= 0 && (state.tipo === 'all' || a.tipo === state.tipo); });
        var card = h('article', { class: 'card' }, itemRow(p),
          h('div', { class: 'item' }, h('div', { class: 'note' }, 'Tratado en ' + apps.length + ' reunión' + (apps.length === 1 ? '' : 'es') + ':'),
            h('div', { class: 'timeline' }, apps.map(function (a) { return h('span', { class: 'badge ' + a.tipo, title: 'Reunión de ' + a.tipo }, P.fmtFecha(a.fecha) + ' · ' + a.tipo); }))));
        card.firstChild.style.padding = '0 0 8px';
        s2.append(card);
      });
      root.append(s2);
    }
    return root;
  }

  /* ============ Búsqueda global ============ */
  function viewSearch() {
    var q = P.norm(state.q.trim()), idx = getIndex();
    var res = Array.from(idx.values()).filter(function (p) {
      var n = store.notas.get(p.exp) || {};
      return P.norm(p.exp + ' ' + p.autor + ' ' + p.sumario + ' ' + (n.resumen || '') + ' ' + (n.observaciones || '')).indexOf(q) >= 0;
    }).sort(function (a, b) { return (b.apariciones[0].fecha || '').localeCompare(a.apariciones[0].fecha || ''); });
    var root = h('div', { class: 'view' }, h('div', { class: 'hero' }, h('h1', null, 'Resultados de búsqueda'),
      h('p', { class: 'lede' }, res.length + ' proyecto' + (res.length === 1 ? '' : 's') + ' para «' + state.q.trim() + '»')));
    var s = h('section', { class: 'tsec' });
    if (!res.length) s.append(h('div', { class: 'empty' }, 'No encontré coincidencias en lo cargado.'));
    res.slice(0, 100).forEach(function (p) {
      var coms = []; p.apariciones.forEach(function (a) { a.comisiones.forEach(function (id) { if (coms.indexOf(id) < 0) coms.push(id); }); });
      s.append(h('article', { class: 'card' }, itemRow(p),
        h('div', { class: 'mmeta' }, 'Comisiones:', comChips(coms), '· Última vez: ' + P.fmtFecha(p.apariciones[0].fecha) + ' (' + p.apariciones[0].tipo + ')')));
    });
    root.append(s);
    return root;
  }

  /* ============ Inicio ============ */
  function viewHome() {
    var idx = getIndex(), root = h('div', { class: 'view' });
    root.append(h('div', { class: 'hero' }, h('h1', null, 'Convocatorias de comisiones'),
      h('p', { class: 'lede' }, 'Cargá las convocatorias en Word o PDF. El tablero las lee completas, detecta comisión, fecha, tipo de reunión y expedientes, y las ordena por comisión separando lo tratado en reuniones de diputados, de asesores y conjuntas. En cada proyecto podés escribir tu resumen, observaciones y definición.')));
    var days = store.lastBackup ? (Date.now() - new Date(store.lastBackup).getTime()) / 86400000 : Infinity;
    if (store.reuniones.size && days > 7) {
      root.append(h('div', { class: 'warnbox' }, h('b', null, 'Hacé una copia de seguridad. '),
        'Todo se guarda solo en este navegador: si borrás los datos del navegador, se pierde. ',
        h('button', { class: 'link', type: 'button', onclick: downloadBackup }, 'Descargar copia ahora')));
    }
    root.append(dropzone());
    if (state.drafts.length) root.append(draftsSection());

    var ms = Array.from(store.reuniones.values());
    var cnt = { Diputados: 0, Asesores: 0, Conjunta: 0 };
    ms.forEach(function (m) { if (cnt[m.tipo] != null) cnt[m.tipo]++; });
    var definidos = 0; idx.forEach(function (p, k) { if (infoOf(k).key !== 'pendiente') definidos++; });
    root.append(h('section', null, h('div', { class: 'stats' },
      stat(ms.length, 'reuniones cargadas'), stat(idx.size, 'proyectos distintos'),
      stat(cnt.Diputados, 'de diputados'), stat(cnt.Asesores, 'de asesores'), stat(cnt.Conjunta, 'conjuntas'),
      stat(definidos + ' / ' + idx.size, 'con definición'))));

    var today = todayISO();
    var up = ms.filter(function (m) { return (m.fecha || '') >= today; }).sort(function (a, b) { return (a.fecha + (a.hora || '')).localeCompare(b.fecha + (b.hora || '')); }).slice(0, 12);
    var sec = h('section', null, h('div', { class: 'sec-title' }, h('h2', null, 'Próximas reuniones'), h('span', { class: 'sub' }, 'desde hoy en adelante')));
    if (!up.length) sec.append(h('div', { class: 'empty' }, ms.length ? 'No hay reuniones futuras entre las cargadas.' : 'Todavía no cargaste ninguna convocatoria.'));
    else sec.append(h('div', { class: 'rowlist' }, up.map(function (m) {
      return h('div', { class: 'row' },
        h('div', null, h('b', null, P.fmtFecha(m.fecha) + (m.hora ? ' · ' + m.hora + ' hs' : '')), h('div', { class: 'mmeta' }, tipoBadge(m.tipo), comChips(m.comisiones), h('span', null, (m.items || []).length + ' proyectos'))),
        h('button', { class: 'btn small primary', type: 'button', onclick: function () { downloadMensaje(m); } }, '⬇ .txt'));
    })));
    root.append(sec, backupSection());
    return root;
  }
  function stat(n, label) { return h('div', { class: 'stat' }, h('b', null, String(n)), h('span', null, label)); }

  function backupSection() {
    var file = h('input', { type: 'file', id: 'importInput', accept: '.json,application/json', onchange: async function () {
      var f = file.files && file.files[0]; file.value = '';
      if (!f) return;
      try { var r = store.importJson(await f.text()); toast('Copia importada: ' + r.reuniones + ' reuniones y ' + r.notas + ' fichas (combinadas con lo que ya había).'); }
      catch (e) { toast((e && e.message) || 'No se pudo leer la copia.'); }
    } });
    file.className = 'sr-only';
    return h('section', { class: 'card' },
      h('div', { class: 'sec-title' }, h('h2', null, 'Copia de seguridad'),
        h('span', { class: 'sub' }, store.lastBackup ? 'Última copia: ' + P.fmtFecha(store.lastBackup.slice(0, 10)) : 'Todavía no descargaste ninguna')),
      h('p', { class: 'note' }, 'Las reuniones, los resúmenes, las observaciones y las definiciones se guardan solo en este navegador y en este equipo. Descargá una copia seguido; también sirve para pasar todo a otro equipo (importá el archivo allá).'),
      h('div', { class: 'mact', style: 'margin-top:10px' },
        h('button', { class: 'btn primary', type: 'button', onclick: downloadBackup }, '⬇ Descargar copia (.json)'),
        file, h('label', { for: 'importInput', class: 'btn' }, 'Importar copia…')));
  }

  /* ============ Carga de documentos ============ */
  function dropzone() {
    if (!store.canWrite) return h('div', { class: 'empty' }, 'Tu usuario tiene acceso de solo lectura: no podés cargar documentos.');
    var input = h('input', { type: 'file', id: 'fileInput', multiple: true, accept: '.docx,.pdf,.txt', onchange: function () { handleFiles(input.files); input.value = ''; } });
    var box = h('div', { class: 'drop' },
      input,
      h('label', { for: 'fileInput', class: 'btn primary' }, 'Elegir archivos Word o PDF'),
      h('p', null, 'o arrastralos hasta acá (podés cargar varios a la vez)'),
      h('p', { class: 'note' }, 'Formatos: .docx y .pdf con texto. Los .doc viejos hay que guardarlos como .docx. Se asume una reunión por documento.'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: state.auto, onchange: function (ev) { state.auto = ev.target.checked; lsSet('tc_auto', state.auto ? '1' : '0'); } }),
        'Guardar automáticamente cuando se detecte comisión, fecha, tipo y expedientes'));
    ['dragenter', 'dragover'].forEach(function (ev) { box.addEventListener(ev, function (e) { e.preventDefault(); box.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { box.addEventListener(ev, function (e) { e.preventDefault(); box.classList.remove('over'); }); });
    box.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files) handleFiles(e.dataTransfer.files); });
    return box;
  }

  var scriptCache = {};
  function loadScript(url, test) {
    if (test()) return Promise.resolve();
    if (scriptCache[url]) return scriptCache[url];
    scriptCache[url] = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = url; s.async = true;
      s.onload = function () { test() ? res() : rej(new Error('No se pudo iniciar un componente de lectura.')); };
      s.onerror = function () { delete scriptCache[url]; rej(new Error('No se pudo cargar un componente de lectura (revisá tu conexión).')); };
      document.head.append(s);
    });
    return scriptCache[url];
  }
  var JSZIP = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
  var PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  var PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

  async function extractDocx(file) {
    await loadScript(JSZIP, function () { return window.JSZip; });
    var zip;
    try { zip = await window.JSZip.loadAsync(await file.arrayBuffer()); } catch (e) { throw new Error('No pude abrir el archivo: no parece un .docx válido.'); }
    var names = Object.keys(zip.files);
    async function lines(n) { return P.docxXmlToLines(await zip.file(n).async('string'), DOMParser); }
    var out = [], n;
    var heads = names.filter(function (x) { return /^word\/header\d*\.xml$/.test(x); }).sort();
    var foots = names.filter(function (x) { return /^word\/footer\d*\.xml$/.test(x); }).sort();
    for (n = 0; n < heads.length; n++) out.push.apply(out, await lines(heads[n]));
    if (!zip.file('word/document.xml')) throw new Error('El archivo no tiene contenido de documento Word.');
    out.push.apply(out, await lines('word/document.xml'));
    for (n = 0; n < foots.length; n++) out.push.apply(out, await lines(foots[n]));
    return out;
  }
  async function extractPdf(file) {
    await loadScript(PDFJS, function () { return window.pdfjsLib; });
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
    var data = new Uint8Array(await file.arrayBuffer());
    var pdf = await window.pdfjsLib.getDocument({ data: data, isEvalSupported: false }).promise;
    var lines = [];
    for (var p = 1; p <= pdf.numPages; p++) {
      var page = await pdf.getPage(p), tc = await page.getTextContent();
      lines.push.apply(lines, P.itemsToLines(tc.items));
    }
    if (lines.join('').length < 40) throw new Error('El PDF no tiene texto seleccionable (parece escaneado). Probá con la versión Word.');
    return lines;
  }

  var uid = 0;
  async function handleFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    for (var i = 0; i < files.length; i++) {
      var f = files[i], d = { uid: ++uid, archivo: f.name, status: 'leyendo', warnings: [], items: [], comisiones: [], tipo: '', fecha: '', hora: '', lugar: '' };
      state.drafts.push(d); changed();
      try {
        var ext = f.name.toLowerCase().split('.').pop(), lines;
        if (ext === 'docx') lines = await extractDocx(f);
        else if (ext === 'pdf') lines = await extractPdf(f);
        else if (ext === 'txt') lines = (await f.text()).split(/\r?\n/);
        else if (ext === 'doc') throw new Error('Los .doc antiguos no se pueden leer: guardalo como .docx o PDF y volvé a subirlo.');
        else throw new Error('Formato no admitido: usá .docx o .pdf.');
        var r = P.parseDocument(lines, { fileName: f.name, defaultYear: new Date().getFullYear() });
        Object.assign(d, r, { lines: lines, status: 'revisar', isPdf: ext === 'pdf' });
        if (ext === 'pdf' && r.items.length) d.warnings.push('Es un PDF: si la convocatoria tiene tablas, revisá que cada autor y sumario haya quedado en su expediente.');
        var critical = !d.comisiones.length || !d.tipo || !d.fecha || !d.items.length;
        if (state.auto && !critical && store.canWrite) { await saveDraft(d, true); }
      } catch (e) { d.status = 'error'; d.error = (e && e.message) || 'No se pudo leer el archivo.'; }
      changed();
    }
  }

  function validateDraft(d) {
    var errs = [];
    if (!d.comisiones.length) errs.push('Elegí al menos una comisión o junta.');
    if (!d.tipo) errs.push('Elegí el tipo de reunión.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha || '')) errs.push('Completá la fecha de la reunión.');
    var bad = d.items.filter(function (it) { return (it.exp || it.autor || it.sumario) && !P.normExp(it.exp); }).length;
    if (bad) errs.push(bad + ' proyecto(s) sin un número de expediente válido (formato 1234-D-2026).');
    return errs;
  }
  function draftToMeeting(d) {
    var seen = {}, items = [];
    d.items.forEach(function (it) {
      var k = P.normExp(it.exp); if (!k || seen[k]) return; seen[k] = 1;
      var o = { exp: k, tipo: it.tipo || 'Sin especificar', autor: (it.autor || '').trim(), sumario: (it.sumario || '').trim() };
      if (it.tipoInferido && it.tipo === 'Sin especificar') delete o.tipoInferido; else if (it.tipoInferido) o.tipoInferido = true;
      items.push(o);
    });
    var coms = d.comisiones.filter(function (x, i, a) { return a.indexOf(x) === i && P.COM_BY_ID[x]; });
    var m = { comisiones: coms, tipo: d.tipo, fecha: d.fecha, hora: d.hora || '', lugar: d.lugar || '', archivo: d.archivo || '', items: items, creado: d.creado || new Date().toISOString(), actualizado: new Date().toISOString() };
    m.id = P.meetingId(m);
    if (d.texto) m.texto = d.texto.slice(0, 60000);
    return m;
  }
  async function saveDraft(d, silent) {
    var errs = validateDraft(d);
    if (errs.length) { d.errors = errs; if (!silent) render(); return false; }
    d.errors = null; d.status = 'guardando';
    var m = draftToMeeting(d);
    var existed = store.reuniones.has(m.id);
    try {
      await store.saveMeeting(m, d.editId);
      d.status = 'guardada'; d.savedId = m.id; d.savedComs = m.comisiones; d.replaced = existed;
      return true;
    } catch (e) { d.status = 'revisar'; saveError(e); return false; }
  }

  function draftsSection() {
    var pend = state.drafts.filter(function (d) { return d.status === 'revisar'; });
    var sec = h('section', { class: 'view' }, h('div', { class: 'sec-title' }, h('h2', null, 'Documentos cargados'),
      h('div', { class: 'mact' },
        pend.length > 1 ? h('button', { class: 'btn primary small', type: 'button', onclick: async function () {
          var ok = 0; for (var i = 0; i < pend.length; i++) { if (await saveDraft(pend[i], true)) ok++; }
          render(); toast(ok + ' de ' + pend.length + ' reuniones guardadas.' + (ok < pend.length ? ' Revisá las que tienen avisos.' : ''));
        } }, 'Guardar las ' + pend.length + ' reuniones') : null,
        h('button', { class: 'btn small', type: 'button', onclick: function () { state.drafts = state.drafts.filter(function (d) { return d.status === 'revisar' || d.status === 'leyendo'; }); render(); } }, 'Limpiar lista'))));
    state.drafts.forEach(function (d) { sec.append(draftCard(d)); });
    return sec;
  }

  function draftCard(d) {
    var card = h('article', { class: 'card draft' });
    var head = h('div', { class: 'draft-head' }, h('span', { class: 'fname' }, '📄 ' + d.archivo));
    card.append(head);
    if (d.status === 'leyendo') { head.append(h('span', { class: 'note' }, 'Leyendo el documento…')); return card; }
    if (d.status === 'error') {
      card.append(h('div', { class: 'errbox' }, d.error), h('div', { class: 'mact' }, h('button', { class: 'btn small', type: 'button', onclick: function () { state.drafts = state.drafts.filter(function (x) { return x !== d; }); render(); } }, 'Quitar')));
      return card;
    }
    if (d.status === 'guardada' || d.status === 'guardando') {
      head.append(h('span', { class: 'chip ok' }, d.status === 'guardando' ? 'Guardando…' : '✓ Guardada' + (d.replaced ? ' (reemplazó una carga anterior)' : '')));
      if (d.status === 'guardada') card.append(h('div', { class: 'mmeta' }, P.fmtFecha(d.fecha) + ' · ' + d.tipo + ' · ' + d.items.length + ' proyectos · Ver en:', comChips(d.savedComs)));
      return card;
    }
    if (d.warnings && d.warnings.length) card.append(h('div', { class: 'warnbox' }, h('b', null, 'Para revisar'), h('ul', null, d.warnings.map(function (w) { return h('li', null, w); }))));
    if (d.errors && d.errors.length) card.append(h('div', { class: 'errbox' }, h('ul', { style: 'margin:0;padding-left:18px' }, d.errors.map(function (w) { return h('li', null, w); }))));
    card.append(meetingEditor(d));
    var m0 = null; try { if (!validateDraft(d).length) m0 = draftToMeeting(d); } catch (e) { m0 = null; }
    if (m0 && store.reuniones.has(m0.id)) card.append(h('div', { class: 'warnbox' }, 'Ya hay una reunión cargada con esta misma comisión, fecha, hora y tipo: si guardás, se reemplaza.'));
    card.append(h('div', { class: 'mact' },
      h('button', { class: 'btn primary', type: 'button', onclick: async function () { var ok = await saveDraft(d); render(); if (ok) toast('Reunión guardada.'); } }, 'Confirmar y guardar'),
      h('button', { class: 'btn danger', type: 'button', onclick: function () { state.drafts = state.drafts.filter(function (x) { return x !== d; }); render(); } }, 'Descartar')));
    return card;
  }

  /* Editor de reunión (sirve para cargas nuevas y para editar) */
  function meetingEditor(d) {
    var wrap = h('div', { class: 'draft' });
    var comSummary = h('summary', null);
    function updSummary() {
      comSummary.textContent = d.comisiones.length ? 'Comisión/Junta: ' + d.comisiones.map(function (id) { return P.COM_BY_ID[id].nombre; }).join(' + ') : 'Elegí la comisión o junta (podés marcar varias si es conjunta)';
    }
    updSummary();
    var comDet = h('details', { class: 'comsel', open: !d.comisiones.length }, comSummary,
      h('div', { class: 'comgrid' }, COMS.map(function (c) {
        return h('label', null, h('input', { type: 'checkbox', checked: d.comisiones.indexOf(c.id) >= 0, onchange: function (ev) {
          if (ev.target.checked) { if (d.comisiones.indexOf(c.id) < 0) d.comisiones.push(c.id); } else d.comisiones = d.comisiones.filter(function (x) { return x !== c.id; });
          updSummary();
        } }), c.nombre);
      })));
    var tipoSel = h('select', { onchange: function () { d.tipo = tipoSel.value; } },
      h('option', { value: '' }, '— elegir —'), P.TIPOS_REUNION.map(function (t) { return h('option', { value: t, selected: d.tipo === t }, t === 'Conjunta' ? 'Conjunta' : 'De ' + t.toLowerCase()); }));
    var fecha = h('input', { type: 'date', value: d.fecha || '', oninput: function () { d.fecha = fecha.value; } });
    var hora = h('input', { type: 'time', value: d.hora || '', oninput: function () { d.hora = hora.value; } });
    var lugar = h('input', { type: 'text', value: d.lugar || '', oninput: function () { d.lugar = lugar.value; } });
    var grid = h('div', { class: 'ed-grid' },
      h('label', { class: 'field' }, 'Tipo de reunión', tipoSel), h('label', { class: 'field' }, 'Fecha', fecha),
      h('label', { class: 'field' }, 'Hora', hora), h('label', { class: 'field' }, 'Lugar / modalidad', lugar));

    var listBox = h('div', { class: 'ed-list' });
    function drawItems() {
      listBox.replaceChildren();
      d.items.forEach(function (it, i) {
        var exp = h('input', { type: 'text', value: it.exp || '', placeholder: '1234-D-2026', 'aria-label': 'N° de expediente',
          'aria-invalid': String(!!(it.exp && !P.normExp(it.exp))),
          oninput: function () { it.exp = exp.value; exp.setAttribute('aria-invalid', String(!!(exp.value && !P.normExp(exp.value)))); },
          onblur: function () { var k = P.normExp(exp.value); if (k) { it.exp = k; exp.value = k; exp.setAttribute('aria-invalid', 'false'); } } });
        var tp = h('select', { 'aria-label': 'Tipo de proyecto', onchange: function () { it.tipo = tp.value; delete it.tipoInferido; } },
          P.TIPOS_PROYECTO.map(function (t) { return h('option', { value: t, selected: (it.tipo || 'Sin especificar') === t }, t); }));
        var au = h('input', { type: 'text', value: it.autor || '', placeholder: 'Autor/a', 'aria-label': 'Autor', oninput: function () { it.autor = au.value; } });
        var su = h('textarea', { rows: 2, placeholder: 'Sumario', 'aria-label': 'Sumario', oninput: function () { it.sumario = su.value; } }); su.value = it.sumario || '';
        listBox.append(h('div', { class: 'ed-item' },
          h('label', { class: 'field' }, 'Expediente', exp), h('label', { class: 'field' }, 'Tipo', tp), h('label', { class: 'field' }, 'Autor/a', au),
          h('button', { class: 'btn small danger', type: 'button', 'aria-label': 'Quitar proyecto ' + (it.exp || (i + 1)), onclick: function () { d.items.splice(i, 1); drawItems(); } }, 'Quitar'),
          h('label', { class: 'field sum' }, 'Sumario', su)));
      });
      if (!d.items.length) listBox.append(h('div', { class: 'empty' }, 'No hay proyectos en el temario.'));
    }
    drawItems();
    wrap.append(comDet, grid,
      h('div', { class: 'sec-title', style: 'margin:6px 0 0' }, h('h3', null, 'Proyectos del temario'),
        h('button', { class: 'btn small', type: 'button', onclick: function () { d.items.push({ exp: '', tipo: 'Sin especificar', autor: '', sumario: '' }); drawItems(); } }, '+ Agregar proyecto')),
      listBox);
    return wrap;
  }

  function editMeeting(m) {
    var d = JSON.parse(JSON.stringify(m));
    d.editId = m.id; d.status = 'revisar';
    var errBox = h('div');
    var close = openModal(h('div', { class: 'panel' },
      h('h2', null, 'Editar reunión'), errBox, meetingEditor(d),
      h('div', { class: 'mact' },
        h('button', { class: 'btn primary', type: 'button', onclick: async function () {
          var errs = validateDraft(d);
          if (errs.length) { errBox.replaceChildren(h('div', { class: 'errbox' }, errs.join(' '))); return; }
          var ok = await saveDraft(d, true);
          if (ok) { close(); toast('Cambios guardados.'); }
        } }, 'Guardar cambios'),
        h('button', { class: 'btn', type: 'button', onclick: function () { close(); } }, 'Cancelar'))), true);
  }

  /* ============ Ficha de un expediente ============ */
  function openDrawer(exp) {
    var idx = getIndex(), p = idx.get(exp) || { exp: exp, tipo: '', autor: '', sumario: '', apariciones: [] };
    var current = 'ficha', body = h('div'), tabs = h('div', { class: 'tabs', role: 'tablist' }), close;
    function draw() {
      tabs.replaceChildren();
      [['ficha', 'Mi ficha'], ['datos', 'Datos del proyecto']].forEach(function (t) {
        tabs.append(h('button', { class: 'tab', role: 'tab', type: 'button', 'aria-selected': String(current === t[0]), onclick: function () { current = t[0]; draw(); } }, t[1]));
      });
      body.replaceChildren(current === 'datos' ? tabDatos(p) : tabFicha(p, function () { close(); }));
    }
    var info = infoOf(exp);
    var panel = h('div', { class: 'panel' },
      h('div', { class: 'panel-head' },
        h('div', null, h('h2', null, 'Expediente ' + exp), h('div', { class: 'mmeta', style: 'margin-top:6px' }, h('span', { class: 'badge tp' }, p.tipo || 'Sin especificar'), clChip(info.key))),
        h('button', { class: 'btn small', type: 'button', onclick: function () { close(); } }, 'Cerrar')),
      p.sumario ? h('p', { class: 'sumario' }, p.autor ? [h('b', null, p.autor + ': '), p.sumario] : p.sumario) : null,
      tabs, body);
    draw();
    close = openModal(panel, false);
  }

  function tabFicha(p, closeFn) {
    var n = store.notas.get(p.exp) || {};
    var sel = h('select', { 'aria-label': 'Definición' },
      [['', 'Sin definir']].concat(['acompanar', 'no_acompanar', 'intervencion'].map(function (k) { return [k, CL[k].label]; }))
        .map(function (o) { return h('option', { value: o[0], selected: (n.definicion || '') === o[0] }, o[1]); }));
    var res = h('textarea', { class: 'big', rows: 7, placeholder: 'De qué trata el proyecto, a qué apunta, qué cambia…', 'aria-label': 'Resumen' }); res.value = n.resumen || '';
    var obs = h('textarea', { class: 'big', rows: 6, placeholder: 'Controversias, antecedentes, quién lo apoya o lo cuestiona, pasos a seguir…', 'aria-label': 'Observaciones' }); obs.value = n.observaciones || '';
    return h('div', { class: 'draft' },
      h('label', { class: 'field' }, 'Definición', sel),
      h('label', { class: 'field' }, 'Resumen', res),
      h('label', { class: 'field' }, 'Observaciones', obs),
      n.actualizado ? h('p', { class: 'note' }, 'Última edición: ' + P.fmtFecha(n.actualizado.slice(0, 10))) : null,
      h('div', { class: 'mact' },
        h('button', { class: 'btn primary', type: 'button', onclick: async function () {
          var r = res.value.trim(), o = obs.value.trim(), d = sel.value;
          await store.saveNota(p.exp, (r || o || d) ? { definicion: d, resumen: r, observaciones: o, actualizado: new Date().toISOString() } : null);
          toast('Ficha guardada.'); closeFn();
        } }, 'Guardar ficha'),
        n.actualizado ? h('button', { class: 'btn danger', type: 'button', onclick: function () {
          confirmBox('¿Borrar la ficha?', 'Se borran el resumen, las observaciones y la definición de ' + p.exp + '.', 'Borrar ficha', async function () { await store.saveNota(p.exp, null); toast('Ficha borrada.'); closeFn(); });
        } }, 'Borrar ficha') : null));
  }

  function tabDatos(p) {
    var apps = p.apariciones.slice().sort(function (x, y) { return (y.fecha || '').localeCompare(x.fecha || ''); });
    function tipoTxt(t) { return t === 'Conjunta' ? 'reunión conjunta' : t === 'Diputados' ? 'reunión de diputados' : 'reunión de asesores'; }
    return h('div', null,
      h('dl', { class: 'kv' },
        h('dt', null, 'Expediente'), h('dd', null, h('span', { class: 'exp' }, p.exp)),
        h('dt', null, 'Tipo'), h('dd', null, p.tipo || '—'),
        h('dt', null, 'Autor/a'), h('dd', null, p.autor || '—'),
        h('dt', null, 'Sumario'), h('dd', null, p.sumario || '—'),
        h('dt', null, 'Tratado en'), h('dd', null, apps.length ? h('ul', { style: 'margin:0;padding-left:18px' }, apps.map(function (a) {
          return h('li', null, P.fmtFecha(a.fecha) + ' · ' + tipoTxt(a.tipo) + ' · ' + a.comisiones.map(function (id) { return P.COM_BY_ID[id] ? P.COM_BY_ID[id].nombre : id; }).join(' + '));
        })) : '—')),
      h('p', { class: 'note', style: 'margin-top:12px' }, 'Para ver el texto original: en el Sistema de Consultas de la Legislatura, buscá ', h('b', null, p.exp), ' en el campo «Expediente».'),
      h('div', { class: 'mact', style: 'margin-top:8px' },
        h('a', { class: 'btn small', href: 'https://parlamentaria.legislatura.gob.ar/pages/ExpedienteBusqueda.aspx' }, 'Abrir el Sistema de Consultas ↗'),
        h('button', { class: 'btn small', type: 'button', onclick: function () { copyText(p.exp); } }, 'Copiar N° de expediente')));
  }

  /* ============ Arranque ============ */
  $('#skip').addEventListener('click', function (e) { e.preventDefault(); $('#main').focus(); });
  var qTimer;
  $('#q').addEventListener('input', function (e) {
    clearTimeout(qTimer);
    qTimer = setTimeout(function () { state.q = e.target.value; render(); }, 180);
  });
  state.view = viewFromHash();
  render();
  store.init().then(function () { render(); });
})();
