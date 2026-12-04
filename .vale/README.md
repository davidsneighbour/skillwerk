# Vale configuration

The root `.vale.ini` adds the `Skillwerk` vocabulary to the user's global Vale configuration. Shared rules remain in the global installation. Add accepted terms to `styles/config/vocabularies/Skillwerk/accept.txt` and rejected terms to `reject.txt`, with one regular expression per line. Initial entries allow both collection display names and lowercase directory names.

After cloning or moving this checkout, run:

```sh
node scripts/setup-vale.ts
```

The helper requires Vale and an installed global style package. It links the global package settings and dictionaries into the local styles directory because Vale 3.28.1 reads those resources from the project's styles path. The links are machine-specific and ignored by Git. Run `vale sync --config "$HOME/.config/vale/.vale.ini"` to install or refresh the global package, then run the helper again. Run Vale directly to check prose, for example, `vale README.md`; a project-level `vale sync` is not required.

Vocabulary files and `scratch/` are excluded from prose checks. cspell ignores the Vale vocabulary and retains its existing `.vscode/dictionary.txt`.
