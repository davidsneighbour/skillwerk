# LinkedIn setup

<!-- cspell:words userinfo -->

Checked on 2026-12-04 against the [Crosspost README](https://github.com/humanwhocodes/crosspost), Microsoft's [developer portal tools](https://learn.microsoft.com/en-us/linkedin/shared/authentication/developer-portal-tools), [Share on LinkedIn](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/share-on-linkedin), and [authorization code flow](https://learn.microsoft.com/en-us/linkedin/shared/authentication/authorization-code-flow) pages.

## What you have at the end

| Variable | Value |
| --- | --- |
| `LINKEDIN_ACCESS_TOKEN` | Member access token with the scopes `openid`, `profile`, and `w_member_social` |

The token lasts 60 days: "Currently, all access tokens are issued with a 60-day lifespan." Refresh tokens are only "available for a limited set of partners", so plan to repeat part 2 every two months. Put a reminder in your calendar.

## Part 1: create the app (once)

1. Open [linkedin.com/developers/apps](https://www.linkedin.com/developers/apps) and click **Create app**.
2. Fill in the app details (name, the LinkedIn Page that the app belongs to, logo, and terms; **unverified** field list) and click **Create app**.
3. Open the **Settings** tab. Next to the LinkedIn Page, click **Verify** and open the generated link as a Page admin to confirm the Page.
4. Open the **Products** tab. Request access to **Share on LinkedIn** (gives `w_member_social`) and **Sign In with LinkedIn using OpenID Connect** (gives `openid` and `profile`).

## Part 2: get a token (every 60 days)

1. Open the [token generator](https://www.linkedin.com/developers/tools/oauth/token-generator) (developer portal, **OAuth 2.0 tools**, **Create token**).
2. Select the app from part 1.
3. Select the scopes `openid`, `profile`, and `w_member_social`.
4. Click **Request access token**, then **Allow** on the LinkedIn page.
5. Click **Copy token** and paste it into `LINKEDIN_ACCESS_TOKEN` in the dotenv file.

## Check

```bash
node "$POSTHASTE_RESOURCES/post-crosspost.ts" --ready --to linkedin
```

The check reads `/v2/userinfo`. If it fails with HTTP 401 or "Failed to retrieve person URN", the token expired or lacks `openid` and `profile`: repeat part 2.
