// Return read-only checks so linting cannot invalidate accepted staged content.
export default (stagedFiles) => {
  const files = stagedFiles.filter(
    (file) => !file.split(/[\\/]/u).includes("scratch"),
  );
  // Release tooling generates changelogs; only the secret scan reads them.
  const isChangelog = (file) => /(?:^|[\\/])CHANGELOG\.md$/u.test(file);
  // Impeccable is imported tooling; preserve its upstream files, but scan secrets.
  const isImpeccable = (file) =>
    /(?:^|[/\\])\.(?:agents|claude)[/\\]skills[/\\]impeccable[/\\]/u.test(
      file,
    ) ||
    /(?:^|[/\\])\.claude[/\\]agents[/\\]impeccable-[^/\\]+\.md$/u.test(file);
  const checked = files.filter(
    (file) => !isChangelog(file) && !isImpeccable(file),
  );
  const quote = (file) => `'${file.replaceAll("'", "'\\''")}'`;
  const commands = [];
  const code = checked.filter((file) =>
    /\.(?:[cm]?[jt]sx?|jsonc?|css)$/u.test(file),
  );
  const markdown = checked.filter((file) => /\.mdx?$/u.test(file));
  // Files that biome.json ignores are not an error, even when all are ignored.
  if (code.length)
    commands.push(
      `biome check --no-errors-on-unmatched ${code.map(quote).join(" ")}`,
    );
  if (markdown.length)
    commands.push(
      `markdownlint-cli2 --config ./node_modules/@dnbhq/markdownlint-config/.markdownlint-cli2.jsonc ${markdown.map(quote).join(" ")}`,
    );
  // Files that cspell.json ignores are not an error, even when all are ignored.
  if (checked.length)
    commands.push(
      `cspell --no-progress --no-must-find-files ${checked.map(quote).join(" ")}`,
    );
  if (files.length) {
    // Scan staged files even when .gitignore matches them (`git add -f`).
    commands.push(
      `dnb-secretlint --secretlintignore .secretlintignore --no-glob --no-gitignore --maskSecrets ${files.map(quote).join(" ")}`,
    );
  }
  if (files.some((file) => file.endsWith("/skill-reviews.json")))
    commands.push("npm run --silent validate:reviews");
  return commands;
};
