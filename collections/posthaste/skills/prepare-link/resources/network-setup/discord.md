# Discord setup

Checked on 2026-12-26 against the [Discord webhook reference](https://docs.discord.com/developers/resources/webhook) and the [Crosspost README](https://github.com/humanwhocodes/crosspost), which describes the menu names.

Posthaste posts to one Discord channel through a webhook. You need no bot and no developer app, but you need the "Manage Webhooks" permission on the server.

## What you have at the end

| Variable | Value |
| --- | --- |
| `DISCORD_WEBHOOK_URL` | Complete webhook URL: `https://discord.com/api/webhooks/<id>/<token>` |

The URL is the credential: everyone who has it can post to the channel. Never paste it into the conversation, a TOML file, a commit, or an issue.

## Steps

1. In Discord, open the server and click its name, then **Server Settings**.
2. Open **Integrations**, then **Webhooks**.
3. Click **New Webhook**. Enter the name and select the picture that the posts show.
4. Select the channel. Use a text or announcement channel. Forum and media channels do not work, because each post there needs a thread.
5. Click **Copy Webhook URL**, and save the changes.
6. Put the URL into `DISCORD_WEBHOOK_URL` in the dotenv file. Do not add anything to it, such as `?wait=true`.

## Different channels

One webhook posts to one channel. To use another channel in a project, set `DISCORD_WEBHOOK_URL` in the `.env` file of that project. It overrides the value in `~/.env`.

## Check

```bash
node "$POSTHASTE_RESOURCES/post-crosspost.ts" --ready --to discord
```

The check reads the webhook and posts nothing.

| Symptom | Fix |
| --- | --- |
| The webhook was deleted or its URL is invalid | Create a new webhook and replace the URL. |
| The webhook belongs to a forum or media channel | Create a webhook for a text channel. Only a real post shows this error. |
| Rate limit reached | Wait some seconds, then try again. |

If the URL becomes public, delete the webhook in **Integrations** and create a new one.
