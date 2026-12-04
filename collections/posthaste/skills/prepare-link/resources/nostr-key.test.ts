import assert from "node:assert/strict";
import test from "node:test";
import {
  checkTargetsDetailed,
  credentialRule,
  type RelayConnect,
  readRelay,
} from "./credential-check.ts";
import {
  checkNostrPrivateKey,
  decodeBech32,
  relayHost,
  relayListError,
} from "./nostr-key.ts";

// cspell:ignore nsec npub bech EOSE
// Test vector from NIP-19 (public test key, not a real account).
const NIP19_HEX =
  "67dea2ed018072d675f5415ecfaed7d2597555e202d85b3d65ea4e58d2d92ffa";
// cspell:disable
const NIP19_NSEC =
  "nsec1vl029mgpspedva04g90vltkh6fvh240zqtv9k0t9af8935ke9laqsnlfe5";
// cspell:enable

test("nsec1 keys decode to the same hex as NIP-19 shows", () => {
  const decoded = decodeBech32(NIP19_NSEC);
  assert.equal(decoded?.prefix, "nsec");
  assert.equal(Buffer.from(decoded?.bytes ?? []).toString("hex"), NIP19_HEX);
  assert.deepEqual(checkNostrPrivateKey(NIP19_NSEC), {
    ok: true,
    hex: NIP19_HEX,
  });
  assert.deepEqual(checkNostrPrivateKey(NIP19_HEX.toUpperCase()), {
    ok: true,
    hex: NIP19_HEX,
  });
});

test("invalid keys get a specific message without key material", () => {
  const broken = `${NIP19_NSEC.slice(0, -1)}q`;
  const cases: [string, RegExp][] = [
    [broken, /checksum or length/u],
    ["npub1abcdef", /public key/u],
    [`"${NIP19_HEX}"`, /without quotes/u],
    ["0".repeat(64), /valid range/u],
    ["f".repeat(64), /valid range/u],
  ];
  for (const [value, expected] of cases) {
    const result = checkNostrPrivateKey(value);
    assert.equal(result.ok, false, value);
    if (!result.ok) {
      assert.match(result.error, expected);
      assert.ok(!result.error.includes(value), "no key material");
    }
  }
  assert.match(
    credentialRule("nostr", "private_key", "npub1abcdef").error ?? "",
    /public key/u,
  );
  assert.deepEqual(credentialRule("nostr", "private_key", NIP19_NSEC), {});
});

test("relay lists reject quotes around each item with the fix", () => {
  assert.match(
    relayListError('"wss://a.example","wss://b.example"') ?? "",
    /Remove the quotes around each relay/u,
  );
  assert.match(
    relayListError("wss://a.example,,wss://b.example") ?? "",
    /empty item/u,
  );
  assert.match(
    relayListError("wss://a.example,https://b.example") ?? "",
    /1 of 2/u,
  );
  assert.equal(relayListError("wss://a.example, wss://b.example/"), undefined);
  assert.equal(
    relayHost("wss://user:secret@relay.example/path"),
    "relay.example",
  );
});

/** A fake relay that replies with the given messages after the REQ. */
function fakeRelays(
  behaviour: Record<string, unknown[][] | "error" | "silent">,
): RelayConnect {
  return (url) => {
    const socket = {
      onopen: undefined as (() => void) | undefined,
      onerror: undefined as (() => void) | undefined,
      onclose: undefined as (() => void) | undefined,
      onmessage: undefined as ((event: { data: string }) => void) | undefined,
      send() {
        const plan = behaviour[url];
        if (Array.isArray(plan))
          for (const message of plan)
            queueMicrotask(() =>
              socket.onmessage?.({ data: JSON.stringify(message) }),
            );
      },
      close() {},
    };
    queueMicrotask(() => {
      if (behaviour[url] === "error") socket.onerror?.();
      else socket.onopen?.();
    });
    return socket as unknown as WebSocket;
  };
}

test("readRelay tells readable, auth-required, and failed relays apart", async () => {
  const connect = fakeRelays({
    "wss://ok.example": [
      ["AUTH", "challenge"],
      ["EOSE", "posthaste-check"],
    ],
    "wss://auth.example": [
      ["CLOSED", "posthaste-check", "auth-required: sign in"],
    ],
    "wss://down.example": "error",
    "wss://quiet.example": [["AUTH", "challenge"]],
  });
  assert.equal(
    (await readRelay("wss://ok.example", connect)).state,
    "readable",
  );
  const auth = await readRelay("wss://auth.example", connect);
  assert.equal(auth.state, "auth-required");
  assert.match(auth.detail, /auth-required: sign in/u);
  assert.equal(
    (await readRelay("wss://down.example", connect)).state,
    "failed",
  );
  const quiet = await readRelay("wss://quiet.example", connect, 20);
  assert.equal(quiet.state, "auth-required");
});

test("Nostr passes with one readable relay and warns about the others", async () => {
  const connect = fakeRelays({
    "wss://ok.example": [["EOSE", "posthaste-check"]],
    "wss://down.example": "error",
  });
  const passing = await checkTargetsDetailed(
    [
      {
        network: "nostr",
        credentials: {
          private_key: NIP19_NSEC,
          relays: "wss://ok.example,wss://down.example",
        },
      },
    ],
    fetch,
    connect,
  );
  assert.deepEqual(passing.failures, []);
  assert.deepEqual(passing.warnings, [
    "nostr: relay down.example: connection failed",
  ]);

  const failing = await checkTargetsDetailed(
    [
      {
        network: "nostr",
        credentials: {
          private_key: NIP19_NSEC,
          relays: "wss://down.example",
        },
      },
    ],
    fetch,
    connect,
  );
  assert.equal(failing.failures.length, 1);
  assert.match(
    failing.failures[0] ?? "",
    /^nostr: Nostr: no relay could be read \(down\.example: connection failed\)/u,
  );
  assert.ok(!(failing.failures[0] ?? "").includes(NIP19_NSEC));
});
