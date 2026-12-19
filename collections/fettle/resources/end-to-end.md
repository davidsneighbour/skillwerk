# End-to-end demonstration

This run takes one controlled failure through capture and all five personas. It uses the demonstration skill `demo/network-install` in `tests/fixtures/demo/skills/`, which runs `npm install` but does not state that it needs network access. The automated version of these steps is `tests/end-to-end.test.ts`; run it with `node --test tests/end-to-end.test.ts`.

All commands run from the Fettle collection root. The run uses its own configuration and reports in a temporary directory, so it does not change your real findings.

## 1. Set up

```sh
demo=$(mktemp -d)
cat > "$demo/fettle.json" <<EOF
{
  "version": 1,
  "collections": ["$PWD/tests/fixtures/demo/skills"],
  "reportsDirectory": "reports",
  "scenariosDirectory": "scenarios",
  "github": { "publication": "local" },
  "automaticSkillModification": false
}
EOF
export FETTLE_CONFIG="$demo/fettle.json"
```

`publication: local` makes sure that no step can publish a GitHub issue.

## 2. Capture

Send the hook payloads that Claude Code sends when the skill runs and `npm install` fails twice. In a live session the hooks in `hooks/hooks.json` send them.

```sh
session='"session_id":"demo-session","transcript_path":"/home/demo/.claude/projects/demo/demo-session.jsonl"'
failure="{$session,\"tool_name\":\"Bash\",\"tool_input\":{\"command\":\"npm install\"},\"error\":\"npm error code EACCES: network access denied\"}"
printf '{%s}' "$session" | node scripts/fettle.ts capture auto session-start
printf '{%s,"tool_name":"Skill","tool_input":{"skill":"demo:network-install"},"tool_response":{"success":true}}' "$session" \
  | node scripts/fettle.ts capture auto tool-result
printf '%s' "$failure" | node scripts/fettle.ts capture auto tool-failure
printf '%s' "$failure" | node scripts/fettle.ts capture auto tool-failure
cat "$demo"/reports/events/*.ndjson
```

Expected: four events with `"host":"claude"`; the last two have `"outcome":"failure"`.

A person who knows that the run had no network permission tags one failure. Use the ID of the last event:

```sh
node scripts/fettle.ts tag <event-id> missing-prerequisite:network --reason "The run had no network permission."
```

## 3. Observer

```sh
node scripts/fettle.ts observe
node scripts/fettle.ts finding list
```

Expected: two open findings for `demo/network-install`. FTL01 (repeated tool failure, two occurrences) comes from correlation: the failed commands follow the Skill call in the same session, so Fettle attributes them to the skill and qualifies its name with the collection. FTL03 (missing prerequisite) has the causality `established`, because a person tagged it.

## 4. Inspector

```sh
node scripts/fettle.ts inspect tests/fixtures/demo/skills
```

Expected: one skill, valid, no errors. The defect is not structural: the static checks cannot see a missing network prerequisite. That is why the runtime evidence matters.

## 5. Engineer

Use the FTL01 finding ID from step 3 (for example `FTL-0001`) and the first event ID in its `evidence` (`node scripts/fettle.ts finding show FTL-0001`):

```sh
node scripts/fettle.ts engineer FTL-0001
node scripts/fettle.ts engineer FTL-0001 --write-fixture
sed 's/\$EVIDENCE/<evidence-event-id>/' tests/fixtures/demo/proposal.json \
  | node scripts/fettle.ts engineer FTL-0001 --store
```

Expected: the context names the skill, its evidence events, and the inspection. `--write-fixture` writes a draft regression scenario and its scrubbed events below `$demo/scenarios/demo/network-install/`. `--store` validates the proposal (every change cites evidence of the finding, and applicable rules are named) and stores revision 1. Fettle never edits the skill.

## 6. Prover

Review the drafted scenario, then change its `status` from `draft` to `active`, and run it:

```sh
node scripts/fettle.ts prove demo/network-install
```

Expected: no failures. The scenario replays the recorded events and checks that the detector still reports FTL01, so the failure stays covered after the skill changes.

## 7. Steward

```sh
node scripts/fettle.ts steward
```

Expected: the `demo` collection has one skill and at least two open findings.

## 8. After a fix

When a change to the skill is verified, resolve the finding with the change as reference. Over the next days, `metrics` compares the occurrence rate before and after the change, and states a correlation only:

```sh
node scripts/fettle.ts finding resolve FTL-0001 --reason "Skill states its network prerequisite" --ref <commit>
node scripts/fettle.ts metrics FTL-0001
```

## Clean up

```sh
unset FETTLE_CONFIG
rm -r "$demo"
```
