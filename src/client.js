import {
  getDailyCodingChallenge,
  getProblemsPage,
  getQuestionDetails,
  getUserStats,
} from "./queries.js";

export const DEFAULT_ENDPOINT = "https://leetcode.com/graphql";

export class LeetCodeClient {
  constructor({ endpoint = process.env.LEETCODE_API_ENDPOINT || DEFAULT_ENDPOINT, fetchImpl = fetch, timeoutMs = 15000 } = {}) {
    this.endpoint = endpoint;
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  async graphql(payload) {
    const res = await this.fetchImpl(this.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) leet-code-parser/2.0",
        Referer: "https://leetcode.com",
        Origin: "https://leetcode.com",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!res.ok) {
      throw new Error(`LeetCode API returned HTTP ${res.status} ${res.statusText}`);
    }

    const body = await res.json();
    if (body.errors?.length) {
      throw new Error(`LeetCode GraphQL error: ${body.errors.map((e) => e.message).join("; ")}`);
    }
    return body.data;
  }

  async fetchDaily() {
    const data = await this.graphql(getDailyCodingChallenge());
    const daily = data?.activeDailyCodingChallengeQuestion;
    if (!daily?.question) {
      throw new Error("Could not fetch today's daily challenge from LeetCode.");
    }
    return daily;
  }

  async fetchQuestion(titleSlug) {
    const data = await this.graphql(getQuestionDetails(titleSlug));
    const q = data?.question;
    if (!q) {
      throw new Error(`Problem "${titleSlug}" not found on LeetCode.`);
    }
    return q;
  }

  async fetchProblemsPage(limit = 100, skip = 0, filters = {}) {
    const data = await this.graphql(getProblemsPage(limit, skip, filters));
    const list = data?.problemsetQuestionList;
    if (!list) {
      throw new Error("Unexpected response while fetching LeetCode problem list.");
    }
    return list;
  }

  async syncAllProblems(onProgress) {
    const pageSize = 1000;
    const first = await this.fetchProblemsPage(pageSize, 0, {});
    const total = first.total || 0;
    const all = [...(first.questions || [])];
    if (onProgress) onProgress(all.length, total);

    for (let skip = pageSize; skip < total; skip += pageSize) {
      const page = await this.fetchProblemsPage(pageSize, skip, {});
      const batch = page.questions || [];
      if (batch.length === 0) break;
      all.push(...batch);
      if (onProgress) onProgress(all.length, total);
    }
    return all;
  }

  async lookupSlugByNumber(numStr) {
    const list = await this.fetchProblemsPage(20, 0, { searchKeywords: String(numStr) });
    const match = (list.questions || []).find(
      (q) => String(q.frontendQuestionId) === String(numStr)
    );
    return match ? match.titleSlug : null;
  }

  async fetchUserStats(username) {
    const data = await this.graphql(getUserStats(username));
    if (!data?.matchedUser) {
      throw new Error(`LeetCode user "${username}" not found.`);
    }
    return {
      user: data.matchedUser,
      totals: data.allQuestionsCount || [],
    };
  }
}

/**
 * Normalize user input ("1", "two-sum", "https://leetcode.com/problems/two-sum/description/")
 * into either { kind: "id", value } or { kind: "slug", value }.
 */
export function parseProblemRef(input) {
  const raw = String(input || "").trim();
  if (!raw) {
    throw new Error("Problem ID, slug, or URL is required.");
  }

  const urlMatch = raw.match(/leetcode\.com\/problems\/([a-z0-9-]+)/i);
  if (urlMatch) {
    return { kind: "slug", value: urlMatch[1].toLowerCase() };
  }

  if (/^\d+$/.test(raw)) {
    return { kind: "id", value: String(Number(raw)) };
  }

  return {
    kind: "slug",
    value: raw.toLowerCase().replace(/^\/+|\/+$/g, "").replace(/\s+/g, "-"),
  };
}
