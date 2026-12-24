# Skillwerk configuration

This is the complete guide to the configuration of all Skillwerk collections. It describes the files, the order in which they apply, and the rules for their content. The documentation website has a list of options for each collection:

| Collection | Options |
| --- | --- |
| Apparatus | [Apparatus options](https://skillwerk.dnbhub.xyz/apparatus/configuration/) |
| Clerkwork | [Clerkwork options](https://skillwerk.dnbhub.xyz/clerkwork/configuration/) (none at present) |
| Fettle | [Fettle options](https://skillwerk.dnbhub.xyz/fettle/configuration/) |
| Gallimaufry | [Gallimaufry options](https://skillwerk.dnbhub.xyz/gallimaufry/configuration/) |
| Gazetteer | [Gazetteer options](https://skillwerk.dnbhub.xyz/gazetteer/configuration/) |
| Idiolect | [Idiolect options](https://skillwerk.dnbhub.xyz/idiolect/configuration/) (none at present) |
| Patternbook | [Patternbook options](https://skillwerk.dnbhub.xyz/patternbook/configuration/) (none at present) |
| Posthaste | [Posthaste options](https://skillwerk.dnbhub.xyz/posthaste/configuration/) |

Configuration is optional. Without a file, each skill uses its defaults.

## Files

There are two scopes and two kinds of file. All files are TOML.

| Scope | Skillwerk file, for all collections | Collection file, for one collection |
| --- | --- | --- |
| Global, for all your projects | `~/.config/skillwerk/config.toml` | `~/.config/<collection>/config.toml` |
| Local, for the current folder | `.skillwerk.toml` | `.<collection>.toml` |

The local folder is the folder where the command runs, usually the project root. Parent folders are not searched.

A Skillwerk file has one table for each collection:

```toml
version = 1

[posthaste.posting]
default_networks = ["mastodon", "bluesky"]

[gallimaufry.baseline]
target = "newly"
```

A collection file has the same options without the name of the collection. This `.posthaste.toml` has the same effect as the first table above:

```toml
version = 1

[posting]
default_networks = ["mastodon", "bluesky"]
```

Use one Skillwerk file, separate collection files, or both.

## Which value applies

From lowest to highest precedence:

1. The defaults of the skill
2. Global Skillwerk file: `~/.config/skillwerk/config.toml`
3. Global collection file: `~/.config/<collection>/config.toml`
4. Local Skillwerk file: `.skillwerk.toml`
5. Local collection file: `.<collection>.toml`
6. An explicit file, for commands that accept one, such as `--config <path>` in Posthaste
7. Environment variables that a collection documents, such as `CROSSPOST_DOTENV`
8. Command-line options, or your explicit request to the assistant

The scope is stronger than the kind of file: a local Skillwerk file overrides a global collection file. In one scope, the collection file overrides the Skillwerk file.

For example, with these files, Posthaste posts to Bluesky in this project:

| File | Value of `default_networks` |
| --- | --- |
| `~/.config/posthaste/config.toml` | `["mastodon"]` |
| `.skillwerk.toml` | `["linkedin"]` |
| `.posthaste.toml` | `["bluesky"]` |

With `--to reddit` on the command line, it posts to Reddit.

Tables merge: a file changes only the options that it sets. A single value or an array replaces the earlier one. Arrays are never joined.

## Rules

These rules are the same for every collection. A file that breaks one stops the command with the path of the file and the name of the option. The message never shows the value.

* A missing file is valid. A file with incorrect TOML syntax is an error. The message gives the line and the column.
* Option names use `snake_case`.
* Unknown options, unknown tables, and unknown collection names are errors.
* Each value must have the type and range that the option list gives. Text is not converted to a number or a boolean.
* `version` is optional. Its only valid value is `1`.
* The names `__proto__`, `constructor`, and `prototype` are not permitted.
* Never store a password, token, or other credential in a configuration file. Some options hold the name of an environment variable, which is safe.
* A path follows the [path rules](#paths).

A command checks the options of its own collection, and the collection names in a Skillwerk file. To check all tables of a Skillwerk file, use the [schema](#schemas) in your editor.

### Paths

A path starts at the place where you write it. The rules are the same for every option that takes a path, in every collection.

| Path | Meaning |
| --- | --- |
| `./some/path` or `some/path` | Relative. It starts at the current location, see the next table. |
| `/some/path` | Absolute. It starts at the root of the file system. |
| `~/some/path` | It starts at your home folder. |

The current location of a relative path depends on where the value comes from:

| Place | Start of a relative path |
| --- | --- |
| Local, global, or explicit configuration file | The folder of that file |
| Command line or environment variable | The folder where the command runs |
| Built-in default | The folder where the command runs, or the Fettle folder for Fettle |

For example, `output_dir = "./shots"` in the `.apparatus.toml` of a project is the `shots` folder of that project. In `~/.config/apparatus/config.toml`, it is `~/.config/apparatus/shots`. To give each project its own folder, keep the default or set the path in the local file.

Some commands accept a folder as the current location, such as `--cwd`. The other relative paths on that command line then start there. The commands show absolute paths in the effective configuration.

### Restricted options

A local file can come from a repository that you do not control. Therefore, some options are valid only in some files. The option lists show this for each option. For example, only global configuration can select a program to run, such as `browser.launcher` in Posthaste, or change what Fettle records and publishes.

A restricted option in the wrong file is an error. There are two exceptions, both in Posthaste: `hooks` and `credentials.use_global` are ignored with a warning.

Posthaste also protects your credentials: a file of a project cannot combine its own host or variable names with values from your `~/.env` or your environment. Posting programs get only the variables of their networks from a dotenv file, so other settings there, such as `NODE_OPTIONS` or a proxy, have no effect.

## Schemas

Each file format has a JSON Schema in [`config/schemas/v1/`](../config/schemas/v1/). An editor with support for TOML schemas, such as VS Code with the extension "Even Better TOML", can use it for completion and checks. Make this the first line of a Skillwerk file:

```toml
#:schema https://raw.githubusercontent.com/davidsneighbour/skillwerk/main/config/schemas/v1/skillwerk.schema.json
```

The option list of each collection shows the line for its own file.

The `v1` in the address is the version of the file format. It is the same number as `version = 1` in the file, and it is not the version of a collection or a skill.

* A file that is valid for a format stays valid. New options and new values can be added to the format at any time, so your editor can show an option before you update the skill that uses it.
* A change that makes a valid file invalid, such as a removed or renamed option, creates a new format, `v2`. The `v1` address continues to work.
* The address without a version, `config/schemas/<name>.schema.json`, always gives the newest format. Use the address with the version.
* From the first release of a collection with these schemas, you can use the exact schema of that release: replace `main` in the address with the release tag, such as `apparatus/v3.0.0`. Then change the address after each update. Tables of other collections in a Skillwerk file still use the schemas in `main`.

## Show the effective configuration

Skills that read configuration contain the script `skillwerk-config.ts`, in their `scripts/` or `resources/` folder. It prints the effective values, the file that set each value, and the files that it checked:

```sh
node <skill-directory>/resources/skillwerk-config.ts
```

It writes nothing. It stops with an error when the configuration is not valid. For Posthaste, `/posthaste-config info` also explains the result.

The script reads TOML with the npm package `smol-toml`, and only when a configuration file exists. If the package is missing, the command stops and shows how to install it.

## Move from earlier formats

| Earlier configuration | Now |
| --- | --- |
| `~/.config/posthaste/config.toml` and `.posthaste.toml` | No change of name or format. Unknown options are now errors. Remove `[skills.*]` tables and `auth_site`, which no skill used. |
| `[dnb.publishing]` in `config.toml` | `[publishing]` in `.gazetteer.toml`, or `[gazetteer.publishing]` in `.skillwerk.toml`. The options have the same names. |
| `baseline` in `patternbook.json` | `[baseline]` in `.gallimaufry.toml`, or `[gallimaufry.baseline]` in `.skillwerk.toml`. `reportDir` is now `report_dir`. |
| `fettle.json` and `FETTLE_CONFIG` | Both still work. `FETTLE_CONFIG` can name a JSON file with the earlier names, or a TOML file. It is the explicit file in the order above. |

`.github/clerkwork.toml` is not configuration. Foreman keeps its record of repository upgrades there.

## For developers

* `config/schemas/v1/<collection>.schema.json` is the only source for the options, defaults, and restrictions of a collection. The files in `config/schemas/` are copies for the address without a version. Do not edit them.
* Make only compatible changes in `v1`. `scripts/config-compatibility.test.ts` compares each schema with the latest release of its collection and fails when a valid file would become invalid. Before the first release that contains a schema, every change is possible.
* `config/skillwerk-config.ts` is the only source of the loader. Collections install independently, so each skill that reads configuration has a copy of the loader and of its schema. `scripts/config-targets.ts` lists the copies.
* After a change in `config/`, run `npm run config:sync`. It updates the copies. `npm run check` fails when a copy is outdated. The website builds the option lists from the schemas, so deploy it after a change. A changed copy also changes the skill, so increase the version of that skill.
* The loader supports a small set of JSON Schema keywords. `scripts/skillwerk-config.test.ts` rejects other keywords and compares the loader with a full JSON Schema validator.
* Use the annotation `x-layers` for an option that selects a program, an account, or a place for private data.
