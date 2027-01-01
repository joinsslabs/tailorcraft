/** No I, L, O or U, so a code can be read out or copied by hand without mistakes. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LENGTH = 20;

/** 100 random bits: far too many to guess, which is what lets the server hold the locked copy safely. */
export function newCode(): string {
  return formatCode(Array.from(crypto.getRandomValues(new Uint8Array(LENGTH)), (b) => ALPHABET[b & 31]).join(''));
}

const formatCode = (code: string) => code.match(/.{5}/g)!.join('-');

/** Forgives spaces, dashes, lower case and the usual look-alikes. Null when it can't be a code. */
export function readCode(typed: string): string | null {
  const code = typed.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return code.length === LENGTH && [...code].every((c) => ALPHABET.includes(c)) ? formatCode(code) : null;
}

const bytes = (text: string) => new TextEncoder().encode(text);

async function keyFor(code: string, vault: string) {
  const secret = await crypto.subtle.importKey('raw', bytes(code.replace(/-/g, '')), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: bytes(vault), info: bytes('tailorcraftedcv sync 1') },
    secret,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

const through = async (data: BlobPart, stream: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());

function toBase64(data: Uint8Array): string {
  let text = '';
  for (let i = 0; i < data.length; i += 0x8000) text += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return btoa(text);
}

/** Shrinks the work, then locks it with the code. */
export async function lock(value: unknown, code: string, vault: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const packed = await through(bytes(JSON.stringify(value)), new CompressionStream('gzip'));
  const locked = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFor(code, vault), packed));
  const out = new Uint8Array(iv.length + locked.length);
  out.set(iv);
  out.set(locked, iv.length);
  return toBase64(out);
}

/** Null when the code isn't the one it was locked with. */
export async function unlock(data: string, code: string, vault: string): Promise<unknown> {
  const all = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  let packed: ArrayBuffer;
  try {
    packed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12) }, await keyFor(code, vault), all.subarray(12));
  } catch {
    return null;
  }
  return JSON.parse(new TextDecoder().decode(await through(packed, new DecompressionStream('gzip'))));
}
