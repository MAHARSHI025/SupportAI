import { isEmail, isUUID } from 'class-validator';
import { check } from '../support/context';
export function object(x: unknown): asserts x is Record<string, unknown> {
  check(x && typeof x === 'object' && !Array.isArray(x));
}
export function string(x: unknown, max: number) {
  check(typeof x === 'string' && x.length <= max && !x.includes('\0'));
  return x.trim();
}
export function integer(x: unknown) {
  check(typeof x === 'number' && Number.isSafeInteger(x) && x >= 0);
  return x;
}
export function uuid(x: unknown) {
  check(typeof x === 'string' && isUUID(x));
  return x;
}
export function contact(x: unknown) {
  object(x);
  const name = string(x.name, 80) || 'Visitor';
  const email = string(x.email, 254).toLowerCase();
  check(!email || isEmail(email));
  return { name, email };
}
export function attachment(input: unknown) {
  object(input);
  const bytes = input.bytes;
  check(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= 1024 * 1024);
  const name = string(input.name, 100);
  check(/^[\p{L}\p{N} _-]+\.(png|jpg|jpeg|txt)$/iu.test(name));
  const ext = name.split('.').pop()!.toLowerCase();
  let type = 'text/plain';
  if (ext === 'png') {
    check(
      bytes.length > 44 &&
        bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' &&
        bytes.subarray(12, 16).toString() === 'IHDR' &&
        bytes.subarray(-8, -4).toString() === 'IEND',
    );
    type = 'image/png';
  } else if (ext === 'jpg' || ext === 'jpeg') {
    check(
      bytes.subarray(0, 3).toString('hex') === 'ffd8ff' &&
        bytes.subarray(-2).toString('hex') === 'ffd9',
    );
    type = 'image/jpeg';
  } else {
    const text = bytes.toString('utf8');
    check(!text.includes('\0') && Buffer.from(text).equals(bytes) && !/<[a-z!/]/i.test(text));
  }
  return { file: { name, type, size: bytes.length }, content: bytes.toString('base64') };
}
