const GITHUB_API = 'https://api.github.com';
const SEGMENT_RE = /^[a-zA-Z0-9_.-]+$/;

function assertValidSegment(value, label) {
  if (!value || !SEGMENT_RE.test(value)) {
    const err = new Error(`Invalid GitHub ${label}`);
    err.statusCode = 400;
    throw err;
  }
  return encodeURIComponent(value);
}

export function parseGitHubRepoInput(input) {
  const cleaned = input.trim().replace(/\.git$/i, '').replace(/\/+$/, '');
  const urlMatch = cleaned.match(
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)(?:\/.*)?$/i
  );
  if (urlMatch) {
    return { owner: urlMatch[1], repo: urlMatch[2] };
  }
  const shortMatch = cleaned.match(/^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)$/);
  if (shortMatch) {
    return { owner: shortMatch[1], repo: shortMatch[2] };
  }
  return null;
}

async function githubFetch(path) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'DevBoard-App',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  const res = await fetch(`${GITHUB_API}${path}`, { headers });
  if (res.status === 404) {
    const err = new Error('GitHub repository, issue, or user not found');
    err.statusCode = 404;
    throw err;
  }
  if (res.status === 403) {
    const err = new Error('GitHub API rate limit exceeded. Try again later or configure GITHUB_TOKEN.');
    err.statusCode = 429;
    throw err;
  }
  if (!res.ok) {
    const err = new Error(`GitHub API error (${res.status})`);
    err.statusCode = 502;
    throw err;
  }
  return res.json();
}

export async function fetchRepoMetadata(owner, repo) {
  const safeOwner = assertValidSegment(owner, 'owner');
  const safeRepo = assertValidSegment(repo, 'repository');
  const data = await githubFetch(`/repos/${safeOwner}/${safeRepo}`);
  return {
    owner: data.owner?.login || owner,
    repo: data.name || repo,
    fullName: data.full_name || `${owner}/${repo}`,
    description: data.description || '',
    url: data.html_url,
    stars: data.stargazers_count || 0,
    forks: data.forks_count || 0,
    openIssuesCount: data.open_issues_count || 0,
    language: data.language || 'Unknown',
    defaultBranch: data.default_branch || 'main',
  };
}

export async function fetchUserRepos(username) {
  const safeUser = assertValidSegment(username, 'username');
  const data = await githubFetch(`/users/${safeUser}/repos?sort=updated&per_page=12`);
  return data.map((r) => ({
    owner: r.owner?.login || username,
    repo: r.name,
    fullName: r.full_name,
    description: r.description || '',
    url: r.html_url,
    stars: r.stargazers_count || 0,
    forks: r.forks_count || 0,
    language: r.language || 'Unknown',
  }));
}

export async function fetchRepoIssues(owner, repo, state = 'all') {
  const safeOwner = assertValidSegment(owner, 'owner');
  const safeRepo = assertValidSegment(repo, 'repository');
  const safeState = ['open', 'closed', 'all'].includes(state) ? state : 'all';
  const data = await githubFetch(`/repos/${safeOwner}/${safeRepo}/issues?state=${safeState}&per_page=30`);
  return data
    .filter((item) => !item.pull_request)
    .map((issue) => ({
      id: issue.id,
      number: issue.number,
      title: issue.title,
      body: issue.body || '',
      state: issue.state,
      url: issue.html_url,
      author: issue.user?.login || 'unknown',
      authorAvatar: issue.user?.avatar_url || '',
      labels: (issue.labels || []).map((l) => ({ name: l.name, color: l.color })),
      createdAt: issue.created_at,
    }));
}

export async function fetchRepoIssue(owner, repo, issueNumber) {
  const safeOwner = assertValidSegment(owner, 'owner');
  const safeRepo = assertValidSegment(repo, 'repository');
  const num = Number(issueNumber);
  if (!Number.isInteger(num) || num <= 0) {
    const err = new Error('Invalid issue number');
    err.statusCode = 400;
    throw err;
  }
  const issue = await githubFetch(`/repos/${safeOwner}/${safeRepo}/issues/${num}`);
  if (issue.pull_request) {
    const err = new Error('Pull requests cannot be converted as issues');
    err.statusCode = 400;
    throw err;
  }
  return {
    number: issue.number,
    title: issue.title,
    body: issue.body || '',
    url: issue.html_url,
  };
}

export async function fetchRepoPulls(owner, repo, state = 'all') {
  const safeOwner = assertValidSegment(owner, 'owner');
  const safeRepo = assertValidSegment(repo, 'repository');
  const safeState = ['open', 'closed', 'all'].includes(state) ? state : 'all';
  const data = await githubFetch(`/repos/${safeOwner}/${safeRepo}/pulls?state=${safeState}&per_page=30`);
  return data.map((pr) => ({
    id: pr.id,
    number: pr.number,
    title: pr.title,
    state: pr.state,
    merged: Boolean(pr.merged_at),
    url: pr.html_url,
    author: pr.user?.login || 'unknown',
    authorAvatar: pr.user?.avatar_url || '',
    createdAt: pr.created_at,
  }));
}

export async function fetchRepoCommits(owner, repo) {
  const safeOwner = assertValidSegment(owner, 'owner');
  const safeRepo = assertValidSegment(repo, 'repository');
  const data = await githubFetch(`/repos/${safeOwner}/${safeRepo}/commits?per_page=15`);
  return data.map((c) => ({
    sha: c.sha?.slice(0, 7),
    message: c.commit?.message?.split('\n')[0] || '',
    author: c.commit?.author?.name || c.author?.login || 'unknown',
    date: c.commit?.author?.date,
    url: c.html_url,
  }));
}
