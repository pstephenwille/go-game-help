/// <reference path="./.sst/platform/config.d.ts" />

const AWS_REGION = "us-east-1";
const SHARED_STAGE = "dev";
const FUNCTION_DEFAULTS = {
  architecture: "arm64",
  runtime: "nodejs24.x",
} as const;
/** Created by infra/aws-account/create-deploy-role.sh; the deploy role may create only roles bound by it. */
const PERMISSIONS_BOUNDARY = "go-game-help-boundary";
/** Answers take a few seconds; API Gateway gives up at 30. */
const ANSWER_TIMEOUT = "29 seconds";
/**
 * Until slice 1b limits each visitor, this caps everyone together, so a flood
 * of questions reaches the spend cap slowly instead of at once.
 */
const QUESTIONS_PER_SECOND = 2;
const QUESTION_BURST = 5;
const SIGNING_KEY_BYTES = 32;
const DOMAIN_PACKAGE = "node_modules/@pstephenwille/go-game-domain";
const GLOSSARIES = [
  "contexts/gameplay/GLOSSARY.md",
  "contexts/players/GLOSSARY.md",
];

export default $config({
  app(input) {
    if (input.stage !== SHARED_STAGE) {
      throw new Error(`The only stage is ${SHARED_STAGE}, not ${input.stage}`);
    }
    return {
      name: "go-game-help",
      home: "aws",
      removal: "retain",
      providers: {
        aws: { region: AWS_REGION },
        random: { package: "@pulumi/random", version: "4.21.6" },
      },
    };
  },

  async run() {
    const { HELP_MODEL } = await import("./src/help-model.ts");
    const { accountId } = await aws.getCallerIdentity();
    $transform(aws.iam.Role, (role) => {
      role.permissionsBoundary = `arn:aws:iam::${accountId}:policy/${PERMISSIONS_BOUNDARY}`;
    });

    const sources = new sst.aws.Bucket("Sources");
    const monthlySpend = new sst.aws.Dynamo("MonthlySpend", {
      fields: { month: "string" },
      primaryIndex: { hashKey: "month" },
    });
    const dailyQuestions = new sst.aws.Dynamo("DailyQuestions", {
      fields: { askerDay: "string" },
      primaryIndex: { hashKey: "askerDay" },
      ttl: "expiresAt",
    });
    const questionLog = new sst.aws.Dynamo("QuestionLog", {
      fields: { id: "string" },
      primaryIndex: { hashKey: "id" },
      ttl: "expiresAt",
    });

    /** Signs Help's answers, so only answers Help gave can come back as earlier answers. */
    const signingKey = new random.RandomBytes("SigningKey", {
      length: SIGNING_KEY_BYTES,
    });

    const answerQuestions = new sst.aws.Function("AnswerQuestions", {
      ...FUNCTION_DEFAULTS,
      handler: "src/lambda/api.handler",
      timeout: ANSWER_TIMEOUT,
      copyFiles: GLOSSARIES.map((glossary) => ({
        from: `${DOMAIN_PACKAGE}/${glossary}`,
        to: glossary,
      })),
      environment: {
        SOURCES_BUCKET: sources.name,
        MONTHLY_SPEND_TABLE: monthlySpend.name,
        DAILY_QUESTIONS_TABLE: dailyQuestions.name,
        QUESTION_LOG_TABLE: questionLog.name,
        SIGNING_KEY: signingKey.base64,
      },
      permissions: [
        { actions: ["s3:ListBucket"], resources: [sources.arn] },
        {
          actions: ["s3:GetObject"],
          resources: [$interpolate`${sources.arn}/site-tests/*`],
        },
        {
          actions: ["dynamodb:GetItem", "dynamodb:UpdateItem"],
          resources: [monthlySpend.arn, dailyQuestions.arn],
        },
        { actions: ["dynamodb:PutItem"], resources: [questionLog.arn] },
        {
          actions: ["bedrock:InvokeModel"],
          resources: [
            `arn:aws:bedrock:${AWS_REGION}:${accountId}:inference-profile/${HELP_MODEL.id}`,
            `arn:aws:bedrock:*::foundation-model/${HELP_MODEL.foundationModelId}`,
          ],
        },
      ],
    });

    const api = new sst.aws.ApiGatewayV2("Api", {
      cors: {
        allowHeaders: ["content-type", "help-browser-id"],
        allowMethods: ["POST"],
      },
      transform: {
        stage: (stage) => {
          stage.defaultRouteSettings = {
            throttlingRateLimit: QUESTIONS_PER_SECOND,
            throttlingBurstLimit: QUESTION_BURST,
          };
        },
      },
    });
    api.route("POST /questions", answerQuestions.arn);

    const published = {
      "api-url": api.url,
      "sources-bucket": sources.name,
    };
    for (const [name, value] of Object.entries(published)) {
      new aws.ssm.Parameter(`Published-${name}`, {
        name: `/go-game/${$app.stage}/help/${name}`,
        type: "String",
        value,
      });
    }
  },
});
