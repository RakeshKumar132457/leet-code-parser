export const getDailyCodingChallenge = () => ({
  query: `
    query questionOfToday {
      activeDailyCodingChallengeQuestion {
        date
        link
        question {
          acRate
          difficulty
          frontendQuestionId: questionFrontendId
          paidOnly: isPaidOnly
          title
          titleSlug
          topicTags {
            name
            slug
          }
        }
      }
    }
  `,
});

export const getQuestionDetails = (titleSlug) => ({
  query: `
    query questionData($titleSlug: String!) {
      question(titleSlug: $titleSlug) {
        questionId
        questionFrontendId
        title
        titleSlug
        content
        isPaidOnly
        difficulty
        likes
        dislikes
        exampleTestcases
        sampleTestCase
        metaData
        hints
        stats
        topicTags {
          name
          slug
        }
        codeSnippets {
          lang
          langSlug
          code
        }
      }
    }
  `,
  variables: { titleSlug },
});

export const getProblemsPage = (limit = 100, skip = 0, filters = {}) => ({
  query: `
    query problemsetQuestionList(
      $categorySlug: String,
      $limit: Int,
      $skip: Int,
      $filters: QuestionListFilterInput
    ) {
      problemsetQuestionList: questionList(
        categorySlug: $categorySlug,
        limit: $limit,
        skip: $skip,
        filters: $filters
      ) {
        total: totalNum
        questions: data {
          acRate
          difficulty
          frontendQuestionId: questionFrontendId
          paidOnly: isPaidOnly
          title
          titleSlug
          topicTags {
            name
            slug
          }
        }
      }
    }
  `,
  variables: {
    categorySlug: "",
    limit,
    skip,
    filters,
  },
});

export const getUserStats = (username) => ({
  query: `
    query userProfileStats($username: String!) {
      allQuestionsCount {
        difficulty
        count
      }
      matchedUser(username: $username) {
        username
        profile {
          ranking
          reputation
        }
        submitStats: submitStatsGlobal {
          acSubmissionNum {
            difficulty
            count
            submissions
          }
        }
      }
    }
  `,
  variables: { username },
});
