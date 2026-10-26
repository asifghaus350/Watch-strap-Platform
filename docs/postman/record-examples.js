/**
 * Saves one real response per request as the collection's example responses.
 *
 * 1. Seed a database and start the backend.
 * 2. Run the collection and export the run:
 *      npx newman run docs/postman/Watch-Strap-Platform.postman_collection.json \
 *        --reporters cli,json --reporter-json-export run.json
 * 3. node docs/postman/record-examples.js run.json
 * 4. node docs/postman/build-collection.js
 *
 * Tokens are replaced with a placeholder and long lists are cut to their
 * first items, so the examples stay short and contain no secrets.
 */
const fs = require("fs");
const path = require("path");

const OUTPUT = path.join(__dirname, "examples.json");
const MAX_ITEMS = 2;

const [runFile] = process.argv.slice(2);
if (!runFile) {
  console.error("Usage: node docs/postman/record-examples.js <newman-run.json>");
  process.exit(1);
}

/** Shorten arrays and hide tokens anywhere in a response body. */
const tidy = (value) => {
  if (Array.isArray(value)) return value.slice(0, MAX_ITEMS).map(tidy);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [key, /token$/i.test(key) && typeof inner === "string" ? "<JWT>" : tidy(inner)])
    );
  }
  return value;
};

const run = JSON.parse(fs.readFileSync(runFile, "utf8")).run;
const examples = {};

for (const execution of run.executions) {
  const { response } = execution;
  if (!response) continue;

  const raw = Buffer.from(response.stream.data).toString("utf8");
  const contentType = response.header.find((header) => header.key.toLowerCase() === "content-type")?.value ?? "";
  let body = raw;
  let language = "text";
  if (contentType.includes("json")) {
    body = JSON.stringify(tidy(JSON.parse(raw)), null, 2);
    language = "json";
  } else if (contentType.includes("csv")) {
    body = raw.split(/\r?\n/).slice(0, MAX_ITEMS + 1).join("\n");
  } else if (contentType.includes("pdf")) {
    // A binary file is no use as text: say what it is instead.
    body = `(a PDF file, ${response.stream.data.length} bytes)`;
  }

  examples[execution.item.name] = { code: response.code, status: response.status, contentType, language, body };
}

fs.writeFileSync(OUTPUT, `${JSON.stringify(examples, null, 2)}\n`);
console.log(`Saved ${Object.keys(examples).length} examples to ${path.relative(process.cwd(), OUTPUT)}`);
