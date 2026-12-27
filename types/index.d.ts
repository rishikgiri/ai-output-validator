/**
 * Finds the JSON in an answer that may have text or a code block around it.
 * @param {string} text @returns {{ json: string, complete: boolean } | null}
 */
export function extractJson(text: string): {
    json: string;
    complete: boolean;
} | null;
/** Checks a text or a value that is already parsed. @param {unknown} output @param {Options} options @returns {Promise<Result>} */
export function validate(output: unknown, { schema, check, repair }: Options): Promise<Result>;
/**
 * Asks, checks, and asks again with the mistakes until the answer fits.
 * @param {(retry: { feedback: string, previous: unknown, issues: Issue[] } | null, attempt: number) => Promise<unknown>} ask Calls your AI. Each call costs money.
 * @param {Options & { attempts?: number }} options @returns {Promise<{ value: any, attempts: number, repaired: boolean }>}
 */
export function askUntilValid(ask: (retry: {
    feedback: string;
    previous: unknown;
    issues: Issue[];
} | null, attempt: number) => Promise<unknown>, { attempts, ...options }: Options & {
    attempts?: number;
}): Promise<{
    value: any;
    attempts: number;
    repaired: boolean;
}>;
export class OutputError extends Error {
    /** @param {Issue[]} issues @param {unknown} output @param {number} attempts */
    constructor(issues: Issue[], output: unknown, attempts: number);
    issues: Issue[];
    output: unknown;
    attempts: number;
}
export function feedback(issues: Issue[]): string;
export type Issue = {
    path: string;
    message: string;
};
/**
 * Zod, Valibot, ArkType and others.
 */
export type StandardSchema = {
    "~standard": {
        version: 1;
        vendor: string;
        validate: (v: unknown) => any;
    };
};
/**
 * A JSON Schema, or a Standard Schema.
 */
export type Schema = object | StandardSchema;
/**
 * `check` is for rules that a schema can't say, such as "the total is the sum of the lines".
 */
export type Options = {
    schema: Schema;
    check?: (value: any) => string | string[] | null | undefined | void | Promise<string | string[] | null | undefined | void>;
    repair?: boolean;
};
export type Result = {
    ok: true;
    value: any;
    repaired: boolean;
} | {
    ok: false;
    issues: Issue[];
};
