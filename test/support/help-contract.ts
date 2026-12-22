import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Ajv2020, type ValidateFunction } from "ajv/dist/2020.js";
import ajvFormats from "ajv-formats";
import { parse } from "yaml";

interface Reference {
  $ref: string;
}

interface ContractResponse {
  content?: Record<string, { schema: Reference }>;
}

interface Contract {
  paths: Record<
    string,
    { post?: { responses: Record<string, ContractResponse> } }
  >;
}

const contractsDirectory = path.resolve(
  import.meta.dirname,
  "../../contracts/help",
);
const contract: Contract = parse(
  readFileSync(path.join(contractsDirectory, "openapi.yaml"), "utf8"),
);
const SCHEMA_BASE = "https://help.example/contracts/";
const validators = loadSchemas();

function loadSchemas(): Ajv2020 {
  const ajv = new Ajv2020({ allErrors: true });
  ajvFormats.default(ajv);
  const schemaDirectory = path.join(contractsDirectory, "schemas");
  for (const file of readdirSync(schemaDirectory)) {
    const schema = JSON.parse(
      readFileSync(path.join(schemaDirectory, file), "utf8"),
    );
    ajv.addSchema(schema, new URL(`schemas/${file}`, SCHEMA_BASE).href);
  }
  return ajv;
}

function schemaValidator(reference: string): ValidateFunction {
  const validate = validators.getSchema(new URL(reference, SCHEMA_BASE).href);
  if (!validate) throw new Error(`The contract has no schema ${reference}`);
  return validate;
}

export async function assertMatchesContract(
  route: string,
  response: Response,
): Promise<void> {
  const contractResponse =
    contract.paths[route]?.post?.responses[response.status];
  if (!contractResponse) {
    throw new Error(
      `The contract has no ${response.status} response to POST ${route}`,
    );
  }
  const mediaType = response.headers.get("content-type")?.split(";")[0] ?? "";
  const allowed = contractResponse.content?.[mediaType];
  if (!allowed)
    throw new Error(`The contract does not allow the media type ${mediaType}`);
  const validate = schemaValidator(allowed.schema.$ref);
  if (!validate(await response.clone().json())) {
    throw new Error(
      `The body breaks the contract: ${validators.errorsText(validate.errors)}`,
    );
  }
}
