# @rkgiri/ai-output-validator

[![npm version](https://img.shields.io/npm/v/@rkgiri/ai-output-validator?color=CB3837)](https://www.npmjs.com/package/@rkgiri/ai-output-validator)
[![Node.js](https://img.shields.io/node/v/@rkgiri/ai-output-validator)](https://nodejs.org)
[![License: MIT](https://img.shields.io/npm/l/@rkgiri/ai-output-validator)](https://github.com/rishikgiri/ai-output-validator/blob/main/LICENSE)

An AI often answers with JSON that is almost right: with text around it, an extra comma or a missing field. This finds the JSON, checks it against your schema, repairs small mistakes, and asks again with a clear list of what is wrong.

```js
import { validate } from "@rkgiri/ai-output-validator";

const schema = {
  type: "object",
  required: ["title", "price"],
  properties: { title: { type: "string" }, price: { type: "number" } },
};

console.log(await validate('Sure! Here it is: {"title": "Lamp", "price": 20,}', { schema }));
console.log(await validate('{"title": "Lamp", "price": "20 euros"}', { schema }));
```

```text
{ ok: true, value: { title: 'Lamp', price: 20 }, repaired: true }
{
  ok: false,
  issues: [ { path: '/price', message: 'must be number' } ]
}
```

It works with any AI provider, and with JSON Schema, Zod, Valibot or ArkType.

**On this page:** [Install](#install) · [Ask until it fits](#ask-until-it-fits) · [With Zod](#with-zod) · [With Claude](#with-claude) · [Your own rules](#your-own-rules) · [What it repairs](#what-it-repairs) · [Functions](#functions) · [Good to know](#good-to-know) · [Related packages](#related-packages)

## Install

```sh
npm install @rkgiri/ai-output-validator
```

Needs Node.js 22.12 or newer. Has TypeScript types and works with `import` and `require`.

## Ask until it fits

`askUntilValid` calls your AI, checks the answer, and asks again with the mistakes. Here the first answer forgets the price:

```js
import { askUntilValid } from "@rkgiri/ai-output-validator";

const schema = {
  type: "object",
  required: ["title", "price"],
  properties: { title: { type: "string" }, price: { type: "number" } },
};
const answers = ['{"title": "Lamp"}', '{"title": "Lamp", "price": 20}'];
const callYourAi = async (prompt) => { console.log("PROMPT:", prompt, "\n"); return answers.shift(); };

const { value, attempts } = await askUntilValid(
  (retry) => callYourAi("Describe this product as JSON." + (retry ? "\n\n" + retry.feedback : "")),
  { schema, attempts: 3 },
);
console.log(value, attempts);
```

```text
PROMPT: Describe this product as JSON. 

PROMPT: Describe this product as JSON.

Your answer didn't fit what was asked for:
- /: must have required property 'price'
Reply with the corrected JSON only. 

{ title: 'Lamp', price: 20 } 2
```

If the last answer is still wrong, it throws an `OutputError` with `issues`, `output` and `attempts`.

## With Zod

```js
import { z } from "zod";
import { validate } from "@rkgiri/ai-output-validator";

const schema = z.object({ email: z.email(), age: z.number().int() });

const answer = await validate('{"email": "ana", "age": 30}', { schema });
if (!answer.ok) console.log(answer.issues);
```

```text
[ { path: '/email', message: 'Invalid email address' } ]
```

Any library that follows [Standard Schema](https://standardschema.dev) works the same way.

## With Claude

This needs `npm install @anthropic-ai/sdk` and an API key in `ANTHROPIC_API_KEY`:

```ts
import Anthropic from "@anthropic-ai/sdk";
import { askUntilValid } from "@rkgiri/ai-output-validator";

const client = new Anthropic();
const schema = { type: "object", required: ["title"], properties: { title: { type: "string" } } };

const { value } = await askUntilValid(async (retry) => {
  const message = await client.messages.create({
    model: "claude-opus-5-6",
    max_tokens: 4000,
    messages: [{ role: "user", content: "Give this product a title, as JSON with the field title: a green lamp." + (retry ? "\n\n" + retry.feedback : "") }],
  });
  return message.content.find((block) => block.type === "text")?.text ?? "";
}, { schema });

console.log(value.title);
```

If your provider can guarantee a schema, use that too. This package still helps with answers that were cut off and with rules between fields.

## Your own rules

Some rules don't fit into a schema. Return a text, or a list of texts, when something is wrong:

```js
import { validate } from "@rkgiri/ai-output-validator";

const answer = await validate('{"lines": [10, 5], "total": 20}', {
  schema: { type: "object" },
  check: (v) => (v.lines.reduce((a, b) => a + b, 0) === v.total ? null : "The total isn't the sum of the lines"),
});
console.log(answer.issues);
```

```text
[ { path: '/', message: "The total isn't the sum of the lines" } ]
```

The AI gets this text too when it's asked again.

## What it repairs

| Repaired | Not repaired |
|---|---|
| Text or a code block around the JSON | An answer that was cut off |
| Commas at the end of a list or object | Missing quotes or brackets |
| Comments | Wrong types, such as `"20"` for a number |
| `True`, `False` and `None` from Python | Missing fields |
| Line breaks inside texts | |

It only repairs what can't change the meaning, and never guesses the rest. `repaired: true` tells you that it did something. Use `repair: false` to switch it off.

## Functions

| Function | What it does |
|---|---|
| `validate(output, options)` | Checks a text or a parsed value. Returns `{ ok: true, value, repaired }` or `{ ok: false, issues }` |
| `askUntilValid(ask, options)` | Asks until the answer fits. Returns `{ value, attempts, repaired }` |
| `extractJson(text)` | Only finds the JSON in a text |
| `feedback(issues)` | The text for the AI, to use it in your own loop |

| Option | What it does | Default |
|---|---|---|
| `schema` | JSON Schema, or a schema from Zod, Valibot or ArkType | needed |
| `check(value)` | Your own rules | none |
| `repair` | Repairs small mistakes | `true` |
| `attempts` | Most requests, only for `askUntilValid` | 3 |

## Good to know

- The right form doesn't mean that the facts are right. Let people review what matters.
- Each new attempt is another paid request.
- In JSON Schema, `format` isn't checked. Use `pattern`, or a rule of your own.

## Related packages

| Package | Use it to |
|---|---|
| [@rkgiri/ai-cost-guard](https://www.npmjs.com/package/@rkgiri/ai-cost-guard) | Stop an AI request before it costs too much |
| [@rkgiri/prompt-versioner](https://www.npmjs.com/package/@rkgiri/prompt-versioner) | Keep versions of your prompts and see which one works best |
| [@rkgiri/agent-observer](https://www.npmjs.com/package/@rkgiri/agent-observer) | See what your AI agent did: tools, steps, errors, time and tokens |
| [@rkgiri/mcp-testkit](https://www.npmjs.com/package/@rkgiri/mcp-testkit) | Test an MCP server: tools, schemas, answers and errors |
| [@rkgiri/log-sanitizer](https://www.npmjs.com/package/@rkgiri/log-sanitizer) | Keep passwords, tokens and private data out of your logs |

[See all packages](https://www.npmjs.com/~rkgiri)

## Help

Found a bug or have an idea? [Open an issue](https://github.com/rishikgiri/ai-output-validator/issues). More about this package is on [its page](https://rishikeshkumar.com/node-packages/ai-output-validator/).

## License

MIT, by [Rishikesh Giri](https://rishikeshkumar.com)
