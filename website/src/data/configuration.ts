import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  type ConfigSchema,
  expectedValue,
} from "../../../config/skillwerk-config.ts";

export interface ConfigurationOption {
  key: string;
  values: string;
  default: string;
  description: string;
  /** Files that may set the option, when not every file may. */
  files?: string;
  override?: string;
}

export interface ConfigurationTable {
  /** Dotted name of the TOML table. Empty for the top level. */
  name: string;
  description?: string;
  options: ConfigurationOption[];
}

export interface Configuration {
  description: string;
  /** Address of the schema, for editors. */
  schemaUrl: string;
  /** False when the collection knows only `version`. */
  hasOptions: boolean;
  tables: ConfigurationTable[];
}

const fileNames = {
  global: "global",
  project: "local",
  explicit: "explicit",
} as const;

function defaultText(schema: ConfigSchema): string {
  if (schema["x-default"]) return schema["x-default"];
  const value = schema.default;
  if (value === undefined) return "none";
  return `\`${typeof value === "string" ? value : JSON.stringify(value)}\``;
}

/** One entry per TOML table, in the order of the schema. */
export function configurationTables(
  schema: ConfigSchema,
  path: string[] = [],
  inherited?: ConfigSchema["x-layers"],
): ConfigurationTable[] {
  const entries = Object.entries(schema.properties ?? {});
  const options = entries
    .filter(([, child]) => child.type !== "object")
    .map(([key, child]) => {
      const layers = child["x-layers"] ?? inherited;
      const override = child["x-override"];
      return {
        key,
        values: expectedValue(child),
        default: defaultText(child),
        description: child.description ?? "",
        ...(layers
          ? { files: layers.map((layer) => fileNames[layer]).join(" or ") }
          : {}),
        ...(override ? { override } : {}),
      };
    });
  const table: ConfigurationTable = {
    name: path.join("."),
    options,
    ...(path.length > 0 && schema.description
      ? { description: schema.description }
      : {}),
  };
  return [
    ...(path.length > 0 || options.length > 0 ? [table] : []),
    ...entries
      .filter(([, child]) => child.type === "object")
      .flatMap(([key, child]) =>
        configurationTables(
          child,
          [...path, key],
          child["x-layers"] ?? inherited,
        ),
      ),
  ];
}

/** The configuration of a collection, from its schema in `config/schemas/v1/`. */
export function configuration(collection: string): Configuration {
  const schema = JSON.parse(
    readFileSync(
      resolve("..", "config", "schemas", "v1", `${collection}.schema.json`),
      "utf8",
    ),
  ) as ConfigSchema;
  return {
    description: schema.description ?? "",
    schemaUrl: schema.$id ?? "",
    hasOptions: Object.keys(schema.properties ?? {}).length > 1,
    tables: configurationTables(schema),
  };
}

/** Split text at its backticks. Every second part is code. */
export const inlineCode = (text: string) =>
  text.split("`").map((part, index) => ({ part, code: index % 2 === 1 }));
