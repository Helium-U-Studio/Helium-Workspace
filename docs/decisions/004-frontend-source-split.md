# 004: Split app.js by feature, joined at build time

**Context.** `web/app.js` was one 5,296-line file with one shared function scope.
**Decision.** Split it into `web/src/NN-name.js` and join them with `scripts/build-web.mjs`. Output was verified byte-identical to the original at the time of the split.
**Alternatives.** Convert to ES modules in one step (hundreds of cross-references to turn into imports; high regression risk); adopt a framework (rewrite).
**Consequences.** Files have one responsibility each, but still share scope, so there are no enforced module boundaries yet. Each part becomes a real module when its feature is next changed. `tsc --checkJs` is not enabled: it reports DOM typing errors across the whole file and needs that module work first.
