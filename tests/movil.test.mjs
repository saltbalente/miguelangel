/**
 * Pruebas de aceptación (el «contrato») del rediseño móvil del sitio.
 *
 * Qué miran: index.html y assets/css/style.css tal como están en el repo.
 * Alcance: el CSS de la hoja propia (assets/css/style.css) y el HTML de la página.
 *   El sitio ya no trae el kit de llamada: todos los botones de contacto van a WhatsApp.
 *
 * Cómo se corren:
 *   npm test            (o: node --test tests/)
 *
 * Criterio: hoy fallan porque lo pedido todavía no está; cuando el rediseño esté
 * bien hecho, todas pasan. Las que empiezan con «(guarda)» ya pasan hoy: están para
 * que el rediseño no rompa lo que funciona.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CSS_REL = 'assets/css/style.css';
const HTML_REL = 'index.html';

/** Anchos de teléfono en los que se revisa el layout. */
const ANCHOS = [360, 390, 768];
/** Área táctil mínima (px CSS) que pide el diseño móvil. */
const TACTIL = 44;

// ─────────────────────────────────────────────────────────────────────────────
// Lectura de archivos (con caché)
// ─────────────────────────────────────────────────────────────────────────────

const cache = new Map();

function texto(rel) {
  if (!cache.has(rel)) cache.set(rel, fs.readFileSync(path.join(RAIZ, rel), 'utf8'));
  return cache.get(rel);
}

const html = () => texto(HTML_REL);
const cssCrudo = () => texto(CSS_REL);

function existe(rel) {
  return fs.existsSync(path.join(RAIZ, rel));
}

// ─────────────────────────────────────────────────────────────────────────────
// Mini-lector de CSS: devuelve las reglas con su selector, sus declaraciones
// y la cadena de @media en la que viven. No necesita nada más para el contrato.
// ─────────────────────────────────────────────────────────────────────────────

/** Quita los comentarios conservando los saltos de línea (para no mover los números de línea). */
function sinComentarios(t) {
  return t.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ''));
}

function cierreDe(t, desde) {
  let prof = 0;
  for (let i = desde; i < t.length; i++) {
    if (t[i] === '{') prof++;
    else if (t[i] === '}') {
      prof--;
      if (prof === 0) return i;
    }
  }
  return t.length - 1;
}

/** Parte un cuerpo de regla en declaraciones {prop, valor, importante}. */
function declaraciones(cuerpo) {
  const trozos = [];
  let buf = '';
  let prof = 0;
  for (const ch of cuerpo) {
    if (ch === '(' || ch === '[') prof++;
    else if (ch === ')' || ch === ']') prof--;
    if (ch === ';' && prof <= 0) {
      if (buf.trim()) trozos.push(buf.trim());
      buf = '';
    } else {
      buf += ch;
    }
  }
  if (buf.trim()) trozos.push(buf.trim());

  const out = [];
  for (const trozo of trozos) {
    const k = trozo.indexOf(':');
    if (k === -1) continue;
    let valor = trozo.slice(k + 1).trim();
    const importante = /!\s*important\s*$/i.test(valor);
    if (importante) valor = valor.replace(/!\s*important\s*$/i, '').trim();
    out.push({ prop: trozo.slice(0, k).trim().toLowerCase(), valor, importante });
  }
  return out;
}

function recorrerBloques(t, media, salida, offset) {
  let i = 0;
  let inicio = 0;
  while (i < t.length) {
    if (t[i] === '{') {
      const preludio = t.slice(inicio, i).trim();
      const fin = cierreDe(t, i);
      const cuerpo = t.slice(i + 1, fin);
      const bajo = preludio.toLowerCase();
      if (bajo.startsWith('@media')) {
        recorrerBloques(cuerpo, [...media, preludio.replace(/^@media\s*/i, '').trim()], salida, offset + i + 1);
      } else if (bajo.startsWith('@supports')) {
        recorrerBloques(cuerpo, [...media, preludio.trim()], salida, offset + i + 1);
      } else if (!bajo.startsWith('@') && preludio) {
        salida.push({
          selector: preludio,
          decls: declaraciones(cuerpo),
          media,
          linea: (t.slice(0, inicio).match(/\n/g) || []).length + 1,
        });
      }
      i = fin + 1;
      inicio = i;
      continue;
    }
    i++;
  }
}

let _reglas = null;
function reglas() {
  if (_reglas) return _reglas;
  const t = sinComentarios(cssCrudo());
  const salida = [];
  recorrerBloques(t, [], salida, 0);
  _reglas = salida;
  return _reglas;
}

const px = (t) => {
  if (t === undefined || t === null || t === '') return null;
  const s = String(t).trim();
  if (s === '0') return 0;
  let m = /^(-?\d+(?:\.\d+)?)px$/i.exec(s);
  if (m) return Number(m[1]);
  m = /^(-?\d+(?:\.\d+)?)rem$/i.exec(s);
  if (m) return Number(m[1]) * 16;
  m = /^(-?\d+(?:\.\d+)?)em$/i.exec(s);
  if (m) return Number(m[1]) * 16;
  return null;
};

/** Tamaño mínimo que puede tomar una `font-size` (acepta clamp()/min()/max()). */
function tamanoMinimo(valor) {
  if (!valor) return null;
  const v = valor.trim();
  if (/^clamp\(/i.test(v)) {
    const partes = separarArgumentos(v.slice(v.indexOf('(') + 1, v.lastIndexOf(')')));
    return px(partes[0]);
  }
  if (/^min\(/i.test(v) || /^max\(/i.test(v)) {
    const partes = separarArgumentos(v.slice(v.indexOf('(') + 1, v.lastIndexOf(')')));
    const nums = partes.map(px).filter((n) => n !== null);
    return nums.length ? Math.min(...nums) : null;
  }
  return px(v);
}

function separarArgumentos(s) {
  const out = [];
  let buf = '';
  let prof = 0;
  for (const ch of s) {
    if (ch === '(') prof++;
    if (ch === ')') prof--;
    if (ch === ',' && prof === 0) {
      out.push(buf.trim());
      buf = '';
    } else {
      buf += ch;
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

/** Quita pseudoclases/pseudoelementos: `.contact-btn:hover` → `.contact-btn`. */
function sinPseudo(sel) {
  return sel
    .replace(/::?[a-zA-Z-]+(\([^)]*\))?/g, '')
    .trim();
}

/** Última parte del selector: `.slider-indicators .indicator` → `.indicator`. */
function ultimaParte(sel) {
  const partes = sinPseudo(sel).split(/[\s>+~]+/).filter(Boolean);
  return partes.length ? partes[partes.length - 1].trim() : '';
}

/** ¿La regla corresponde al selector simple dado? */
function esDe(regla, selector) {
  return regla.selector
    .split(',')
    .some((s) => ultimaParte(s) === selector);
}

/** ¿La regla se aplica a este ancho de pantalla? (solo entiende min/max-width) */
function aplica(regla, ancho) {
  return regla.media.every((cond) => {
    const c = cond.toLowerCase();
    if (c.trim().startsWith('@supports')) return true;
    let ok = true;
    const re = /(min-width|max-width)\s*:\s*([\d.]+)\s*(px|em|rem)/g;
    let m;
    while ((m = re.exec(c)) !== null) {
      const v = Number(m[2]) * (m[3] === 'px' ? 1 : 16);
      if (m[1] === 'min-width' && ancho < v) ok = false;
      if (m[1] === 'max-width' && ancho > v) ok = false;
    }
    return ok;
  });
}

const reglasEn = (ancho) => reglas().filter((r) => aplica(r, ancho));

/** Declaraciones en orden de cascada (respeta !important) para un selector y un ancho. */
function cascada(selector, ancho) {
  const mapa = new Map();
  for (const r of reglasEn(ancho)) {
    if (!esDe(r, selector)) continue;
    for (const d of r.decls) {
      const previo = mapa.get(d.prop);
      if (previo && previo.importante && !d.importante) continue;
      mapa.set(d.prop, { ...d, linea: r.linea, selector: r.selector });
    }
  }
  return mapa;
}

function paddingVertical(valor) {
  const partes = valor.trim().split(/\s+/).map(px);
  if (!partes.length || partes.some((n) => n === null)) return null;
  if (partes.length === 1) return [partes[0], partes[0]];
  if (partes.length === 2) return [partes[0], partes[1]];
  if (partes.length === 3) return [partes[0], partes[2]];
  return [partes[0], partes[2]];
}

function paddingHorizontal(valor) {
  const partes = valor.trim().split(/\s+/).map(px);
  if (!partes.length || partes.some((n) => n === null)) return null;
  if (partes.length === 1) return [partes[0], partes[0]];
  if (partes.length === 2) return [partes[1], partes[1]];
  if (partes.length === 3) return [partes[1], partes[1]];
  return [partes[1], partes[3]];
}

/** Caja aproximada de un elemento según el CSS que le aplica a ese ancho. */
function caja(selector, ancho) {
  const c = cascada(selector, ancho);
  const pv = c.has('padding') ? paddingVertical(c.get('padding').valor) : [0, 0];
  const ph = c.has('padding') ? paddingHorizontal(c.get('padding').valor) : [0, 0];
  const pt = c.has('padding-top') ? px(c.get('padding-top').valor) : pv ? pv[0] : 0;
  const pb = c.has('padding-bottom') ? px(c.get('padding-bottom').valor) : pv ? pv[1] : 0;
  const pl = c.has('padding-left') ? px(c.get('padding-left').valor) : ph ? ph[0] : 0;
  const pr = c.has('padding-right') ? px(c.get('padding-right').valor) : ph ? ph[1] : 0;
  const borderBox = c.has('box-sizing') && /border-box/i.test(c.get('box-sizing').valor);
  const fs = c.has('font-size') ? (tamanoMinimo(c.get('font-size').valor) ?? 16) : 16;
  const lh = c.has('line-height') ? (px(c.get('line-height').valor) ?? fs * 1.2) : fs * 1.2;
  const alto = c.has('height') ? px(c.get('height').valor) : null;
  const anchoDecl = c.has('width') ? px(c.get('width').valor) : null;

  let altoCaja = alto !== null ? (borderBox ? alto : alto + (pt ?? 0) + (pb ?? 0)) : lh + (pt ?? 0) + (pb ?? 0);
  let anchoCaja =
    anchoDecl !== null ? (borderBox ? anchoDecl : anchoDecl + (pl ?? 0) + (pr ?? 0)) : lh + (pl ?? 0) + (pr ?? 0);

  if (c.has('min-height')) altoCaja = Math.max(altoCaja, px(c.get('min-height').valor) ?? 0);
  if (c.has('min-width')) anchoCaja = Math.max(anchoCaja, px(c.get('min-width').valor) ?? 0);

  return { alto: altoCaja, ancho: anchoCaja, decls: c };
}

// ─────────────────────────────────────────────────────────────────────────────
// Mini-lector de HTML
// ─────────────────────────────────────────────────────────────────────────────

function atributo(tag, nombre) {
  const re = new RegExp('(?:^|\\s)' + nombre + '\\s*=\\s*(?:\'([^\']*)\'|"([^"]*)"|([^\\s>]+))', 'i');
  const m = tag.match(re);
  if (!m) return null;
  return m[1] ?? m[2] ?? m[3] ?? '';
}

function imagenes() {
  return (html().match(/<img\b[^>]*>/gi) || []).map((tag) => {
    const estilo = atributo(tag, 'style') || '';
    return {
      tag,
      src: atributo(tag, 'src'),
      alt: atributo(tag, 'alt'),
      width: atributo(tag, 'width'),
      height: atributo(tag, 'height'),
      srcset: atributo(tag, 'srcset'),
      sizes: atributo(tag, 'sizes'),
      loading: atributo(tag, 'loading'),
      decoding: atributo(tag, 'decoding'),
      fetchpriority: atributo(tag, 'fetchpriority'),
      estilo,
    };
  });
}

const esLocal = (url) => !!url && !/^(https?:)?\/\//i.test(url) && !/^data:/i.test(url);

/** Lee las dimensiones reales de un archivo de imagen (JPEG, PNG o WebP). */
function dimensiones(rel) {
  const abs = path.join(RAIZ, rel);
  if (!fs.existsSync(abs)) return null;
  const b = fs.readFileSync(abs);

  // PNG
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), tipo: 'png' };
  }

  // JPEG
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length - 9) {
      if (b[i] !== 0xff) {
        i++;
        continue;
      }
      const marca = b[i + 1];
      if (marca === 0xd8 || marca === 0x01 || (marca >= 0xd0 && marca <= 0xd7)) {
        i += 2;
        continue;
      }
      const largo = b.readUInt16BE(i + 2);
      if (marca >= 0xc0 && marca <= 0xcf && marca !== 0xc4 && marca !== 0xc8 && marca !== 0xcc) {
        return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7), tipo: 'jpg' };
      }
      i += 2 + largo;
    }
    return null;
  }

  // WebP
  if (
    b.length > 30 &&
    b.slice(0, 4).toString('ascii') === 'RIFF' &&
    b.slice(8, 12).toString('ascii') === 'WEBP'
  ) {
    const tipo = b.slice(12, 16).toString('ascii');
    if (tipo === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3), tipo: 'webp' };
    if (tipo === 'VP8 ') {
      const idx = b.indexOf(Buffer.from([0x9d, 0x01, 0x2a]));
      if (idx > 0) {
        return { w: b.readUInt16LE(idx + 3) & 0x3fff, h: b.readUInt16LE(idx + 5) & 0x3fff, tipo: 'webp' };
      }
    }
    if (tipo === 'VP8L') {
      const bits = b.readUInt32LE(21);
      return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1, tipo: 'webp' };
    }
  }
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Color y contraste (AA = 4.5:1 para texto normal)
// ─────────────────────────────────────────────────────────────────────────────

const NOMBRES = {
  black: [0, 0, 0],
  white: [255, 255, 255],
  red: [255, 0, 0],
  green: [0, 128, 0],
  blue: [0, 0, 255],
  yellow: [255, 255, 0],
  gray: [128, 128, 128],
  grey: [128, 128, 128],
  silver: [192, 192, 192],
  purple: [128, 0, 128],
  orange: [255, 165, 0],
  teal: [0, 128, 128],
  transparent: [0, 0, 0, 0],
};

/** Saca todos los colores de un valor CSS (hex, rgb(), nombres y var(--token)). */
function colores(valor, tokens, profundidad = 0) {
  if (!valor || profundidad > 6) return [];
  const v = String(valor);
  const out = [];

  for (const m of v.matchAll(/var\(\s*(--[\w-]+)\s*(?:,\s*([^)]*))?\)/g)) {
    const token = tokens.get(m[1]);
    const respaldo = m[2];
    const resuelto = token ?? respaldo;
    if (resuelto) out.push(...colores(resuelto, tokens, profundidad + 1));
  }

  for (const m of v.matchAll(/#([0-9a-f]{3,8})\b/gi)) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) continue;
    out.push([
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
      h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
    ]);
  }

  for (const m of v.matchAll(/rgba?\(([^)]*)\)/gi)) {
    const p = separarArgumentos(m[1]).map((x) => parseFloat(x));
    if (p.length >= 3 && p.every((n) => Number.isFinite(n))) out.push([p[0], p[1], p[2], p.length > 3 ? p[3] : 1]);
  }

  for (const palabra of v.toLowerCase().match(/\b[a-z]+\b/g) || []) {
    if (NOMBRES[palabra]) out.push([...NOMBRES[palabra], NOMBRES[palabra][3] ?? 1]);
  }

  return out;
}

function luminancia([r, g, b]) {
  const canal = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

function sobre(fg, bg) {
  const a = fg[3] ?? 1;
  return [0, 1, 2].map((i) => Math.round(fg[i] * a + bg[i] * (1 - a)));
}

function contraste(a, b) {
  const l1 = luminancia(a);
  const l2 = luminancia(b);
  const [claro, oscuro] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (claro + 0.05) / (oscuro + 0.05);
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. Documento y viewport
// ─────────────────────────────────────────────────────────────────────────────

test('viewport: device-width, zoom permitido y viewport-fit=cover para el notch', () => {
  const meta = html().match(/<meta[^>]*name\s*=\s*['"]viewport['"][^>]*>/i);
  assert.ok(meta, 'index.html no tiene <meta name="viewport">');
  const contenido = (atributo(meta[0], 'content') || '').toLowerCase();

  assert.match(contenido, /width\s*=\s*device-width/, `el viewport no fija width=device-width: "${contenido}"`);
  assert.match(contenido, /initial-scale\s*=\s*1(\.0+)?/, `falta initial-scale=1: "${contenido}"`);
  assert.match(
    contenido,
    /viewport-fit\s*=\s*cover/,
    `falta viewport-fit=cover (hace falta para poder usar env(safe-area-inset-*)): "${contenido}"`,
  );
  assert.doesNotMatch(contenido, /user-scalable\s*=\s*(no|0)/, `bloquea el zoom del usuario: "${contenido}"`);
  assert.doesNotMatch(
    contenido,
    /maximum-scale\s*=\s*1(\.0*)?(?![0-9])/,
    `limita el zoom del usuario a 1x (mínimo aceptable: 5): "${contenido}"`,
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. Layout fluido: sin scroll horizontal
// ─────────────────────────────────────────────────────────────────────────────

test('a 360/390/768 px ninguna regla fija un ancho en px mayor o igual que la pantalla', () => {
  const malas = [];
  for (const ancho of ANCHOS) {
    for (const r of reglasEn(ancho)) {
      for (const d of r.decls) {
        if (!['width', 'min-width'].includes(d.prop)) continue;
        const m = /^(\d+(?:\.\d+)?)px$/i.exec(d.valor.trim());
        if (!m) continue;
        if (Number(m[1]) >= ancho) {
          malas.push(`${CSS_REL}:${r.linea}  ${r.selector} { ${d.prop}: ${d.valor} }  (aplica a ${ancho}px)`);
        }
      }
    }
  }
  assert.equal(
    malas.length,
    0,
    'esto provoca scroll horizontal en el teléfono; usa width:100% + max-width (o min()/clamp()) en su lugar:\n  ' +
      [...new Set(malas)].join('\n  '),
  );
});

test('a 360 px el contenido queda en una sola columna (guarda)', () => {
  for (const selector of ['#main-wrapper', '.post-outer']) {
    const c = cascada(selector, 360);
    const ancho = c.get('width');
    assert.ok(ancho, `no hay ninguna regla con width para ${selector} a 360px`);
    assert.match(
      ancho.valor,
      /^(100%|auto|1fr|none)$/i,
      `${CSS_REL}:${ancho.linea}  ${selector} { width: ${ancho.valor} } — a 360px debe ocupar el ancho completo (100%)`,
    );
  }
});

test('html/body llevan overflow-x: hidden|clip como red de seguridad', () => {
  const conRed = reglasEn(360).filter(
    (r) =>
      r.selector.split(',').some((s) => ['html', 'body', ':root', 'html, body'].includes(sinPseudo(s))) &&
      r.decls.some((d) => d.prop === 'overflow-x' && /^(hidden|clip)$/i.test(d.valor)),
  );
  assert.ok(
    conRed.length > 0,
    'añade html, body { overflow-x: hidden; } (o clip) para que ningún desborde genere scroll lateral',
  );
});

test('nada de background-attachment: fixed (se rompe en iOS) (guarda)', () => {
  const malas = reglas().filter((r) => r.decls.some((d) => d.prop === 'background-attachment' && /fixed/i.test(d.valor)));
  assert.equal(
    malas.length,
    0,
    'background-attachment: fixed no funciona en móvil; usa un elemento con position:relative y background normal:\n  ' +
      malas.map((r) => `${CSS_REL}:${r.linea}  ${r.selector}`).join('\n  '),
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. Tipografía y espaciado fluidos
// ─────────────────────────────────────────────────────────────────────────────

test('el texto base no baja de 16 px en el teléfono', () => {
  const cuerpo = cascada('body', 360);
  assert.ok(cuerpo.has('font-size'), 'body no declara font-size: el navegador usa 16px pero el sitio hereda otros valores');
  const valor = cuerpo.get('font-size');
  const min = tamanoMinimo(valor.valor);
  assert.ok(min !== null, `no sé leer font-size: ${valor.valor} (${CSS_REL}:${valor.linea}) — usa px, rem o clamp()`);
  assert.ok(
    min >= 16,
    `${CSS_REL}:${valor.linea}  body { font-size: ${valor.valor} } — en el teléfono el texto base debe ser ≥16px (mínimo del clamp ≥ 1rem)`,
  );
});

test('los títulos no se pintan por debajo de 16 px a 360 px', () => {
  // 1) selectores que pintan títulos con un tamaño fijo chico (el mínimo de un clamp cuenta)
  const sospechosos = new Set();
  for (const r of reglasEn(360)) {
    for (const s of r.selector.split(',')) {
      if (/::?(before|after|marker|placeholder)\b/i.test(s)) continue; // son dibujos, no texto
      const ultima = ultimaParte(s);
      const esTitulo = /^h[1-4]$/i.test(ultima) || /title|titulo|titular/.test(ultima.toLowerCase());
      if (!esTitulo) continue;
      const decl = [...r.decls].reverse().find((d) => d.prop === 'font-size');
      if (!decl) continue;
      const min = tamanoMinimo(decl.valor);
      if (min !== null && min < 16) sospechosos.add(s.trim());
    }
  }
  // 2) de esos, solo fallan los que de verdad terminan pintándose chicos (lo que gana en la cascada a 360)
  const malos = [];
  for (const sel of sospechosos) {
    const decl = cascada(sel, 360).get('font-size');
    if (!decl) continue;
    const min = tamanoMinimo(decl.valor);
    if (min !== null && min < 16) {
      malos.push(`${CSS_REL}:${decl.linea}  ${sel} { font-size: ${decl.valor} }`);
    }
  }
  assert.equal(
    malos.length,
    0,
    'en el teléfono los títulos deben leerse (≥16px), o con un clamp() cuyo mínimo no baje de 16px:\n  ' + malos.join('\n  '),
  );
});

test('la escala tipográfica usa clamp() (al menos el texto base y 3 reglas)', () => {
  const conClamp = reglas().filter((r) => r.decls.some((d) => d.prop === 'font-size' && /clamp\(/i.test(d.valor)));
  const base = conClamp.filter(
    (r) =>
      r.selector.split(',').some((s) => ['html', 'body', ':root'].includes(sinPseudo(s)) || /^(html|body)$/i.test(s.trim())) &&
      aplica(r, 360),
  );
  assert.ok(base.length > 0, 'ni html ni body usan font-size: clamp(1rem, 2.5vw, 1.25rem) — el texto debe crecer con la pantalla');
  assert.ok(
    conClamp.length >= 3,
    `solo hay ${conClamp.length} regla(s) con font-size: clamp(...); la escala (h1/h2/body...) debe ser fluida, no saltos en px`,
  );
});

test('los espaciados se adaptan con clamp() (al menos 2 declaraciones)', () => {
  const props = [
    'padding', 'padding-top', 'padding-bottom', 'padding-inline', 'padding-block',
    'margin', 'margin-top', 'margin-bottom', 'margin-inline', 'margin-block',
    'gap', 'row-gap', 'column-gap',
  ];
  const hits = [];
  for (const r of reglas()) {
    for (const d of r.decls) {
      if (props.includes(d.prop) && /clamp\(/i.test(d.valor)) hits.push(`${CSS_REL}:${r.linea} ${r.selector} { ${d.prop}: ${d.valor} }`);
    }
  }
  assert.ok(
    hits.length >= 2,
    'usa clamp() también en paddings/margins/gaps (p. ej. padding: clamp(16px, 5vw, 32px)) para que el aire crezca con la pantalla:\n  ' +
      (hits.join('\n  ') || '(ninguna)'),
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. Alto del carrusel y del viewport dinámico
// ─────────────────────────────────────────────────────────────────────────────

test('la altura del carrusel es fluida (clamp/dvh), no un px fijo por breakpoint', () => {
  const fijos = [];
  for (const ancho of ANCHOS) {
    const c = cascada('.slider-container', ancho);
    if (!c.has('height')) continue;
    const { valor, linea } = c.get('height');
    if (/^\d+(\.\d+)?px$/i.test(valor.trim())) fijos.push(`${CSS_REL}:${linea}  .slider-container { height: ${valor} }  (a ${ancho}px)`);
  }
  assert.equal(
    fijos.length,
    0,
    'la altura del carrusel debe adaptarse: height: clamp(220px, 52dvh, 460px) en vez de 400/300/250px:\n  ' + fijos.join('\n  '),
  );
});

test('se usa dvh (y no 100vh) para las alturas de pantalla', () => {
  const conDvh = [];
  const conVh = [];
  for (const r of reglas()) {
    for (const d of r.decls) {
      if (!['height', 'min-height', 'max-height'].includes(d.prop)) continue;
      if (/\d(dvh|svh|lvh)\b/i.test(d.valor)) conDvh.push(`${CSS_REL}:${r.linea} ${r.selector}`);
      if (/\b100vh\b/i.test(d.valor)) conVh.push(`${CSS_REL}:${r.linea} ${r.selector} { ${d.prop}: ${d.valor} }`);
    }
  }
  assert.equal(conVh.length, 0, 'sustituye 100vh por 100dvh (la barra del navegador móvil recorta 100vh):\n  ' + conVh.join('\n  '));
  assert.ok(
    conDvh.length > 0,
    'ninguna altura usa dvh/svh/lvh; en móvil debe usarse 100dvh (o clamp con dvh) en vez de un alto calculado con vh/px',
  );
});

test('los bloques fijos respetan el notch con env(safe-area-inset-*)', () => {
  const conSafe = [];
  for (const r of reglas()) {
    for (const d of r.decls) {
      if (/env\(\s*safe-area-inset-(top|bottom|left|right)/i.test(d.valor)) conSafe.push(`${CSS_REL}:${r.linea} ${r.selector}`);
    }
  }
  assert.ok(
    conSafe.length > 0,
    'el pie flotante (llamada/WhatsApp) debe separarse del borde con env(safe-area-inset-bottom): ' +
      'bottom: calc(16px + env(safe-area-inset-bottom))',
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. Imágenes: sin CLS, livianas, sin perder ninguna
// ─────────────────────────────────────────────────────────────────────────────

test('cada <img> reserva su espacio: width+height o aspect-ratio', () => {
  const malas = [];
  imagenes().forEach((img, i) => {
    const tieneWH = Number(img.width) > 0 && Number(img.height) > 0;
    const tieneAR = /aspect-ratio\s*:\s*[^;]+/i.test(img.estilo);
    if (!tieneWH && !tieneAR) {
      malas.push(`img #${i + 1} (${img.src || 'sin src'}): sin width/height ni aspect-ratio`);
    }
  });
  assert.equal(malas.length, 0, 'cada imagen necesita width y height (evita el salto de layout):\n  ' + malas.join('\n  '));
});

test('las dimensiones declaradas corresponden a la proporción real del archivo', () => {
  const malas = [];
  let revisadas = 0;
  imagenes().forEach((img, i) => {
    if (!esLocal(img.src)) return;
    const real = dimensiones(img.src);
    if (!real) {
      malas.push(`img #${i + 1}: no pude leer las dimensiones de ${img.src}`);
      return;
    }
    let w = Number(img.width);
    let h = Number(img.height);
    if (!(w > 0 && h > 0)) {
      const ar = /aspect-ratio\s*:\s*([\d.]+)\s*\/\s*([\d.]+)/i.exec(img.estilo);
      if (!ar) return; // ya lo reporta la prueba anterior
      w = Number(ar[1]);
      h = Number(ar[2]);
    }
    revisadas++;
    const ratioDecl = w / h;
    const ratioReal = real.w / real.h;
    const desvio = Math.abs(ratioDecl - ratioReal) / ratioReal;
    if (desvio > 0.02) {
      malas.push(
        `img #${i + 1} (${img.src}): declarado ${w}x${h} (${ratioDecl.toFixed(2)}) pero el archivo es ${real.w}x${real.h} (${ratioReal.toFixed(2)})`,
      );
    }
  });
  assert.ok(
    revisadas >= 10,
    `solo ${revisadas} imagen(es) declaran medidas; primero dale width y height a cada <img> ` +
      '(lo pide la prueba «cada <img> reserva su espacio») y luego deben coincidir con el archivo real',
  );
  assert.equal(malas.length, 0, 'usa las medidas reales del archivo (asi el navegador reserva el hueco exacto):\n  ' + malas.join('\n  '));
});

test('las imágenes grandes traen srcset+sizes con candidatos que existen', () => {
  const malas = [];
  let grandes = 0;
  imagenes().forEach((img, i) => {
    if (!esLocal(img.src)) return;
    const real = dimensiones(img.src);
    if (!real || real.w < 600) return;
    grandes++;
    if (!img.srcset) {
      malas.push(`img #${i + 1} (${img.src}, ${real.w}px de ancho): sin srcset`);
      return;
    }
    if (!img.sizes) malas.push(`img #${i + 1} (${img.src}): tiene srcset pero le falta sizes`);
    const candidatos = img.srcset
      .split(',')
      .map((c) => c.trim().split(/\s+/)[0])
      .filter(Boolean);
    if (candidatos.length < 2) malas.push(`img #${i + 1} (${img.src}): srcset con ${candidatos.length} candidato(s), deben ser 2 o más`);
    for (const c of candidatos) {
      if (esLocal(c) && !existe(c)) malas.push(`img #${i + 1}: el candidato ${c} del srcset no existe en el repo`);
    }
  });
  assert.ok(grandes >= 3, `esperaba varias imágenes grandes en la página; encontré ${grandes}`);
  assert.equal(
    malas.length,
    0,
    'genera variantes livianas (p. ej. -480 y -960 en .webp junto al original, sin borrarlo) y úsalas con srcset/sizes:\n  ' +
      malas.join('\n  '),
  );
});

test('todas las imágenes difieren su carga: lazy + decoding=async (el hero va primero)', () => {
  const imgs = imagenes();
  assert.ok(imgs.length >= 10, `esperaba las imágenes del sitio; encontré ${imgs.length}`);

  const hero = imgs.findIndex((i) => (i.fetchpriority || '').toLowerCase() === 'high');
  assert.ok(hero >= 0, 'ninguna imagen lleva fetchpriority="high": la primera visible (el carrusel) debe cargar primero');

  const malas = [];
  imgs.forEach((img, i) => {
    if ((img.decoding || '').toLowerCase() !== 'async') {
      malas.push(`img #${i + 1} (${img.src}): falta decoding="async"`);
    }
    const esHero = i === hero;
    if (esHero) {
      if ((img.loading || '').toLowerCase() === 'lazy') malas.push(`img #${i + 1} (${img.src}): el hero no puede ser loading="lazy"`);
    } else if ((img.loading || '').toLowerCase() !== 'lazy') {
      malas.push(`img #${i + 1} (${img.src}): falta loading="lazy"`);
    }
  });
  assert.equal(malas.length, 0, 'así se carga rápido en datos móviles:\n  ' + malas.join('\n  '));
});

test('todas las imágenes locales apuntan a archivos que existen (guarda)', () => {
  const rotas = imagenes()
    .filter((img) => esLocal(img.src) && !existe(img.src))
    .map((img) => img.src);
  assert.equal(rotas.length, 0, 'estas rutas no existen en el repo: ' + rotas.join(', '));
});

test('no se perdió ninguna imagen del sitio (guarda)', () => {
  const originales = [
    'assets/images/fav.png',
    'assets/images/magia-amor-brujeria.webp',
    'assets/images/image_016.jpg',
    'assets/images/image_015.jpg',
    'assets/images/altar-brujeria.webp',
    'assets/images/eeuu.png',
    'assets/images/BANN4.jpg',
    'assets/images/BANN3.jpg',
    'assets/images/ny-testi.jpg',
    'assets/images/ny-testi2.jpg',
    'assets/images/ny-testi3.jpg',
    'assets/images/whatsapp-testi.jpg',
    'assets/images/whatsapp-testi2.jpg',
    'assets/images/whatsapp-testi3.jpg',
    'assets/images/whatsapp-testi4.jpg',
    'assets/images/whatsapp-testi5.jpg',
    'assets/images/whatsapp-testi6.jpg',
    'assets/images/whatsapp-testi7.jpg',
    'assets/images/whatsapp-testi8.jpg',
    'assets/images/whatsapp-testi9.jpg',
    'assets/images/whatsapp.jpg',
    'assets/images/white-what.png',
  ];
  const faltan = originales.filter((rel) => !existe(rel));
  assert.equal(faltan.length, 0, 'se borraron archivos de imagen (no se pueden quitar): ' + faltan.join(', '));

  const h = html();
  const sinUsar = originales.filter((rel) => !h.includes(rel));
  assert.equal(
    sinUsar.length,
    0,
    'estas imágenes dejaron de usarse en la página; el pedido es mejorar cómo se ven, no quitarlas: ' + sinUsar.join(', '),
  );
});

test('la imagen del carrusel sigue con object-fit: cover (guarda)', () => {
  const r = reglas().filter((x) => x.selector.split(',').some((s) => sinPseudo(s) === '.slide img'));
  const conCover = r.some((x) => x.decls.some((d) => d.prop === 'object-fit' && /^(cover|contain)$/i.test(d.valor)));
  assert.ok(conCover, '.slide img debe tener object-fit: cover para que la foto llene el marco sin deformarse');
});

// ─────────────────────────────────────────────────────────────────────────────
// 6. Táctil y accesibilidad
// ─────────────────────────────────────────────────────────────────────────────

test('los botones de llamada y WhatsApp miden al menos 44 px de alto a 360 px', () => {
  const malos = [];
  for (const selector of ['.contact-btn', '.whatsapp-btn']) {
    const c = caja(selector, 360);
    if (c.alto < TACTIL) {
      const detalle = [...c.decls.entries()]
        .filter(([p]) => ['height', 'min-height', 'padding', 'padding-top', 'padding-bottom', 'font-size'].includes(p))
        .map(([p, d]) => `${p}: ${d.valor}`)
        .join('; ');
      malos.push(`${selector} ≈ ${c.alto.toFixed(1)}px de alto (${detalle || 'sin altura declarada'})`);
    }
  }
  assert.equal(
    malos.length,
    0,
    'área táctil mínima 44px (añade min-height: 44px y padding vertical suficiente):\n  ' + malos.join('\n  '),
  );
});

test('los indicadores del carrusel tienen área táctil de 44x44 (caja o pseudoelemento)', () => {
  const c = caja('.indicator', 360);
  let ok = c.alto >= TACTIL && c.ancho >= TACTIL;
  let motivo = `la caja mide ${c.ancho.toFixed(0)}x${c.alto.toFixed(0)}px`;

  if (!ok) {
    const pseudos = reglasEn(360).filter((r) =>
      r.selector.split(',').some((s) => /^\.indicator::?(before|after)\b/i.test(s.trim())),
    );
    for (const r of pseudos) {
      for (const d of r.decls) {
        if (/^(min-)?(width|height)$/.test(d.prop) && (px(d.valor) ?? 0) >= TACTIL) ok = true;
        if (d.prop === 'inset') {
          const negativos = [...d.valor.matchAll(/-(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));
          if (negativos.length && Math.min(...negativos) >= 17) ok = true;
        }
      }
    }
    if (ok) motivo += ' pero un pseudoelemento la agranda';
  }

  assert.ok(
    ok,
    `cada .indicator debe tener ${TACTIL}x${TACTIL}px de zona táctil (${motivo}). ` +
      'Acepta: min-width+min-height ≥44px, o un .indicator::before con inset negativo / width+height ≥44px',
  );
});

test('el foco del teclado se ve (:focus-visible con outline)', () => {
  const candidatas = reglas().filter((r) => r.selector.split(',').some((s) => /:focus-visible/.test(s)));
  assert.ok(
    candidatas.length > 0,
    'no hay ninguna regla :focus-visible; añade un anillo visible (outline: 3px solid ...; outline-offset: 2px)',
  );
  const visibles = candidatas.filter((r) =>
    r.decls.some(
      (d) =>
        (d.prop === 'outline' && !/^(none|0)$/i.test(d.valor) && !/0px\s*solid/i.test(d.valor)) ||
        (d.prop === 'outline-width' && (px(d.valor) ?? 0) > 0) ||
        (d.prop === 'box-shadow' && !/^none$/i.test(d.valor)),
    ),
  );
  assert.ok(
    visibles.length > 0,
    'las reglas :focus-visible existen pero no dibujan nada: usa outline (no outline: none) o un box-shadow visible',
  );
});

test('el texto base se lee sobre el fondo: contraste AA 4.5:1 a 360 px', () => {
  const tokens = new Map();
  for (const r of reglas()) {
    if (!r.selector.split(',').some((s) => /^(html)?\s*:root$/i.test(s.trim()))) continue;
    for (const d of r.decls) if (d.prop.startsWith('--')) tokens.set(d.prop, d.valor.trim());
  }

  const fondo = cascada('body', 360).get('background') || cascada('body', 360).get('background-color');
  const tinta = cascada('body', 360).get('color');
  assert.ok(fondo, 'body no declara background/background-color: no puedo calcular el contraste del texto');
  assert.ok(tinta, 'body no declara color: no puedo calcular el contraste del texto');
  const pista = (d) =>
    d.importante ? ' — gana por !important: edítala o gana también con !important' : '';

  const fondos = colores(fondo.valor, tokens);
  const tintas = colores(tinta.valor, tokens);
  assert.ok(fondos.length > 0, `no pude resolver el color de fondo "${fondo.valor}" (${CSS_REL}:${fondo.linea})`);
  assert.ok(tintas.length > 0, `no pude resolver el color de texto "${tinta.valor}" (${CSS_REL}:${tinta.linea})`);

  // Peor caso: si el fondo es un degradado, todos sus colores deben dejar leer el texto.
  const ratios = [];
  for (const bg of fondas(fondos)) {
    for (const fg of tintas) {
      ratios.push(contraste(sobre(fg, bg), bg));
    }
  }
  const peor = Math.min(...ratios);
  assert.ok(
    peor >= 4.5,
    `contraste ${peor.toFixed(2)}:1 entre body { color: ${tinta.valor} } (${CSS_REL}:${tinta.linea}${pista(tinta)}) ` +
      `y body { background: ${fondo.valor} } (${CSS_REL}:${fondo.linea}${pista(fondo)}); AA pide 4.5:1. ` +
      'Arreglo recomendado: define los colores como tokens en :root (--fondo, --texto, --acento) y úsalos con var()',
  );
});

/** Los fondos opacos (los semitransparentes se descartan: no se puede calcular el peor caso). */
function fondas(lista) {
  const opacos = lista.filter((c) => (c[3] ?? 1) >= 0.999);
  return opacos.length ? opacos : lista;
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. Movimiento
// ─────────────────────────────────────────────────────────────────────────────

test('prefers-reduced-motion: reduce apaga animaciones y transiciones', () => {
  const enMedia = reglas().filter((r) => r.media.some((c) => /prefers-reduced-motion/i.test(c)));
  assert.ok(enMedia.length > 0, 'falta el bloque @media (prefers-reduced-motion: reduce)');

  const apaga = enMedia.some((r) =>
    r.decls.some(
      (d) =>
        /^(animation|transition)(-duration|-delay)?$/.test(d.prop) &&
        /(none|0m?s|0\.0*1m?s|cancel)/i.test(d.valor),
    ),
  );
  assert.ok(
    apaga,
    'dentro de @media (prefers-reduced-motion: reduce) pon animation: none; transition: none; ' +
      '(o transition-duration: 0.01ms) para quien pidió menos movimiento',
  );
});

test('ninguna transición dura más de 300 ms', () => {
  const largas = [];
  for (const r of reglas()) {
    for (const d of r.decls) {
      if (!/^(-webkit-|-moz-|-o-)?transition(-duration)?$/.test(d.prop)) continue;
      for (const m of d.valor.matchAll(/(\d*\.?\d+)\s*(ms|s)\b/gi)) {
        const ms = Number(m[1]) * (m[2].toLowerCase() === 's' ? 1000 : 1);
        if (ms > 300) largas.push(`${CSS_REL}:${r.linea}  ${r.selector} { ${d.prop}: ${d.valor} }  → ${ms}ms`);
      }
    }
  }
  assert.equal(
    largas.length,
    0,
    'en móvil las transiciones deben durar entre 150 y 300 ms (más lento se siente trabado):\n  ' + largas.join('\n  '),
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// 8. Nada de esto puede romperse
// ─────────────────────────────────────────────────────────────────────────────

test('el carrusel conserva sus 4 slides, 4 indicadores y los ganchos del JS (guarda)', () => {
  const h = html();
  const slides = (h.match(/class=['"]slide(?:\s|['"])/g) || []).length;
  const indicadores = (h.match(/class=['"]indicator(?:\s|['"])/g) || []).length;
  assert.equal(slides, 4, `el JS espera 4 slides con class="slide"; encontré ${slides}`);
  assert.equal(indicadores, 4, `el JS espera 4 indicadores con class="indicator"; encontré ${indicadores}`);
  assert.ok(h.includes("querySelectorAll('.slide')"), 'desapareció el script que inicializa el carrusel (querySelectorAll(".slide"))');
  assert.ok(h.includes("querySelectorAll('.indicator')"), 'el script del carrusel ya no engancha los indicadores (querySelectorAll(".indicator"))');
  assert.ok(h.includes('vertical-slider'), 'desapareció el contenedor .vertical-slider que usa el carrusel');
  assert.ok(existe('assets/js/platform.js'), 'falta assets/js/platform.js');
});
