import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.join(__dirname, 'config.json');
const outDir = path.join(__dirname, 'data');
const outPath = path.join(outDir, 'github.json');

const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;

// Official GitHub Linguist colors for public REST fallback
const LINGUIST_COLORS = {
  TypeScript: '#3178C6',
  JavaScript: '#F1E05A',
  Python: '#3572A5',
  Dart: '#00B4AB',
  Java: '#B07219',
  'C++': '#F34B7D',
  C: '#555555',
  HTML: '#E34C26',
  CSS: '#563D7C',
  'Jupyter Notebook': '#DA5B0B',
  PHP: '#4F5D95',
  CMake: '#DA3434',
  Swift: '#F05138',
  Kotlin: '#A97BFF',
  Shell: '#89E051',
  Ruby: '#701516',
  Go: '#00ADD8',
  Rust: '#DEA584',
  ObjectiveC: '#438EFF',
  'Objective-C': '#438EFF',
  SCSS: '#C6538C',
};

function computeStreaks(flatDays) {
  let longest = { count: 0, start: null, end: null };
  let run = { count: 0, start: null, end: null };

  for (const day of flatDays) {
    if (day.contributionCount > 0) {
      if (run.count === 0) run.start = day.date;
      run.count += 1;
      run.end = day.date;
      if (run.count >= longest.count) {
        longest = { ...run };
      }
    } else {
      run = { count: 0, start: null, end: null };
    }
  }

  let current = { count: 0, start: null, end: null };
  for (let i = flatDays.length - 1; i >= 0; i--) {
    const day = flatDays[i];
    if (day.contributionCount > 0) {
      if (current.count === 0) current.end = day.date;
      current.start = day.date;
      current.count += 1;
    } else if (i === flatDays.length - 1) {
      // Allow today to still be 0 without breaking yesterday's active streak
      continue;
    } else {
      break;
    }
  }
  return { current, longest };
}

async function fetchWithGraphQL(authToken) {
  const query = `
  query($login: String!) {
    user(login: $login) {
      login
      name
      followers { totalCount }
      repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
        totalCount
        nodes {
          name
          stargazerCount
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
      pullRequests { totalCount }
      issues { totalCount }
      contributionsCollection {
        totalCommitContributions
        restrictedContributionsCount
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
      }
    }
  }
  `;

  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${authToken}`,
      'Content-Type': 'application/json',
      'User-Agent': `${config.username}-profile-cards`,
    },
    body: JSON.stringify({ query, variables: { login: config.username } }),
  });

  if (!res.ok) {
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${await res.text()}`);
  }
  const payload = await res.json();
  if (payload.errors) {
    throw new Error(`GitHub GraphQL errors: ${JSON.stringify(payload.errors)}`);
  }
  const user = payload.data?.user;
  if (!user) throw new Error(`GitHub user '${config.username}' not found.`);

  const repos = user.repositories.nodes || [];
  const totalStars = repos.reduce((sum, r) => sum + (r.stargazerCount || 0), 0);

  const langMap = new Map();
  for (const repo of repos) {
    for (const edge of repo.languages?.edges || []) {
      const name = edge.node.name;
      const prev = langMap.get(name) || { name, color: edge.node.color || LINGUIST_COLORS[name] || '#60A5FA', size: 0 };
      prev.size += edge.size;
      langMap.set(name, prev);
    }
  }
  const languages = [...langMap.values()].sort((a, b) => b.size - a.size);

  const cal = user.contributionsCollection.contributionCalendar;
  const weeks = cal.weeks || [];
  const flatDays = weeks.flatMap((w) => w.contributionDays || []);
  const { current, longest } = computeStreaks(flatDays);

  return {
    fetchedAt: new Date().toISOString(),
    source: 'github-graphql',
    isSample: false,
    stats: {
      commits:
        (user.contributionsCollection.totalCommitContributions || 0) +
        (user.contributionsCollection.restrictedContributionsCount || 0),
      prs: user.pullRequests?.totalCount || 0,
      issues: user.issues?.totalCount || 0,
      stars: totalStars,
      repos: user.repositories?.totalCount || repos.length,
      followers: user.followers?.totalCount || 0,
    },
    languages,
    streak: {
      totalContributions: cal.totalContributions || 0,
      current,
      longest,
      weeks,
    },
  };
}

async function fetchPublicRealData() {
  const headers = {
    'User-Agent': `${config.username}-profile-cards`,
    Accept: 'application/vnd.github+json',
  };

  const getJson = async (url) => {
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error(`GitHub API HTTP ${res.status} for ${url}`);
    return res.json();
  };

  const [user, repos, prRes, issueRes, commitRes, contribHtml] = await Promise.all([
    getJson(`https://api.github.com/users/${config.username}`),
    getJson(`https://api.github.com/users/${config.username}/repos?per_page=100&type=owner`),
    getJson(`https://api.github.com/search/issues?q=author:${config.username}+type:pr`),
    getJson(`https://api.github.com/search/issues?q=author:${config.username}+type:issue`),
    getJson(`https://api.github.com/search/commits?q=author:${config.username}`),
    fetch(`https://github.com/users/${config.username}/contributions`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
    }).then((r) => (r.ok ? r.text() : '')),
  ]);

  const ownRepos = (repos || []).filter((r) => !r.fork);
  const totalStars = ownRepos.reduce((sum, r) => sum + (r.stargazers_count || 0), 0);

  // Fetch exact byte-level languages across owned public repos
  const langMap = new Map();
  for (const repo of ownRepos) {
    try {
      const langs = await getJson(repo.languages_url);
      for (const [name, bytes] of Object.entries(langs || {})) {
        const prev = langMap.get(name) || { name, color: LINGUIST_COLORS[name] || '#60A5FA', size: 0 };
        prev.size += bytes;
        langMap.set(name, prev);
      }
    } catch {
      if (repo.language) {
        const prev = langMap.get(repo.language) || {
          name: repo.language,
          color: LINGUIST_COLORS[repo.language] || '#60A5FA',
          size: 0,
        };
        prev.size += Math.max(1, repo.size || 1);
        langMap.set(repo.language, prev);
      }
    }
  }
  const languages = [...langMap.values()].sort((a, b) => b.size - a.size);

  // Parse real 52-week contribution calendar from GitHub's public contributions markup
  const totalMatch = contribHtml.match(/([\d,]+)\s+contributions?\s+in the last year/i);
  const totalContributions = totalMatch ? parseInt(totalMatch[1].replaceAll(',', ''), 10) : 0;

  const levelMap = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];
  const dayMatches = [...contribHtml.matchAll(/data-date="(\d{4}-\d{2}-\d{2})"[^>]*data-level="(\d)"/g)];
  const parsedDays = dayMatches
    .map((m) => {
      const lvl = parseInt(m[2], 10);
      return {
        date: m[1],
        contributionCount: lvl > 0 ? lvl : 0,
        contributionLevel: levelMap[lvl] || 'NONE',
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  const weeks = [];
  let curWeek = [];
  for (const d of parsedDays) {
    const dow = new Date(`${d.date}T00:00:00Z`).getUTCDay();
    if (dow === 0 && curWeek.length > 0) {
      weeks.push({ contributionDays: curWeek });
      curWeek = [];
    }
    curWeek.push(d);
  }
  if (curWeek.length > 0) weeks.push({ contributionDays: curWeek });

  const { current, longest } = computeStreaks(parsedDays);

  return {
    fetchedAt: new Date().toISOString(),
    source: 'github-public-rest',
    isSample: false,
    stats: {
      commits: commitRes?.total_count || 0,
      prs: prRes?.total_count || 0,
      issues: issueRes?.total_count || 0,
      stars: totalStars,
      repos: user?.public_repos ?? ownRepos.length,
      followers: user?.followers || 0,
    },
    languages,
    streak: {
      totalContributions,
      current,
      longest,
      weeks,
    },
  };
}

let data;
if (token) {
  data = await fetchWithGraphQL(token);
} else {
  console.log('No GITHUB_TOKEN found — fetching real public GitHub stats via public API...');
  try {
    data = await fetchPublicRealData();
  } catch (err) {
    console.log(`Could not fetch public GitHub stats (${err.message}) — exiting cleanly without error.`);
    process.exit(0);
  }
}

await fs.mkdir(outDir, { recursive: true });
await fs.writeFile(outPath, JSON.stringify(data, null, 2), 'utf8');
console.log(
  `Fetched LIVE GitHub data (${data.source}) for @${config.username}: ` +
  `${data.stats.commits} commits, ${data.stats.repos} repos, ${data.streak.totalContributions} contributions/yr, ` +
  `longest streak ${data.streak.longest.count}d`
);
