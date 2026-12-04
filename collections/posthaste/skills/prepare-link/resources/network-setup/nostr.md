# Nostr setup

<!-- cspell:words nsec -->

Checked on 2026-12-04 against the [Crosspost README](https://github.com/humanwhocodes/crosspost).

Nostr needs no account on a server. You need the private key of your Nostr identity and a list of relays.

## What you have at the end

| Variable | Value |
| --- | --- |
| `NOSTR_PRIVATE_KEY` | Private key as 64 hexadecimal characters |
| `NOSTR_RELAYS` | Comma-separated relay URLs, each starting with `wss://`, for example `wss://relay.example,wss://relay2.example`. No quotes around each relay. |

## Steps

1. Export the private key from the Nostr client that holds your identity. Clients often show it as `nsec1...`. The readiness check accepts only the 64-character hex form, so convert an `nsec1` key to hex with a tool on your own computer. Never paste the key into a website or the chat.
2. Put the hex key into `NOSTR_PRIVATE_KEY`.
3. List the relays that your client publishes to, and put them into `NOSTR_RELAYS`. Use only `wss://` URLs.

Anyone with the private key can post as you. Keep the dotenv file private (`0600`).

## Check

```bash
node "$POSTHASTE_RESOURCES/post-crosspost.ts" --ready --to nostr
```

The check validates the key format and reads from each relay without signing. It cannot prove that a relay accepts your posts.
