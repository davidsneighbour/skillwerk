# X (twitter) manual posting

Part of [`prepare-link`](../SKILL.md). Use this flow only when the user explicitly names Twitter or X.

X's posting API requires a paid developer tier, so this skill never calls it and X/Twitter is not part of the `post` command, the network readiness table, or the default posted-log dedup checks described in SKILL.md. A post that the user published is recorded afterwards (step 5), and `check-posted-log.ts --to x` finds it. Only start this flow when the user explicitly names Twitter or X, for example "post this to twitter" or "post to x" — never offer it as part of the default network list.

Prerequisites: `resources/post-twitter-intent.ts` needs two npm packages in the current project:

* `twitter-text` validates message length with X's weighted-character algorithm. Without it, step 2 exits with a one-line message that asks for `npm install --save-dev twitter-text`.
* `smol-toml` is loaded through the shared Posthaste config loader that the script imports. Without it, step 2 fails with a raw `ERR_MODULE_NOT_FOUND` stack trace for `smol-toml`, not with an install hint.

Before step 2, check whether both packages exist in the current project's `node_modules`. If one is missing, do not install it yourself. Give the user the commands for the missing packages, and wait until they confirm that the install is done:

```bash
npm install -D smol-toml
npm install -D twitter-text
```

1. Check whether the existing draft (`<slug>.md`) already fits in 280 characters including the URL and hashtags. If it does not, write a short variant to:

   ```text
   .posthaste/draft/<slug>/<slug>.twitter.md
   ```

   Keep the `canonicalUrl` (or `finalUrl`) in the text itself — that is the only way an image preview can appear, since the intent link below cannot attach a local file. X only renders a card image if the linked page exposes its own `og:image`/`twitter:image` metadata; if the fetched metadata from step 1 had no `ogImage`, tell the user the tweet will be text-and-link only, with no image preview.

   Do not eyeball the 280-character budget by counting the raw text. X counts length using its own weighted-character algorithm, which the next step validates for real, but the most common trap worth avoiding while drafting is: X auto-detects any bare domain-like substring as a link and always counts it as exactly 23 characters, no matter how long or short it really is. A brand name that happens to read like a domain (e.g. "Footer.design") trips this even when it is only mentioned in prose, not meant as a link — it gets t.co-shortened to 23 characters same as the real URL, which can inflate the total well past what a plain character count suggests. Prefer not repeating the site's own domain-styled name in the body text when the real URL is already in the post.

2. Build the web-intent link:

   ```bash
   node "$POSTHASTE_RESOURCES/post-twitter-intent.ts" \
     --message-file .posthaste/draft/<slug>/<slug>.twitter.md
   ```

   This validates the message with X's own weighted-length algorithm (via the official `twitter-text` package), not a raw character count, and prints JSON with `intentUrl`, `characters` (raw), `weightedLength` (what X actually enforces), `maxChars` (280 by default), `detectedUrls` (every substring X will treat as a link, including accidental domain-like mentions), and `opened`. The script fails if `weightedLength` is over the limit and lists `detectedUrls` in the error so the cause is visible; shorten or reword the `.twitter.md` variant and rerun rather than truncating on its behalf or trusting a manual character count.

3. Ask the user whether to open the link now or just receive it:

   * To open a browser directly, add `--open` to the same command.
   * Otherwise, hand the printed `intentUrl` to the user as a Markdown link so they can open it themselves.

   Either way, the user still has to review the prefilled compose dialog and press "Post" themselves — nothing is published automatically.

4. Do not record anything yet and do not tell the user the post was published. Report only that the intent link was generated (and opened, if requested); the actual publish happens outside this session.

5. When the user sends the URL of the published post, record it so that the duplicate check knows about it. Match it to the article by the source URL of the most recent `.twitter.md` draft in this conversation; if that is not clear, ask which article it belongs to. Then run:

   ```bash
   node "$POSTHASTE_RESOURCES/record-manual-post.ts" \
     --url "<source URL>" --network x \
     --post-url "https://x.com/<user>/status/<id>"
   ```

   The helper accepts `x.com` and `twitter.com` links, stores the post as `https://x.com/<user>/status/<id>` with `manual: true`, and refuses a second record for the same article unless `--force` is given. It never publishes. Then move the folder of the post as described in "Move the posted folder" in SKILL.md.
