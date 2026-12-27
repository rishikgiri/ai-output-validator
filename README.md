# @rkgiri/ai-output-validator

Makes sure that an AI's JSON has the form your app expects.

```sh
npm install @rkgiri/ai-output-validator
```

Needs Node.js 22.12 or newer. Has TypeScript types and works with `import` and `require`.

## What it does

- Finds the JSON inside text and code blocks
- Checks it with JSON Schema, Zod, Valibot or ArkType
- Repairs only what can't change the meaning, such as an extra comma
- Notices when an answer was cut off, and never guesses the rest
- Asks again with a clear list of the mistakes

## Use it

```js
import { askUntilValid } from "@rkgiri/ai-output-validator";

const schema = {
  type: "object",
  required: ["title", "tags"],
  properties: { title: { type: "string" }, tags: { type: "array", items: { type: "string" } } }
};
const callYourAi = async (prompt) => 'Here it is: {"title": "Lamp", "tags": ["home"],}';

const { value, attempts } = await askUntilValid(
  (retry) => callYourAi("Describe this product as JSON." + (retry ? "\n\n" + retry.feedback : "")),
  { schema, attempts: 3 }
);
console.log(value.title, attempts); // Lamp 1
```

## Good to know

- The right form doesn't mean that the facts are right. Use `check` for rules of your own, and let people review what matters.
- Each new attempt is another paid request.
- If your provider can guarantee a schema, use that too. This also helps with cut-off answers and rules between fields.

## License

MIT, by [Rishikesh Giri](https://rishikeshkumar.com)
