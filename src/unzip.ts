// Minimaler ZIP-Leser für komprimierte MusicXML-Dateien (.mxl). Entpackt lokal im Browser.

interface Entry {
  name: string;
  method: number;
  size: number;
  offset: number;
}

function entries(buf: ArrayBuffer): Entry[] {
  const v = new DataView(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Keine gültige ZIP-/MXL-Datei.');
  const n = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const out: Entry[] = [];
  const dec = new TextDecoder();
  for (let i = 0; i < n && v.getUint32(p, true) === 0x02014b50; i++) {
    const nameLen = v.getUint16(p + 28, true);
    out.push({
      name: dec.decode(new Uint8Array(buf, p + 46, nameLen)),
      method: v.getUint16(p + 10, true),
      size: v.getUint32(p + 20, true),
      offset: v.getUint32(p + 42, true),
    });
    p += 46 + nameLen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}

async function read(buf: ArrayBuffer, e: Entry): Promise<string> {
  const v = new DataView(buf);
  const start = e.offset + 30 + v.getUint16(e.offset + 26, true) + v.getUint16(e.offset + 28, true);
  const data = new Uint8Array(buf, start, e.size);
  if (e.method === 0) return new TextDecoder().decode(data);
  if (e.method !== 8) throw new Error('Unbekanntes Packverfahren in der MXL-Datei.');
  const DS = (globalThis as { DecompressionStream?: new (f: string) => TransformStream<Uint8Array, Uint8Array> }).DecompressionStream;
  if (!DS) throw new Error('Dieser Browser kann .mxl nicht entpacken – bitte die Datei als unkomprimiertes MusicXML (.musicxml) speichern.');
  const stream = new Blob([data]).stream().pipeThrough(new DS('deflate-raw'));
  return new Response(stream).text();
}

/** Die Notendatei aus einer .mxl-Datei als Text. */
export async function mxlToXml(buf: ArrayBuffer): Promise<string> {
  const list = entries(buf);
  let name: string | undefined;
  const container = list.find((e) => e.name === 'META-INF/container.xml');
  if (container) name = /full-path="([^"]+)"/.exec(await read(buf, container))?.[1];
  const entry =
    list.find((e) => e.name === name) ?? list.find((e) => !e.name.startsWith('META-INF/') && /\.(musicxml|xml)$/i.test(e.name));
  if (!entry) throw new Error('In der MXL-Datei wurde keine Notendatei gefunden.');
  return read(buf, entry);
}

export const isZip = (buf: ArrayBuffer) => buf.byteLength > 4 && new DataView(buf).getUint32(0, true) === 0x04034b50;
