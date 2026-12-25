export const LC_UTILS_H = `#ifndef LC_UTILS_H
#define LC_UTILS_H

#include <algorithm>
#include <climits>
#include <cmath>
#include <cstdint>
#include <deque>
#include <iostream>
#include <limits>
#include <map>
#include <numeric>
#include <queue>
#include <set>
#include <sstream>
#include <stack>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <utility>
#include <vector>

using namespace std;

struct ListNode {
  int val;
  ListNode *next;
  ListNode() : val(0), next(nullptr) {}
  explicit ListNode(int x) : val(x), next(nullptr) {}
  ListNode(int x, ListNode *next) : val(x), next(next) {}
};

struct TreeNode {
  int val;
  TreeNode *left;
  TreeNode *right;
  TreeNode() : val(0), left(nullptr), right(nullptr) {}
  explicit TreeNode(int x) : val(x), left(nullptr), right(nullptr) {}
  TreeNode(int x, TreeNode *left, TreeNode *right)
      : val(x), left(left), right(right) {}
};

inline ListNode *buildList(const vector<int> &nums) {
  ListNode dummy(0);
  ListNode *tail = &dummy;
  for (int x : nums) {
    tail->next = new ListNode(x);
    tail = tail->next;
  }
  return dummy.next;
}

inline TreeNode *buildTree(const vector<int> &nums) {
  if (nums.empty() || nums[0] == INT_MIN) return nullptr;
  TreeNode *root = new TreeNode(nums[0]);
  queue<TreeNode *> q;
  q.push(root);
  size_t i = 1;
  while (!q.empty() && i < nums.size()) {
    TreeNode *curr = q.front();
    q.pop();
    if (i < nums.size() && nums[i] != INT_MIN) {
      curr->left = new TreeNode(nums[i]);
      q.push(curr->left);
    }
    i++;
    if (i < nums.size() && nums[i] != INT_MIN) {
      curr->right = new TreeNode(nums[i]);
      q.push(curr->right);
    }
    i++;
  }
  return root;
}

inline void print(bool v) { cout << (v ? "true" : "false") << "\\n"; }
inline void print(int v) { cout << v << "\\n"; }
inline void print(long long v) { cout << v << "\\n"; }
inline void print(double v) { cout << v << "\\n"; }
inline void print(char v) { cout << "'" << v << "'\\n"; }
inline void print(const string &v) { cout << "\\"" << v << "\\"\\n"; }

template <typename T>
inline void print(const vector<T> &nums) {
  cout << "[";
  for (size_t i = 0; i < nums.size(); ++i) {
    if (i > 0) cout << ", ";
    cout << nums[i];
  }
  cout << "]\\n";
}

inline void print(const vector<string> &items) {
  cout << "[";
  for (size_t i = 0; i < items.size(); ++i) {
    if (i > 0) cout << ", ";
    cout << "\\"" << items[i] << "\\"";
  }
  cout << "]\\n";
}

template <typename T>
inline void print(const vector<vector<T>> &grid) {
  cout << "[";
  for (size_t i = 0; i < grid.size(); ++i) {
    if (i > 0) cout << ", ";
    cout << "[";
    for (size_t j = 0; j < grid[i].size(); ++j) {
      if (j > 0) cout << ", ";
      cout << grid[i][j];
    }
    cout << "]";
  }
  cout << "]\\n";
}

inline void print(ListNode *head) {
  cout << "[";
  bool first = true;
  while (head) {
    if (!first) cout << " -> ";
    cout << head->val;
    first = false;
    head = head->next;
  }
  cout << "]\\n";
}

inline void print(TreeNode *root) {
  if (!root) {
    cout << "[]\\n";
    return;
  }
  queue<TreeNode *> q;
  q.push(root);
  vector<string> out;
  while (!q.empty()) {
    TreeNode *node = q.front();
    q.pop();
    if (node) {
      out.push_back(to_string(node->val));
      q.push(node->left);
      q.push(node->right);
    } else {
      out.push_back("null");
    }
  }
  while (!out.empty() && out.back() == "null") out.pop_back();
  cout << "[";
  for (size_t i = 0; i < out.size(); ++i) {
    if (i > 0) cout << ", ";
    cout << out[i];
  }
  cout << "]\\n";
}

#endif
`;
