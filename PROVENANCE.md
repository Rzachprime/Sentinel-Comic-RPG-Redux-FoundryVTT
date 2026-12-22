# SCRPG source provenance audit

This is a source-level replacement within the permitted Foundry fork. It is not a clean-room rewrite, a change of license, or a new repository history. See [Credits](CREDITS.md) for upstream authors and licensed assets.

## Scope and method

`node scripts/Audit-UpstreamOverlap.mjs 4810cf8 --labels` checks the tracked runtime release tree against the imported upstream snapshot. It reports exact source files (including files copied to another path), runs of at least five normalized source lines, and unchanged English translation leaves. The scan is a guide for manual review, not an authorship or license test. It can miss shorter fragments and cannot distinguish independently authored code from meaningful similarity on its own.

From checkpoint `e8f73b5` to `e605a53` the matched normalized lines fell from 2,343 across 31 paths to 45 across six templates. No full shipped runtime text file matches the upstream import. The six template results were manually reviewed:

| Template | Reason for retained similarity |
| --- | --- |
| `minion-sheet.hbs` | Same section hooks for the form ledger; generic list/table markup. The old repeating group partials and controllers were rebuilt. |
| `heroinfo.hbs` | Existing portrait and field-section hooks, conditional Hero/Villain blocks and standard HTML closures. |
| `abilities.hbs` | Existing Auxiliary mode gates and location of shared mode panels. |
| `heroCharacter-sheet.hbs` | Preserved legacy Villain tabs and references to shared panels. |
| `auxiliarypowers.hbs` | Existing Power row name/rating fields and ordinary table/list structure. |
| `personality-sheet.hbs` | Generic editor container and closing markup around the preserved description field. |

Retained on purpose: published RPG names and standard English labels; stable Actor and Item IDs, data field names, settings, macros, API hooks and HTML selectors; previously imported world data; historical credits, and separately licensed fonts and art. The original data schema remains only as a compatibility test fixture and is excluded from release archives. No rulebook PDF, private compendium, personal game data or test world is included.

## Release verification

The rewrite is local, separate from Alpha.71. The release must be tested from a clean ZIP in an isolated Foundry v14 data directory. Keep the installed system and public tag unchanged unless the maintainer explicitly approves a new release. Do not claim validation on untested Foundry versions or with untested modules.
