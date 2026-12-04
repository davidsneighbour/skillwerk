# Nostr setup

<!-- cspell:words nsec npub -->

Checked on 2026-12-04 against the [Crosspost README](https://github.com/humanwhocodes/crosspost).

Nostr needs no account on a server. You need the private key of your Nostr identity and a list of relays.

## What you have at the end

| Variable | Value |
| --- | --- |
| `NOSTR_PRIVATE_KEY` | Private key as 64 hexadecimal characters or as an `nsec1...` key |
| `NOSTR_RELAYS` | Comma-separated relay URLs, each starting with `wss://`, for example `wss://relay.example,wss://relay2.example`. No quotes around each relay. |

## Steps

1. Export the private key from the Nostr client that holds your identity. Clients often show it as `nsec1...`; that form works as it is. Do not use the public key (`npub1...`). Never paste the private key into a website or the chat.
2. Put the key into `NOSTR_PRIVATE_KEY`, without quotes.
3. List the relays that your client publishes to, and put them into `NOSTR_RELAYS`. Use only `wss://` URLs.

Anyone with the private key can post as you. Keep the dotenv file private (`0600`).

## Check

```bash
node "$POSTHASTE_RESOURCES/post-crosspost.ts" --ready --to nostr
```

The check validates the key and reads from each relay without signing. It passes when at least one relay can be read and warns about the others, for example a relay that requires authentication. It cannot prove that a relay accepts your posts. Remove relays that fail every time, so that each post goes where you expect.
