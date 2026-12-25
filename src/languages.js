export const LANGUAGES = {
  cpp: {
    langSlug: "cpp",
    aliases: ["cpp", "c++", "cc", "cxx"],
    extension: "cpp",
    comment: "//",
    label: "C++",
  },
  c: {
    langSlug: "c",
    aliases: ["c"],
    extension: "c",
    comment: "//",
    label: "C",
  },
  golang: {
    langSlug: "golang",
    aliases: ["go", "golang"],
    extension: "go",
    comment: "//",
    label: "Go",
  },
  python3: {
    langSlug: "python3",
    aliases: ["py", "py3", "python", "python3"],
    extension: "py",
    comment: "#",
    label: "Python 3",
  },
  typescript: {
    langSlug: "typescript",
    aliases: ["ts", "typescript"],
    extension: "ts",
    comment: "//",
    label: "TypeScript",
  },
  javascript: {
    langSlug: "javascript",
    aliases: ["js", "javascript", "node"],
    extension: "js",
    comment: "//",
    label: "JavaScript",
  },
  rust: {
    langSlug: "rust",
    aliases: ["rs", "rust"],
    extension: "rs",
    comment: "//",
    label: "Rust",
  },
  java: {
    langSlug: "java",
    aliases: ["java"],
    extension: "java",
    comment: "//",
    label: "Java",
  },
};

const ALIAS_MAP = new Map();
for (const info of Object.values(LANGUAGES)) {
  for (const alias of info.aliases) {
    ALIAS_MAP.set(alias, info);
  }
}

export function resolveLanguage(input) {
  const key = String(input || "").trim().toLowerCase();
  const info = ALIAS_MAP.get(key);
  if (!info) {
    const supported = Object.values(LANGUAGES)
      .map((l) => l.aliases[0])
      .join(", ");
    throw new Error(`Unsupported language "${input}". Supported: ${supported}`);
  }
  return info;
}

export function supportedLanguagesList() {
  return Object.values(LANGUAGES).map((l) => `${l.aliases[0]} (${l.label})`);
}

function wordsFromTitle(title) {
  return String(title || "solution")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Format solution filename cleanly.
 * Default "id-snake" matches `1.two_sum.cpp`.
 */
export function formatFileName({ frontendId, title, titleSlug, extension, naming = "id-snake" }) {
  const words = wordsFromTitle(title || titleSlug);
  const idPrefix = frontendId ? `${frontendId}.` : "";

  switch (naming) {
    case "id-snake": {
      const snake = words.map((w) => w.toLowerCase()).join("_");
      return `${idPrefix}${snake}.${extension}`;
    }
    case "id-kebab": {
      const slug = titleSlug || words.map((w) => w.toLowerCase()).join("-");
      return `${idPrefix}${slug}.${extension}`;
    }
    case "snake":
      return `${words.map((w) => w.toLowerCase()).join("_")}.${extension}`;
    case "kebab":
      return `${(titleSlug || words.map((w) => w.toLowerCase()).join("-"))}.${extension}`;
    case "title":
      return `${words.map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join("")}.${extension}`;
    case "camel": {
      const camel = words
        .map((w, i) =>
          i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()
        )
        .join("");
      return `${camel}.${extension}`;
    }
    default:
      throw new Error(
        `Unknown naming style "${naming}". Supported: id-snake, id-kebab, snake, kebab, camel, title`
      );
  }
}
