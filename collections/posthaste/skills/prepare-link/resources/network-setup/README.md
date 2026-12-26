# Network setup guides

Use these guides when the readiness check (`--ready`) reports `needs_setup` or `needs_reauth` for a network. Guide the user through one network at a time, in the main conversation. Show the steps of one part, wait until the user says it is done, then continue.

The user types every token, password, and key into the configured dotenv file (`[paths].dotenv`) themselves. Never ask the user to paste a credential into the conversation, and never put credentials in TOML, commits, or issues.

| Network | Guide | What the user gets |
| --- | --- | --- |
| `mastodon` | [mastodon.md](mastodon.md) | Access token from the instance's development settings |
| `bluesky` | [bluesky.md](bluesky.md) | App password |
| `linkedin` | [linkedin.md](linkedin.md) | 60-day access token from the token generator |
| `nostr` | [nostr.md](nostr.md) | Signing key and relay list |
| `reddit` | `refresh-token` skill, `references/reddit.md`, section "Required reddit app setup" | Reddit app, then a refresh token from the helper |
| `threads` | `refresh-token` skill, `references/threads.md`, section "Required threads app setup" | Meta app with the Threads API, then a long-lived token from the helper |
| `tumblr` | `refresh-token` skill, `references/tumblr.md`, section "Required tumblr app setup" | Tumblr app, then access and refresh tokens from the helper |
| `facebook`, `instagram` | [meta.md](meta.md) | Page access token, Page ID, and Instagram account ID |
| `discord` | [discord.md](discord.md) | Webhook URL of one channel |

Variable names in the guides are the defaults. A project can rename them in `[networks.<network>.env]`; the readiness check shows the names that the project uses.

After each network, run the check for that network only:

```bash
node "$POSTHASTE_RESOURCES/post-crosspost.ts" --ready --to <network>
```

Screens change. Steps marked **(unverified)** could not be checked against an official source; if a screen looks different, follow what it shows and tell the user.
