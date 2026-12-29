// Checks that each language has all texts, no unknown ones, and the same placeholders as
// English. The format is in src/languages/README.md.
//
//   node tests/languages.mjs [language...]
import { fileURLToPath } from "node:url";
import { getLanguages, getProblems, writeEnglish } from "../scripts/languages.mjs";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
writeEnglish();
const only = process.argv.slice(2);
const languages = only.length ? only : getLanguages();
const problems = languages.flatMap(getProblems);
for (const problem of problems) console.log("FAILED  " + problem);
if (!problems.length) console.log("ok      the texts of " + languages.join(", "));
process.exit(problems.length ? 1 : 0);
