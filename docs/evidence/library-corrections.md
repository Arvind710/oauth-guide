# Library corrections

Status: in progress · Last updated 2026-12-06

Every change made to a generated library draft before it was committed (A6). Each row says what the pipeline wrote, what the guide says now, and the evidence for the change. These rows feed the verification sample: a correction to a claim the pipeline marked confident counts as a confident-wrong miss.

**Review method.**
1. Generate a draft with `pnpm generate-library {slug}`. Each app's evidence pack and provider path are included as first-hand notes.
2. Check every `T` claim against its hands-on finding, every number against its cited quote, and the verdict against the hands-on log.
3. A person spot-checks the draft. Only then is `meta.reviewedBy` set to `"human"` and the guide committed to `data/library/`.

| ID | Guide | Claim | Draft said | Now says | Evidence | Kind |
|---|---|---|---|---|---|---|
