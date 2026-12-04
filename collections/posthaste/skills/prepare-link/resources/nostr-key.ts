/**
 * Nostr key and relay helpers for the credential checks. Crosspost accepts
 * the private key as 64 hex characters or as a bech32 `nsec1` key (NIP-19).
 * Diagnostics never contain key material.
 */
// cspell:ignore nsec npub polymod bech

// cspell:disable-next-line
const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const GENERATOR = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
/** Order of the secp256k1 group: a private key must be in 1..n-1. */
const CURVE_ORDER = BigInt(
  "0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141",
);

function polymod(values: number[]): number {
  let checksum = 1;
  for (const value of values) {
    const top = checksum >>> 25;
    checksum = ((checksum & 0x1ffffff) << 5) ^ value;
    for (let bit = 0; bit < 5; bit += 1)
      if ((top >>> bit) & 1) checksum ^= GENERATOR[bit] ?? 0;
  }
  return checksum >>> 0;
}

/** Decode a bech32 (BIP-173) string. Returns undefined when it is invalid. */
export function decodeBech32(
  input: string,
): { prefix: string; bytes: Uint8Array } | undefined {
  if (input !== input.toLowerCase() && input !== input.toUpperCase())
    return undefined;
  const value = input.toLowerCase();
  const separator = value.lastIndexOf("1");
  if (separator < 1 || separator + 7 > value.length || value.length > 1000)
    return undefined;
  const prefix = value.slice(0, separator);
  const data: number[] = [];
  for (const char of value.slice(separator + 1)) {
    const index = CHARSET.indexOf(char);
    if (index < 0) return undefined;
    data.push(index);
  }
  const expanded = [
    ...[...prefix].map((char) => char.charCodeAt(0) >> 5),
    0,
    ...[...prefix].map((char) => char.charCodeAt(0) & 31),
  ];
  if (polymod([...expanded, ...data]) !== 1) return undefined;

  // Convert 5-bit groups to bytes; leftover bits must be zero padding.
  const bytes: number[] = [];
  let accumulator = 0;
  let bits = 0;
  for (const group of data.slice(0, -6)) {
    accumulator = (accumulator << 5) | group;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((accumulator >> bits) & 0xff);
    }
  }
  if (bits >= 5 || (accumulator & ((1 << bits) - 1)) !== 0) return undefined;
  return { prefix, bytes: Uint8Array.from(bytes) };
}

export type NostrKeyCheck =
  | { ok: true; hex: string }
  | { ok: false; error: string };

/** Accept a private key as 64 hex characters or as nsec1, in the valid range. */
export function checkNostrPrivateKey(value: string): NostrKeyCheck {
  const trimmed = value.trim();
  let hex: string | undefined;
  if (/^[a-f0-9]{64}$/iu.test(trimmed)) hex = trimmed.toLowerCase();
  else if (/^npub1/iu.test(trimmed))
    return {
      ok: false,
      error:
        "This is the public key (npub1...). Use the private key: nsec1... or 64 hex characters.",
    };
  else if (/^nsec1/iu.test(trimmed)) {
    const decoded = decodeBech32(trimmed);
    if (!decoded || decoded.prefix !== "nsec" || decoded.bytes.length !== 32)
      return {
        ok: false,
        error:
          "The nsec1 key is not valid (checksum or length). Copy it again from your Nostr client.",
      };
    hex = Buffer.from(decoded.bytes).toString("hex");
  } else
    return {
      ok: false,
      error:
        "Use the private key as 64 hex characters or as an nsec1... key, without quotes.",
    };
  const scalar = BigInt(`0x${hex}`);
  if (scalar === 0n || scalar >= CURVE_ORDER)
    return { ok: false, error: "The private key is outside the valid range." };
  return { ok: true, hex };
}

/** Check NOSTR_RELAYS: comma-separated wss:// URLs, no quotes around items. */
export function relayListError(value: string): string | undefined {
  const items = value.split(",").map((relay) => relay.trim());
  if (items.some((relay) => /^["']|["']$/u.test(relay)))
    return 'Remove the quotes around each relay. Write NOSTR_RELAYS=wss://relay.one,wss://relay.two (quotes only around the whole value, if at all), not "wss://relay.one","wss://relay.two".';
  if (items.some((relay) => relay === ""))
    return "Remove the empty item: the list has two commas in a row or a comma at the end.";
  const bad = items.filter((relay) => {
    try {
      const url = new URL(relay);
      return (
        url.protocol !== "wss:" ||
        !url.hostname ||
        Boolean(url.username) ||
        Boolean(url.password)
      );
    } catch {
      return true;
    }
  });
  if (bad.length > 0)
    return `Each comma-separated relay must be a wss:// URL without a user name or password (${bad.length} of ${items.length} are not).`;
  return undefined;
}

/** Safe name of a relay for diagnostics: the host only. */
export function relayHost(relay: string): string {
  try {
    return new URL(relay).host;
  } catch {
    return "(unreadable relay URL)";
  }
}
