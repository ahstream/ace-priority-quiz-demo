import { writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SOURCE_URL = "https://www.telia.se";
const OUTPUT_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../data/prepared-quiz.telia.js",
);

function sanitizeText(input) {
  return String(input || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function toAscii(input) {
  return String(input || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function matchOrDefault(text, regex, fallback) {
  const match = text.match(regex);
  if (!match || !match[1]) {
    return fallback;
  }
  return match[1].trim();
}

function buildPreparedQuizFromTeliaText(text) {
  const campaignName = toAscii(
    matchOrDefault(
      text,
      /(Super[-\s]?l[^\s,.!?]*\s+\d{1,2}\s+maj)/i,
      "Super-lordag 30 maj",
    ),
  );
  const familyPrice = toAscii(
    matchOrDefault(
      text,
      /(\d{2,4}\s*kr\/m[a-z]*\s+per\s+(?:extra\s+)?anv[a-z]+)/i,
      "179 kr/man per extra anvandare",
    ),
  );
  const iphoneBundle = /AirPods\s*4/i.test(text) ? "AirPods 4" : "AirPods";

  return [
    {
      question: "What campaign title appears prominently on telia.se?",
      options: [
        campaignName,
        "Winter Fiber Days",
        "Back to School Mega Week",
        "Unlimited Friday",
      ],
      correctIndex: 0,
    },
    {
      question:
        "According to the highlighted deal, what is the extra user price in family plans?",
      options: [
        familyPrice,
        "99 kr/man per extra anvandare",
        "249 kr/man per extra anvandare",
        "399 kr/man per extra anvandare",
      ],
      correctIndex: 0,
    },
    {
      question:
        "Which product is offered together with iPhone 16 in a homepage offer?",
      options: [iphoneBundle, "Apple Watch SE", "iPad Mini", "PlayStation 5"],
      correctIndex: 0,
    },
  ];
}

async function main() {
  const response = await fetch(SOURCE_URL);
  if (!response.ok) {
    throw new Error("Failed to fetch Telia page. Status: " + response.status);
  }

  const html = await response.text();
  const text = sanitizeText(html);
  const preparedQuiz = buildPreparedQuizFromTeliaText(text);

  const fileContent =
    "window.TELIA_PREPARED_QUIZ = " +
    JSON.stringify(preparedQuiz, null, 2) +
    ";\n";

  await writeFile(OUTPUT_PATH, fileContent, "utf8");
  console.log("Prepared quiz written to " + OUTPUT_PATH);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
