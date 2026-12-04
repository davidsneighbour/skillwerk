# Meta publishing setup

This guide gets the three values that the `facebook` and `instagram` adapters need. Do the parts in order. Each step says what to open, what to click, and what to copy.

Checked against Meta's documentation on 2026-12-04 (Graph API v27.0). Steps marked **(unverified)** describe screens that could not be checked; if a screen looks different, follow the linked Meta help article instead.

## What you have at the end

| Variable | Value | Used by |
| --- | --- | --- |
| `FACEBOOK_PAGE_ACCESS_TOKEN` | Long-lived Page access token | `facebook`, `instagram` |
| `FACEBOOK_PAGE_ID` | Numeric ID of the Page | `facebook`, `instagram` |
| `INSTAGRAM_USER_ID` | Numeric ID of the Instagram professional account linked to that Page | `instagram` |
| `META_GRAPH_API_VERSION` | Optional, for example `v27.0` | both |

These are the default names. A project can rename them in `[networks.facebook.env]` and `[networks.instagram.env]`; the readiness check (`--ready`) reports the names that the project uses, for example `SAMUI_FACEBOOK_PAGE_ID`.

Put the values in the configured dotenv file (`[paths].dotenv`, for example `.posthaste/.env`), never in TOML, chat, commits, or issues. Type or paste them into the file yourself. The agent must never ask you to paste a token into the conversation.

A Threads authorisation does not give access to Facebook or Instagram. These are separate permissions, even when the same Meta account owns both.

## Part 1: link the professional account

Instagram publishing through a Facebook Page needs "An Instagram Business Account or Instagram Creator Account" and "A Facebook Page connected to that account" ([Meta: get started](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/get-started)). Skip this part if you only publish to Facebook.

1. **Switch to a professional account (unverified).** In the Instagram app, open your profile, then the menu, then the account settings, and look for the account type setting to switch to a professional account. Choose Business or Creator. Meta help: [switch to a professional account](https://help.instagram.com/502981923235522).
2. **Link it to the Page (unverified).** Open the Facebook Page as its admin. In the Page settings, find "Linked accounts" (or the Instagram section), choose Instagram, and connect the account. You can also link the account in Meta Business Suite settings. Meta help: [connect an Instagram account to a Page](https://help.instagram.com/570895513091465).
3. **Check your Page access.** The Facebook user who does the next parts must be able to create content on the Page (the `CREATE_CONTENT` task; full control or admin access also works). Part 3 shows the tasks for each Page.

## Part 2: create the app

1. Open [developers.facebook.com/apps/creation](https://developers.facebook.com/apps/creation/) and sign in with the Facebook account that manages the Page.
2. **App details:** enter an app name (for example "Posthaste publishing") and a contact email. Click **Next**.
3. **Use cases:** select **Manage everything on your Page**. Do not select "Authenticate and request data from users with Facebook Login"; Meta marks it as incompatible with the Page use case. Use cases cannot be removed later, so check before you continue. Click **Next**.
4. **Business:** connect a business portfolio if you have one, or select **I don't want to connect a business portfolio yet.** Click **Next**.
5. **Requirements** and **Overview:** read them, click **Next**, then **Go to dashboard**.
6. **Add Instagram (Instagram only, unverified):** in the app dashboard, add the Instagram product and choose **Instagram API setup with Facebook login** ([Meta: overview](https://developers.facebook.com/documentation/instagram-platform/overview)). If the dashboard shows Instagram as a use case to add instead, add that one.
7. Keep the app in development. You do not need App Review: "If your app only serves your Instagram professional account or an account you manage, Standard Access is all your app needs" ([Meta: overview](https://developers.facebook.com/documentation/instagram-platform/overview)). App Review is only needed for people without a role on the app.

If you already have a Threads app, create this separate app anyway unless its dashboard offers the Page use case. Do not assume a Threads app can be extended.

## Part 3: get the token and IDs

Use the [Graph API Explorer](https://developers.facebook.com/tools/explorer/). It shows tokens on screen; copy them straight into the dotenv file.

1. **Select the app.** In the **Meta App** list (top right), select the app from Part 2. In **User or Page**, select **User Token**.
2. **Add permissions.** In the permissions list, add:
   * for Facebook: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`
   * for Instagram, also: `instagram_basic`, `instagram_content_publish`
   * keep `business_management` if the use case added it
3. **Generate the token.** Click the button that generates or gets the access token. In the Facebook dialog, select the intended Page and, for Instagram, the intended Instagram account. If you skip a Page here, it will not appear in step 5.
4. **Make it long-lived.** A User token from the Explorer is short-lived. Exchange it for a long-lived User token, which "generally lasts about 60 days" ([Meta: long-lived tokens](https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived)). Either use the "Extend Access Token" button in the [Access Token Debugger](https://developers.facebook.com/tools/debug/accesstoken/) **(unverified)**, or run the documented request in your own terminal, not through the agent, because it contains the app secret (App settings > Basic):

   ```text
   GET https://graph.facebook.com/v27.0/oauth/access_token?grant_type=fb_exchange_token&client_id=<APP_ID>&client_secret=<APP_SECRET>&fb_exchange_token=<SHORT_LIVED_USER_TOKEN>
   ```

   Meta says: "Make this call from your server, not a client." Do not save this command in shell history; for example, start it with a space if your shell ignores such lines.
5. **Find the Page.** Paste the long-lived User token into the Explorer's token field and run:

   ```text
   GET me/accounts?fields=id,name,tasks,access_token
   ```

   Find the intended Page by `name` and `id`. Check that `tasks` contains `CREATE_CONTENT`. Copy `id` into `FACEBOOK_PAGE_ID` and `access_token` into `FACEBOOK_PAGE_ACCESS_TOKEN`. Meta says long-lived Page tokens "do not have an expiration date and only expire or are invalidated under certain conditions", for example a password change or removed permissions.
6. **Find the Instagram account (Instagram only).** Run, with the Page ID from step 5:

   ```text
   GET <FACEBOOK_PAGE_ID>?fields=instagram_business_account{id,username}
   ```

   Check that `username` is the intended account. Copy `instagram_business_account.id` into `INSTAGRAM_USER_ID`. If the field is missing, Part 1 is not complete.
7. **Optional check.** Paste the Page token into the [Access Token Debugger](https://developers.facebook.com/tools/debug/accesstoken/) and check its app, its permissions, and that it does not expire **(unverified screen)**.

## Part 4: check without publishing

Run from the project root:

```bash
node "$POSTHASTE_RESOURCES/post-crosspost.ts" --ready --to facebook,instagram
```

Both networks must be `ready`. The online check confirms that the token belongs to `FACEBOOK_PAGE_ID` and that `INSTAGRAM_USER_ID` is the account linked to that Page. It does not prove publish permissions; the first real post does.

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `me/accounts` returns no Page or the wrong Pages | The Page was not selected in the dialog, or the user cannot manage it | Generate the User token again (Part 3, step 3) and select the Page. An empty list does not prove that you have no Pages. |
| Check says "different Facebook Page" | The token is a User token, or a token of another Page | Use the `access_token` of the intended Page from `me/accounts`. |
| Check says "not linked to the configured Facebook Page" | Wrong `INSTAGRAM_USER_ID`, or the account is not linked | Repeat Part 3, step 6; complete Part 1. |
| `code 190` | Token expired or invalidated | Repeat Part 3 from step 3. |
| `code 10` or `code 200` | A permission is missing | Add it in Part 3, step 2, and generate the token again. If your user has a role in a Business Manager that owns the Page, Meta's content-publishing page also lists `ads_management` and `ads_read`; add them only if publishing fails without them. |
| Instagram rejects the image | Not a JPEG, over 8 MB, or aspect ratio outside 4:5 to 1.91:1 | Make an approved version with `prepare-image.ts` and host the exact file publicly. |

Instagram allows 100 API-published posts in a moving 24-hour period ([Meta: content publishing](https://developers.facebook.com/documentation/instagram-platform/content-publishing)).
