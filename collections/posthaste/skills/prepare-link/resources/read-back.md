# Read posts back

Part of [`prepare-link`](../SKILL.md). Run this after a publish. It never publishes.

A successful publish call means only that the network accepted the request. After publishing, read the posts back and report the result for each network separately from the publish result:

```bash
node "$POSTHASTE_RESOURCES/post-crosspost.ts" --verify \
  --source-url "<source URL>" --canonical-url "<canonical URL>"
```

`--verify` takes the latest logged post per network for the article (limit it with `--to`), reads it through the network's API, and prints JSON. It never publishes, retries, or removes a record. Each network gets one status:

* `verified`: the post exists, belongs to the configured account, contains the article link, and every image has alt text.
* `ambiguous`: the post was not found (deleted, not public, or a wrong ID), or it belongs to another account, has no article link, or has an image without alt text. Check the account before you do anything; never post again only because of this status.
* `unverified`: the read failed, for example because of a network error or an expired token. The post can still exist.
* `submitted`: the network has no read-back. LinkedIn allows reading member posts only to approved partners; X and Patreon posts are recorded by hand. Records without a post URL are also `submitted`.

What each network reads:

| Network | Read | Account check |
| --- | --- | --- |
| Mastodon | `GET /api/v1/statuses/:id` | status account equals `verify_credentials` |
| Bluesky | `getPosts` on `public.api.bsky.app`, by DID | author DID equals the resolved `BLUESKY_IDENTIFIER` |
| Threads | media fields `owner`, `text`, `link_attachment_url`, `alt_text`, `permalink` | owner equals `THREADS_USER_ID` |
| Tumblr | `GET /v2/blog/{blog}/posts/{id}` (NPF blocks) | read from the configured blog |
| Reddit | `GET /api/info` (needs the `read` scope) | author equals `/api/v1/me`, subreddit equals `REDDIT_SUBREDDIT` |
| Facebook | post fields `permalink_url`, `message`, `from`, and `/attachments` | `from` equals `FACEBOOK_PAGE_ID` |
| Instagram | media fields `media_type`, `permalink`, `owner`, `alt_text` | owner equals `INSTAGRAM_USER_ID`; captions have no links, so the link is not checked |
| Nostr | `REQ` by event ID on each relay in `NOSTR_RELAYS` | event `pubkey` equals the public key of `NOSTR_PRIVATE_KEY` |
| Discord | `GET /webhooks/{id}/{token}/messages/{message}` | message `webhook_id` equals the ID in `DISCORD_WEBHOOK_URL` |

Reddit refuses the read with HTTP 403 when the grant has no `read` scope; the result then names the `refresh-token --network reddit` command with the right scopes.

`--record` appends one line with the results to the posted log. That line has a `verification` object and no `networks` object, so the duplicate check ignores it. The exit code is 3 when a network is `ambiguous` or `unverified`. Report:

```text
Read back:
- mastodon: verified <public URL>
- reddit: unverified (<reason>)
- linkedin: submitted
```
