import assert from "node:assert/strict";
import test from "node:test";
import {
  checkTargets,
  credentialRule,
  explainFailure,
  failureCode,
} from "./credential-check.ts";
import { parseWebhookUrl, publishDiscord } from "./discord-api.ts";
import { classifyNetwork, expiryState } from "./readiness.ts";
import { verifyPost } from "./verify-posts.ts";

const TOKEN = "fixture-Token_do-not-print";
const URL_VALUE = `https://discord.com/api/webhooks/123/${TOKEN}`;
const ENDPOINT = `https://discord.com/api/v10/webhooks/123/${TOKEN}`;
const ARTICLE = "https://example.com/article";
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

interface Call {
  url: string;
  init: RequestInit | undefined;
}

/** A fetch stub that answers in order and records the calls. */
function answers(...replies: [number, unknown][]) {
  const calls: Call[] = [];
  const request = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    const [status, body] = replies[calls.length - 1] ?? [500, {}];
    return new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return { calls, request };
}

const form = (call: Call | undefined) => call?.init?.body as FormData;
const payload = (call: Call | undefined) =>
  JSON.parse(String(form(call).get("payload_json"))) as Record<string, unknown>;

test("only complete Discord webhook URLs are accepted", () => {
  for (const value of [
    URL_VALUE,
    `https://discordapp.com/api/webhooks/123/${TOKEN}`,
    `https://ptb.discord.com/api/v10/webhooks/123/${TOKEN}`,
  ]) {
    assert.equal(parseWebhookUrl(value)?.endpoint, ENDPOINT);
    assert.deepEqual(credentialRule("discord", "webhook_url", value), {});
  }
  for (const value of [
    `http://discord.com/api/webhooks/123/${TOKEN}`,
    `https://discord.com.example/api/webhooks/123/${TOKEN}`,
    `https://example.com/https://discord.com/api/webhooks/123/${TOKEN}`,
    `https://user@discord.com/api/webhooks/123/${TOKEN}`,
    "https://discord.com/api/webhooks/123",
    `${URL_VALUE}?wait=true`,
    `${URL_VALUE}/../../users`,
  ]) {
    assert.equal(parseWebhookUrl(value), undefined, value);
    const { error } = credentialRule("discord", "webhook_url", value);
    assert.match(error ?? "", /Copy Webhook URL/u);
    assert.ok(!error?.includes(TOKEN));
  }
});

test("a text post waits for Discord, blocks mentions, and returns the link", async () => {
  const { calls, request } = answers(
    [200, { id: "9", channel_id: "8" }],
    [200, { id: "123", guild_id: "7" }],
  );
  const message = `@everyone New post ${ARTICLE}`;
  const result = await publishDiscord(
    { webhookUrl: URL_VALUE, message },
    request,
  );
  assert.deepEqual(result, {
    network: "discord",
    url: "https://discord.com/channels/7/8/9",
    id: "9",
    warnings: [],
  });
  assert.equal(calls[0]?.url, `${ENDPOINT}?wait=true`);
  assert.equal(calls[0]?.init?.method, "POST");
  assert.equal(calls[0]?.init?.redirect, "error");
  assert.deepEqual(payload(calls[0]), {
    content: message,
    allowed_mentions: { parse: [] },
  });
});

test("an image is attached with alt text and without a link preview", async () => {
  const { calls, request } = answers(
    [200, { id: "9", channel_id: "8" }],
    [200, { guild_id: "7" }],
  );
  await publishDiscord(
    {
      webhookUrl: URL_VALUE,
      message: ARTICLE,
      image: { data: PNG, alt: "A chart" },
    },
    request,
  );
  const body = payload(calls[0]);
  assert.deepEqual(body.attachments, [
    { id: 0, filename: "image.png", description: "A chart" },
  ]);
  assert.equal(body.flags, 4);
  const file = form(calls[0]).get("files[0]") as File;
  assert.equal(file.name, "image.png");
  assert.equal(file.type, "image/png");
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), PNG);
});

test("a published post without a readable link is not a failure", async () => {
  const { request } = answers([200, { id: "9", channel_id: "8" }], [500, {}]);
  const result = await publishDiscord(
    { webhookUrl: URL_VALUE, message: "x" },
    request,
  );
  assert.equal(result.url, "unknown");
  assert.equal(result.id, "9");
  assert.equal(result.warnings.length, 1);
});

test("a failed post is sent once and never shows the webhook URL", async () => {
  const cases: [number, number, RegExp, string][] = [
    [404, 10015, /deleted or its URL is invalid/u, "auth"],
    [401, 50027, /deleted or its URL is invalid/u, "auth"],
    [400, 220001, /forum or media channel/u, "unknown"],
    [429, 0, /rate limit/u, "rate-limit"],
  ];
  for (const [status, code, expected, category] of cases) {
    const { calls, request } = answers([
      status,
      { code, message: `private ${TOKEN}` },
    ]);
    const error = await publishDiscord(
      { webhookUrl: URL_VALUE, message: "x" },
      request,
    ).catch((caught: unknown) => caught as Error);
    assert.ok(error instanceof Error);
    assert.equal(calls.length, 1);
    // The coordinator sees the line that the script prints.
    const printed = `Error: ${error.message}`;
    const text = explainFailure("discord", printed);
    assert.match(text, expected);
    assert.match(text, new RegExp(`Detail: .*HTTP ${status}, code ${code}`));
    assert.equal(failureCode(printed), category);
    assert.ok(!`${printed}${text}`.includes(TOKEN));
  }

  let attempts = 0;
  const offline = (async () => {
    attempts += 1;
    throw new Error(`fetch failed ${URL_VALUE}`);
  }) as typeof fetch;
  await assert.rejects(
    publishDiscord({ webhookUrl: URL_VALUE, message: "x" }, offline),
    (error: Error) =>
      /check the channel before you retry/u.test(error.message) &&
      !error.message.includes(TOKEN),
  );
  assert.equal(attempts, 1);
});

test("the online check reads the webhook and reports a deleted one", async () => {
  const targets = [
    { network: "discord", credentials: { webhook_url: URL_VALUE } },
  ];
  const good = answers([200, { id: "123" }]);
  assert.deepEqual(await checkTargets(targets, good.request), []);
  assert.equal(good.calls[0]?.url, ENDPOINT);
  assert.equal(good.calls[0]?.init?.method, undefined);

  const [failure = ""] = await checkTargets(
    targets,
    answers([404, { code: 10015 }]).request,
  );
  assert.ok(!failure.includes(TOKEN));
  const state = classifyNetwork({
    network: "discord",
    enabled: true,
    missingEnv: [],
    presentEnv: ["DISCORD_WEBHOOK_URL"],
    formatErrors: [],
    expiry: expiryState("discord", undefined),
    canRefreshWithoutBrowser: false,
    onlineFailure: failure,
  });
  assert.equal(state.status, "needs_reauth");
  assert.match(state.actions.join(" "), /network-setup\/discord\.md/u);
});

test("read-back checks the webhook, link, and alt text", async () => {
  const verify = (...replies: [number, unknown][]) => {
    const { calls, request } = answers(...replies);
    return verifyPost("discord", {
      record: {
        url: "https://discord.com/channels/7/8/9",
        id: "9",
        postedAt: "",
      },
      articleUrls: [ARTICLE],
      credentials: { webhook_url: URL_VALUE },
      request,
    }).then((result) => {
      assert.ok(!JSON.stringify(result).includes(TOKEN));
      return { result, calls };
    });
  };
  const webhook: [number, unknown] = [200, { id: "123" }];
  const message = {
    webhook_id: "123",
    content: `New ${ARTICLE}`,
    attachments: [{ content_type: "image/png", description: "A chart" }],
  };

  const good = await verify(webhook, [200, message]);
  assert.equal(good.result.status, "verified");
  assert.equal(good.result.images, 1);
  assert.equal(good.calls[1]?.url, `${ENDPOINT}/messages/9`);

  const noAlt = { ...message, attachments: [{ content_type: "image/png" }] };
  assert.equal(
    (await verify(webhook, [200, noAlt])).result.status,
    "ambiguous",
  );
  assert.equal(
    (await verify(webhook, [404, { code: 10008 }])).result.status,
    "ambiguous",
  );
  const gone = await verify([404, { code: 10015 }]);
  assert.equal(gone.result.status, "unverified");
  assert.match(gone.result.reasons.join(" "), /does not exist any more/u);
});
