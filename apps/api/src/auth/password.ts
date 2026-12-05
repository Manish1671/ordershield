import argon2 from "argon2";

// argon2id with the library defaults (64 MiB memory, 3 passes), which meet OWASP's minimums.
export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, { type: argon2.argon2id });
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

/**
 * A real argon2id hash of a random string, computed once. Verifying against it when an email is
 * unknown makes "no such user" take as long as "wrong password", so timing does not reveal
 * which emails have accounts.
 */
let dummyHash: Promise<string> | undefined;
export function dummyPasswordHash(): Promise<string> {
  dummyHash ??= hashPassword(`dummy-${Math.random()}-${Date.now()}`);
  return dummyHash;
}
