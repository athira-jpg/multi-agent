# 🔍 Code Review Report

## Summary

| Metric | Value |
|--------|-------|
| **Overall Score** | 5/100 |
| **Files Reviewed** | 1 |
| **Critical Issues** | 3 |
| **High Priority Tests** | 6 |
| **Refactoring Opportunities** | 5 |

## 🎯 Top Recommendations

1. 🚨 **security**: Do not merge until all three new queries are parameterized. searchTodos (line 121), searchTodosByStatus (line 132) and getTodosByUser (line 143) build SQL by interpolation or concatenation and are SQL-injectable. Use $1-style placeholders with a params array, as the other functions in the file already do. For searchTodos put the % wildcards in the bound value. getTodosByUser also exposes cross-user data if the injection is exploited.
   - Files: src/todo.ts

2. 🚨 **security**: Change searchTodosByStatus to take a boolean (or parse and whitelist 'true'/'false' at the boundary) so unvalidated strings never reach the query. Confirm that getTodosByUser takes userId from the authenticated session and checks the caller's right to read that user's todos; this could not be verified from the patch.
   - Files: src/todo.ts

3. ⚠️ **testing**: The PR adds no tests, and the 0% coverage figure for the changed lines is an estimate from reading the test file. Add tests that mock or spy on db.query (the MockDatabase returns [] and records nothing) and assert on the SQL text and params. Cover injection payloads, the happy path for each function, status validation, and db.query rejection. The injection tests should fail against the current code and pass after the fix.
   - Files: src/todo.test.ts, src/todo.ts

4. 📝 **correctness**: Add ORDER BY created_at DESC to match existing list queries. Escape LIKE wildcards (%, _, \) and cap keyword length. Add LIMIT/OFFSET pagination. Replace SELECT * and 'rows as Todo[]' with explicit columns aliased to createdAt, or a shared row-mapping helper, because the created_at to createdAt mismatch is hidden by the cast.
   - Files: src/todo.ts

5. 📝 **maintainability**: Remove the 'VULNERABILITY'/'VULNERABLE' comments, which contradict the file header's 'Clean, secure implementation' claim, and replace them with behavioural JSDoc. If the code is an intentional training example, isolate it so it cannot ship.
   - Files: src/todo.ts

## 📁 File Details

### 📄 `src/todo.ts`

**Quality Score:** 8/100 | **Coverage:** ~0%

#### Issues (8)
  - Line 121: `critical` SQL injection in searchTodos. The keyword is interpolated into two LIKE clauses and db.query is called with no params. An input such as ' OR '1'='1 returns every todo, and UNION or stacked-statement payloads are possible. Impact depends on the real driver, which is unverified because the repo database is a mock. The code breaks the file's own parameterized-query convention.
  - Line 132: `critical` SQL injection in searchTodosByStatus. completed is a string concatenated unquoted into the WHERE clause, so input like '1 OR 1=1' or 'true; DROP TABLE todos' is executed as SQL. Quote-escaping would not help because the value is unquoted. The string type also does not match Todo.completed: boolean.
  - Line 143: `critical` SQL injection in getTodosByUser. userId is interpolated inside single quotes in a JOIN query, so a value like x' OR '1'='1 returns every user's todos and UNION extraction is possible. Because the query scopes data by user, a bypass exposes other users' data. Whether userId comes from the authenticated session or the request cannot be determined from the patch.

  *...and 5 more*

#### Test Gaps (9)
  - `searchTodos, new-file lines 119-124 (interpolated LIKE query)` (critical priority)
  - `searchTodos, lines 119-124 (happy path and return value)` (high priority)

  *...and 7 more*

#### Refactoring Opportunities (5)
  - **extract-function**: Each new function repeats 'const rows = await db.query(...); return rows as Todo[];'. Extract one private helper so the cast lives in one place. Only the three new functions are confirmed to follow this shape; single-row lookups such as getTodoById return rows[0] and would not use it.
  - **modernize**: The parameter is typed string, but Todo.completed and updateTodoStatus use boolean. Align the signature with Todo['completed']. Callers passing strings (e.g. from a route handler) would need to convert at the boundary; callers are not visible, so this may be a breaking signature change.

  *...and 3 more*

---

*Generated at 2026-12-02T00:00:00Z • Duration: 240417ms*
