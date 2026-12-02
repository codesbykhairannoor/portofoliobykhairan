import { NextResponse } from "next/server";

export const revalidate = 43200; // Revalidate every 12 hours (auto-updates daily)

export interface PackageStats {
  weekly: number;
  total: number;
  dailyDownloads: number;
  yesterdayDownloads: number;
  clones: number;
  uniques: number;
  dailyClones: number;
  yesterdayClones: number;
  dailyUniques: number;
}

interface PackageRegistryConfig {
  npm?: string;
  pypi?: string;
  crates?: string[];
  repo?: string;
}

const REGISTRY_CONFIG: Record<string, PackageRegistryConfig> = {
  "zakat-mal": {
    npm: "zakat-mal",
    repo: "codesbykhairannoor/zakat-mal",
  },
  "pethertz": {
    npm: "pethertz",
    repo: "codesbykhairannoor/pethertz",
  },
  "smuggle-shield": {
    npm: "smuggle-shield",
    repo: "codesbykhairannoor/smuggle-shield",
  },
  "dualtrust": {
    pypi: "dualtrust",
    repo: "codesbykhairannoor/dual-trust",
  },
  "corvin": {
    pypi: "corvin",
    repo: "codesbykhairannoor/corvin",
  },
  "capybala": {
    pypi: "capybala",
    repo: "codesbykhairannoor/capybala",
  },
  "codechisel": {
    npm: "codechisel",
    pypi: "codechisel",
    crates: ["codechisel-core", "codechisel-index", "codechisel-mcp", "codechisel-cli"],
    repo: "codesbykhairannoor/codechisel",
  },
  "driftanchor": {
    npm: "driftanchor",
    pypi: "driftanchor",
    crates: ["driftanchor-core", "driftanchor-cli"],
    repo: "codesbykhairannoor/driftanchor",
  },
  "handlemyfile": {
    npm: "handlemyfile",
    pypi: "handlemyfile",
    crates: ["handlemyfile"],
    repo: "codesbykhairannoor/handlemyfilewasm",
  },
};

async function fetchNpmDownloads(pkg: string, today: string) {
  let weekly = 0;
  let total = 0;
  let dailyDownloads = 0;
  let yesterdayDownloads = 0;
  let ok = false;

  try {
    const [resRange, resTotal] = await Promise.all([
      fetch(`https://api.npmjs.org/downloads/range/last-week/${pkg}`, {
        next: { revalidate: 43200 },
      }),
      fetch(`https://api.npmjs.org/downloads/point/2024-01-01:${today}/${pkg}`, {
        next: { revalidate: 43200 },
      }),
    ]);

    if (resRange.ok) {
      ok = true;
      const dataRange = await resRange.json();
      const days = dataRange?.downloads;
      if (Array.isArray(days) && days.length > 0) {
        const last = days[days.length - 1];
        const prev = days[days.length - 2];
        if (typeof last?.downloads === "number") {
          dailyDownloads = last.downloads;
        }
        if (typeof prev?.downloads === "number") {
          yesterdayDownloads = prev.downloads;
        }
        weekly = days.reduce((sum: number, d: { downloads?: number }) => sum + (d.downloads || 0), 0);
      }
    } else if (resRange.status === 404) {
      // Newly published npm package with no download history yet
      ok = true;
    }

    if (resTotal.ok) {
      ok = true;
      const dataTotal = await resTotal.json();
      if (typeof dataTotal.downloads === "number") {
        total = dataTotal.downloads;
      }
    } else if (resTotal.status === 404) {
      ok = true;
    }
  } catch {
    // Handled by caller fallback
  }

  return { ok, weekly, total, dailyDownloads, yesterdayDownloads };
}

async function fetchPypiDownloads(pkg: string) {
  let weekly = 0;
  let total = 0;
  let dailyDownloads = 0;
  let ok = false;

  try {
    const [resRecent, resOverall] = await Promise.all([
      fetch(`https://pypistats.org/api/packages/${pkg}/recent`, {
        next: { revalidate: 43200 },
      }),
      fetch(`https://pypistats.org/api/packages/${pkg}/overall`, {
        next: { revalidate: 43200 },
      }),
    ]);

    if (resRecent.ok) {
      ok = true;
      const dataRecent = await resRecent.json();
      const lastDay = dataRecent?.data?.last_day;
      const lastWeek = dataRecent?.data?.last_week;
      if (typeof lastDay === "number") {
        dailyDownloads = lastDay;
      }
      if (typeof lastWeek === "number") {
        weekly = lastWeek;
      }
    }

    if (resOverall.ok) {
      ok = true;
      const dataOverall = await resOverall.json();
      const items = dataOverall?.data;
      if (Array.isArray(items)) {
        const sumWithoutMirrors = items
          .filter((it: { category?: string }) => it.category === "without_mirrors")
          .reduce((acc: number, it: { downloads?: number }) => acc + (it.downloads || 0), 0);
        if (sumWithoutMirrors > 0) {
          total = sumWithoutMirrors;
        }
      }
    }
  } catch {
    // Handled by caller fallback
  }

  return { ok, weekly, total, dailyDownloads };
}

async function fetchCrateDownloads(crateName: string) {
  try {
    const res = await fetch(`https://crates.io/api/v1/crates/${crateName}`, {
      headers: {
        "User-Agent": "Khairan-Portfolio-Metrics/1.0 (https://github.com/codesbykhairannoor)",
      },
      next: { revalidate: 43200 },
    });
    if (res.ok) {
      const data = await res.json();
      const downloads = data?.crate?.downloads;
      if (typeof downloads === "number") {
        return { ok: true, total: downloads };
      }
    }
  } catch {
    // Handled by caller fallback
  }
  return { ok: false, total: 0 };
}

export async function GET() {
  const today = new Date().toISOString().split("T")[0];
  const ghToken = process.env.GITHUB_TOKEN;

  // Baseline fallbacks in case of registry/GitHub network hiccups
  const fallbacks: Record<string, PackageStats> = {
    "zakat-mal": {
      weekly: 267,
      total: 1211,
      dailyDownloads: 4,
      yesterdayDownloads: 2,
      clones: 242,
      uniques: 89,
      dailyClones: 3,
      yesterdayClones: 4,
      dailyUniques: 2,
    },
    "pethertz": {
      weekly: 606,
      total: 606,
      dailyDownloads: 42,
      yesterdayDownloads: 25,
      clones: 272,
      uniques: 120,
      dailyClones: 4,
      yesterdayClones: 1,
      dailyUniques: 4,
    },
    "smuggle-shield": {
      weekly: 476,
      total: 476,
      dailyDownloads: 18,
      yesterdayDownloads: 14,
      clones: 53,
      uniques: 25,
      dailyClones: 1,
      yesterdayClones: 2,
      dailyUniques: 1,
    },
    "dualtrust": {
      weekly: 743,
      total: 785,
      dailyDownloads: 6,
      yesterdayDownloads: 12,
      clones: 835,
      uniques: 315,
      dailyClones: 6,
      yesterdayClones: 12,
      dailyUniques: 3,
    },
    "corvin": {
      weekly: 888,
      total: 888,
      dailyDownloads: 103,
      yesterdayDownloads: 75,
      clones: 191,
      uniques: 101,
      dailyClones: 33,
      yesterdayClones: 43,
      dailyUniques: 19,
    },
    "capybala": {
      weekly: 324,
      total: 324,
      dailyDownloads: 3,
      yesterdayDownloads: 15,
      clones: 893,
      uniques: 292,
      dailyClones: 11,
      yesterdayClones: 48,
      dailyUniques: 7,
    },
    "codechisel": {
      weekly: 53,
      total: 79,
      dailyDownloads: 53,
      yesterdayDownloads: 0,
      clones: 0,
      uniques: 0,
      dailyClones: 0,
      yesterdayClones: 0,
      dailyUniques: 0,
    },
    "driftanchor": {
      weekly: 52,
      total: 60,
      dailyDownloads: 52,
      yesterdayDownloads: 0,
      clones: 0,
      uniques: 0,
      dailyClones: 0,
      yesterdayClones: 0,
      dailyUniques: 0,
    },
    "handlemyfile": {
      weekly: 179,
      total: 1227,
      dailyDownloads: 127,
      yesterdayDownloads: 4,
      clones: 0,
      uniques: 0,
      dailyClones: 0,
      yesterdayClones: 0,
      dailyUniques: 0,
    },
  };

  const stats: Record<string, PackageStats> = Object.fromEntries(
    Object.entries(fallbacks).map(([k, v]) => [k, { ...v }])
  );

  // 1. Fetch NPM, PyPI, and Crates.io Downloads per package
  await Promise.all(
    Object.entries(REGISTRY_CONFIG).map(async ([key, cfg]) => {
      const [npmRes, pypiRes, cratesRes] = await Promise.all([
        cfg.npm ? fetchNpmDownloads(cfg.npm, today) : Promise.resolve(null),
        cfg.pypi ? fetchPypiDownloads(cfg.pypi) : Promise.resolve(null),
        cfg.crates && cfg.crates.length > 0
          ? Promise.all(cfg.crates.map((c) => fetchCrateDownloads(c)))
          : Promise.resolve([]),
      ]);

      const anySuccess =
        Boolean(npmRes?.ok) ||
        Boolean(pypiRes?.ok) ||
        cratesRes.some((c) => c.ok);

      if (!anySuccess) {
        return; // Keep fallback
      }

      const liveTotal =
        (npmRes?.ok ? npmRes.total : 0) +
        (pypiRes?.ok ? pypiRes.total : 0) +
        cratesRes.reduce((sum, c) => sum + (c.ok ? c.total : 0), 0);

      const liveWeekly =
        (npmRes?.ok ? npmRes.weekly : 0) +
        (pypiRes?.ok ? pypiRes.weekly : 0);

      const liveDaily =
        (npmRes?.ok ? npmRes.dailyDownloads : 0) +
        (pypiRes?.ok ? pypiRes.dailyDownloads : 0);

      const liveYesterday = npmRes?.ok ? npmRes.yesterdayDownloads : stats[key].yesterdayDownloads;

      if (liveTotal > 0) {
        stats[key].total = liveTotal;
      }
      if (liveWeekly > 0) {
        stats[key].weekly = liveWeekly;
      }
      if (liveDaily > 0) {
        stats[key].dailyDownloads = liveDaily;
      }
      if (npmRes?.ok && npmRes.yesterdayDownloads > 0) {
        stats[key].yesterdayDownloads = liveYesterday;
      }
    })
  );

  // 2. Fetch GitHub Repository Clones (Daily & Total)
  if (ghToken) {
    await Promise.all(
      Object.entries(REGISTRY_CONFIG).map(async ([pkg, cfg]) => {
        if (!cfg.repo) return;
        try {
          const res = await fetch(`https://api.github.com/repos/${cfg.repo}/traffic/clones`, {
            headers: {
              Authorization: `Bearer ${ghToken}`,
              Accept: "application/vnd.github+json",
              "User-Agent": "Khairan-Portfolio-Metrics",
            },
            next: { revalidate: 43200 },
          });

          if (res.ok) {
            const data = await res.json();
            if (typeof data.count === "number") {
              stats[pkg].clones = data.count;
            }
            if (typeof data.uniques === "number") {
              stats[pkg].uniques = data.uniques;
            }
            const clones = data.clones;
            if (Array.isArray(clones) && clones.length > 0) {
              const last = clones[clones.length - 1];
              const prev = clones[clones.length - 2];
              if (typeof last?.count === "number") {
                stats[pkg].dailyClones = last.count;
              }
              if (typeof last?.uniques === "number") {
                stats[pkg].dailyUniques = last.uniques;
              }
              if (typeof prev?.count === "number") {
                stats[pkg].yesterdayClones = prev.count;
              }
            }
          }
        } catch {
          // Fallback already assigned
        }
      })
    );
  }

  // Compute Grand Totals & Daily Growth
  const totalDownloads = Object.values(stats).reduce((acc, curr) => acc + curr.total, 0);
  const weeklyDownloads = Object.values(stats).reduce((acc, curr) => acc + curr.weekly, 0);
  const todayDownloads = Object.values(stats).reduce((acc, curr) => acc + (curr.dailyDownloads || 0), 0);
  const yesterdayDownloads = Object.values(stats).reduce((acc, curr) => acc + (curr.yesterdayDownloads || 0), 0);

  const totalClones = Object.values(stats).reduce((acc, curr) => acc + curr.clones, 0);
  const totalUniqueClones = Object.values(stats).reduce((acc, curr) => acc + curr.uniques, 0);
  const todayClones = Object.values(stats).reduce((acc, curr) => acc + (curr.dailyClones || 0), 0);
  const yesterdayClones = Object.values(stats).reduce((acc, curr) => acc + (curr.yesterdayClones || 0), 0);

  return NextResponse.json({
    updatedAt: today,
    summary: {
      totalDownloads,
      weeklyDownloads,
      todayDownloads,
      yesterdayDownloads,
      totalClones,
      totalUniqueClones,
      todayClones,
      yesterdayClones,
      packagesCount: Object.keys(stats).length,
      preprintsCount: 2,
    },
    packages: stats,
  });
}
