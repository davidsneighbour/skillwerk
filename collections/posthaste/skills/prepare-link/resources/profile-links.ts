/**
 * Public profile links for `--info`. Links come from a configured
 * `profile_url` or from public account values that are already stored
 * (handle, username, blog, Page ID, subreddit). This module never reads
 * tokens and makes no network requests.
 */

export interface ProfileLink {
  /** Public URL, when one is known. */
  url?: string;
  /** `profile` is the account itself; `target` is where posts go. */
  kind: "profile" | "target";
  /** `configured` comes from `profile_url`; `derived` from stored values. */
  source?: "configured" | "derived";
  /** What to set when no URL is known. */
  note?: string;
}

/** True for an absolute https URL. */
export function isProfileUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function derived(url: string, kind: ProfileLink["kind"] = "profile") {
  return { url, kind, source: "derived" } satisfies ProfileLink;
}

/**
 * Find the public link for one network.
 *
 * @param values semantic key to stored value, for example `username`
 * @param profileUrlEnv environment variable name of `profile_url`, for notes
 */
export function profileLink(
  network: string,
  values: Record<string, string | undefined>,
  profileUrlEnv: string,
): ProfileLink {
  const configured = values.profile_url?.trim();
  if (configured && isProfileUrl(configured))
    return { url: configured, kind: "profile", source: "configured" };

  const missing = (detail: string): ProfileLink => ({
    kind: "profile",
    note: `${detail} Set ${profileUrlEnv} to show the profile link.`,
  });

  switch (network) {
    case "bluesky": {
      const identifier = values.identifier?.trim().replace(/^@/u, "");
      if (identifier && !identifier.includes("@"))
        return derived(
          `https://bsky.app/profile/${encodeURIComponent(identifier)}`,
        );
      return missing(
        identifier
          ? "The Bluesky identifier is an email address, not a handle."
          : "No Bluesky handle is stored.",
      );
    }
    case "threads": {
      const username = values.username?.trim().replace(/^@/u, "");
      if (username)
        return derived(
          `https://www.threads.com/@${encodeURIComponent(username)}`,
        );
      return missing(
        "No Threads username is stored; refresh-token stores it after a successful run.",
      );
    }
    case "tumblr": {
      const blog = values.blog_identifier?.trim();
      if (!blog || blog.startsWith("t:"))
        return missing(
          blog
            ? "The Tumblr blog identifier is a UUID."
            : "No Tumblr blog identifier is stored.",
        );
      return derived(
        blog.includes(".")
          ? `https://${blog}/`
          : `https://${encodeURIComponent(blog)}.tumblr.com/`,
      );
    }
    case "facebook": {
      const pageId = values.page_id?.trim();
      if (pageId)
        return derived(
          `https://www.facebook.com/${encodeURIComponent(pageId)}`,
        );
      return missing("No Facebook Page ID is stored.");
    }
    case "reddit": {
      const subreddit = values.subreddit?.trim().replace(/^\/?r\//u, "");
      if (subreddit)
        return derived(
          `https://www.reddit.com/r/${encodeURIComponent(subreddit)}/`,
          "target",
        );
      return {
        kind: "target",
        note: "No subreddit is stored.",
      };
    }
    case "mastodon":
      return missing("Mastodon stores only the instance host, not a username.");
    case "instagram":
      return missing("Instagram stores only a numeric account ID.");
    case "linkedin":
      return missing("LinkedIn stores only an access token.");
    case "nostr":
      return missing("Nostr stores only a private key and relays.");
    case "discord":
      return missing("Discord stores only a webhook URL.");
    default:
      return missing(`No profile rule exists for ${network}.`);
  }
}
