# Image requirements for each network

Checked on 2026-12-04. The values in `image-rules.ts` are the source of truth for the helpers; this table explains them. "Verified" means the value comes from the linked official source. Other values are conservative helper budgets.

| Network | Formats (as published by this helper) | Size limit | Aspect ratio | Other | Verified | Source |
| --- | --- | --- | --- | --- | --- | --- |
| Mastodon | JPEG, PNG, GIF | 16 MiB (server default; each instance can differ) | any | Mastodon downscales large images itself | yes | [Posting](https://docs.joinmastodon.org/user/posting/), [Instance](https://docs.joinmastodon.org/entities/Instance/) |
| Bluesky | JPEG, PNG, GIF | 2,000,000 bytes | any | formerly 1 MB | yes | [`app.bsky.embed.images` lexicon](https://github.com/bluesky-social/atproto/blob/main/packages/api/lexicons/app/bsky/embed/images.json) |
| LinkedIn | JPEG, PNG, GIF | 20 MB (Crosspost download limit) | any | fewer than 36,152,320 pixels | yes | [Images API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/images-api) |
| Tumblr | JPEG, PNG, GIF, WebP | 10 MB | any | no official upload limit found | no | [NPF spec](https://github.com/tumblr/docs/blob/master/npf-spec.md) |
| Threads | JPEG, PNG | 8 MB | 1:10 to 10:1 | width scaled to 320-1440 px; public URL needed (`--threads-image-url` or `--image-url`); image posts have no link card | yes | [Threads posts](https://developers.facebook.com/documentation/threads/posts) |
| Facebook Page | JPEG, PNG, GIF | 4 MB | any | helper budget | no | [Page photos](https://developers.facebook.com/docs/graph-api/reference/page/photos) |
| Instagram | JPEG | 8 MB | 4:5 to 1.91:1 | public HTTPS copy of the exact approved file | yes | [IG user media](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media) |
| Discord | JPEG, PNG, GIF, WebP | 20 MiB (default; higher on boosted servers) | any | checked on 2026-12-26; a message with an image has no link preview | yes | [Uploading files](https://docs.discord.com/developers/reference#uploading-files) |

Crosspost (Mastodon, Bluesky, LinkedIn) accepts only PNG, JPEG, and GIF, even where the network accepts more formats.

When a provider changes a limit, update `image-rules.ts`, this table, and the check date together.
