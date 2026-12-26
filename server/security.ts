import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export const newToken = () => randomBytes(32).toString("base64url");
/** Only hashes are stored, so a copy of the database can't be used to sign in. */
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const COST = { N: 2 ** 15, r: 8, p: 3 };

const derive = (password: string, salt: Buffer, { N, r, p }: typeof COST) =>
  new Promise<Buffer>((resolve, reject) => scrypt(password.normalize("NFKC"), salt, 32, { N, r, p, maxmem: 64 * 1024 * 1024 }, (error, key) => (error ? reject(error) : resolve(key))));

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return ["scrypt", COST.N, COST.r, COST.p, salt.toString("base64"), (await derive(password, salt, COST)).toString("base64")].join("$");
}

let decoy: Promise<string> | undefined;
/** Does the same work when there is no such user, so timing doesn't reveal who has an account. */
export async function checkPassword(password: string, stored?: string) {
  const [, N, r, p, salt, key] = (stored ?? (await (decoy ??= hashPassword("decoy")))).split("$");
  const expected = Buffer.from(key, "base64");
  const actual = await derive(password, Buffer.from(salt, "base64"), { N: Number(N), r: Number(r), p: Number(p) });
  return timingSafeEqual(actual, expected) && stored !== undefined;
}

/** Counts attempts in memory. A restart clears it, which is fine for one server. */
export class Limiter {
  private seen = new Map<string, { count: number; until: number }>();
  constructor(private limit: number, private windowMs: number, private now: () => number) {}
  /** Records an attempt. False when there have been too many. */
  allow(key: string) {
    const at = this.now();
    if (this.seen.size > 10_000) for (const [k, v] of this.seen) if (v.until <= at) this.seen.delete(k);
    const entry = this.seen.get(key);
    if (!entry || entry.until <= at) {
      this.seen.set(key, { count: 1, until: at + this.windowMs });
      return true;
    }
    return ++entry.count <= this.limit;
  }
  clear(key: string) {
    this.seen.delete(key);
  }
}
