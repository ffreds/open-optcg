import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";

const utf8 = new TextEncoder();

// Uses process.getBuiltinModule (not import) so the browser bundle omits node: specifiers, verified against a known digest before use.
const nativeCrypto = ((): typeof import("node:crypto") | undefined => {
  try {
    if (
      typeof process === "undefined" ||
      typeof process.getBuiltinModule !== "function"
    )
      return undefined;
    const candidate = process.getBuiltinModule("node:crypto");
    const digest = candidate.createHash("sha256").update("abc", "utf8");
    return digest.digest("hex") ===
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
      ? candidate
      : undefined;
  } catch {
    return undefined;
  }
})();

export function sha256Bytes(value: string): Uint8Array {
  if (nativeCrypto)
    return new Uint8Array(
      nativeCrypto.createHash("sha256").update(value, "utf8").digest(),
    );
  return sha256(utf8.encode(value));
}

export function sha256Hex(value: string): string {
  if (nativeCrypto)
    return nativeCrypto
      .createHash("sha256")
      .update(value, "utf8")
      .digest("hex");
  return bytesToHex(sha256(utf8.encode(value)));
}

export function sha256HexPortable(value: string): string {
  return bytesToHex(sha256(utf8.encode(value)));
}
