const axios = require("axios");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  REST,
  Routes,
  SlashCommandBuilder,
} = require("discord.js");

const API_TIMEOUT = 15_000;
const SCORE_API_TIMEOUT = 30_000;
const ACCOUNT_FILE = path.join(__dirname, "data", "osu_accounts.json");
const TOP_PAGE_SIZE = 5;
const TOP_SESSION_TTL = 15 * 60 * 1000;
const TOP_COMPONENT_PREFIX = "osu_top";
const RECENT_COMPONENT_PREFIX = "osu_recent";
const topPaginationSessions = new Map();
const recentPaginationSessions = new Map();
const MODS = [
  [1, "NF"],
  [2, "EZ"],
  [4, "TD"],
  [8, "HD"],
  [16, "HR"],
  [32, "SD"],
  [64, "DT"],
  [128, "RX"],
  [256, "HT"],
  [512, "NC"],
  [1024, "FL"],
  [2048, "AT"],
  [4096, "SO"],
  [8192, "AP"],
  [16384, "PF"],
  [32768, "4K"],
  [65536, "5K"],
  [131072, "6K"],
  [262144, "7K"],
  [524288, "8K"],
  [1048576, "FI"],
  [2097152, "RD"],
  [4194304, "CN"],
  [8388608, "TP"],
  [16777216, "9K"],
  [536870912, "V2"],
];
const MODES = [
  { name: "vn!std", value: 0 },
  { name: "vn!taiko", value: 1 },
  { name: "vn!catch", value: 2 },
  { name: "vn!mania", value: 3 },
];
const SUPPORTED_MODES = [
  ...MODES,
  { name: "rx!std", value: 4 },
  { name: "rx!taiko", value: 5 },
  { name: "rx!catch", value: 6 },
  { name: "ap!std", value: 8 },
];
const MODE_TOKENS = new Map(
  SUPPORTED_MODES.map(({ name, value }) => [name.toLowerCase(), value]),
);
for (const [token, mode] of [
  ["osu!", 0],
  ["taiko!", 1],
  ["catch!", 2],
  ["mania!", 3],
  ["osu", 0],
  ["standard", 0],
  ["std", 0],
  ["taiko", 1],
  ["catch", 2],
  ["ctb", 2],
  ["catchthebeat", 2],
  ["mania", 3],
]) {
  MODE_TOKENS.set(token, mode);
}
const MODE_NAMES = new Map([
  ...MODES.map(({ name, value }) => [value, name]),
  [4, "rx!std"],
  [5, "rx!taiko"],
  [6, "rx!catch"],
  [8, "ap!std"],
]);
const EMBED_MODE_NAMES = new Map([
  [0, "osu!standard"],
  [1, "osu!taiko"],
  [2, "osu!catch"],
  [3, "osu!mania"],
]);
const SUPPORTED_MODE_VALUES = new Set(
  SUPPORTED_MODES.map(({ value }) => value),
);
const PREFERRED_MODE_COMMANDS = new Set([
  "profile",
  "u",
  "osu",
  "std",
  "top",
  "topscores",
  "t",
  "recent",
  "r",
  "rs",
  "recentpass",
  "rp",
  "rps",
]);

const COMMANDS = [
  {
    type: "profile",
    mode: 0,
    names: ["profile", "u", "osu", "std"],
    description: "View a player's profile and mode statistics on Inlayo's osu private server.",
  },
  {
    type: "profile",
    mode: 3,
    names: ["profilemania", "maniaprofile", "profilem", "mania"],
    description: "View a player's mania profile on Inlayo's osu private server.",
  },
  {
    type: "profile",
    mode: 1,
    names: ["profiletaiko", "taikoprofile", "profilet", "taiko"],
    description: "View a player's taiko profile on Inlayo's osu private server.",
  },
  {
    type: "profile",
    mode: 2,
    names: [
      "profilectb",
      "ctbprofile",
      "profilec",
      "profilecatch",
      "catchprofile",
      "catch",
      "catchthebeat",
      "fruits",
      "ctb",
    ],
    description: "View a player's catch profile on Inlayo's osu private server.",
  },
  {
    type: "top",
    mode: 0,
    names: ["top", "topscores", "toposu", "topstd", "topstandard", "topo", "tops", "t", "osutop", "ot", "st"],
    description: "View a player's top scores on Inlayo's osu private server.",
  },
  {
    type: "top",
    mode: 3,
    names: ["topmania", "topm", "tm", "maniatop", "mt", "mtop"],
    description: "View a player's mania top scores on Inlayo's osu private server.",
  },
  {
    type: "top",
    mode: 1,
    names: ["toptaiko", "topt", "tt", "taikotop"],
    description: "View a player's taiko top scores on Inlayo's osu private server.",
  },
  {
    type: "top",
    mode: 2,
    names: ["topctb", "topc", "topcatch", "topcatchthebeat", "tc", "ctbtop", "ct"],
    description: "View a player's catch top scores on Inlayo's osu private server.",
  },
  {
    type: "recent",
    mode: 0,
    names: ["recent", "r", "rs", "newplay"],
    description: "View a player's recent scores on Inlayo's osu private server.",
  },
  {
    type: "recent",
    mode: 3,
    names: ["recentmania", "rm"],
    description: "View a player's recent mania scores on Inlayo's osu private server.",
  },
  {
    type: "recent",
    mode: 1,
    names: ["recenttaiko", "rt"],
    description: "View a player's recent taiko scores on Inlayo's osu private server.",
  },
  {
    type: "recent",
    mode: 2,
    names: ["recentctb", "rc", "recentcatch"],
    description: "View a player's recent catch scores on Inlayo's osu private server.",
  },
  {
    type: "recent",
    mode: 0,
    names: ["recentpass", "rp", "rps"],
    description: "View a player's most recent pass on Inlayo's osu private server.",
    passes: true,
  },
  {
    type: "recent",
    mode: 3,
    names: ["recentpassmania", "rpm"],
    description: "View a player's most recent mania pass on Inlayo's osu private server.",
    passes: true,
  },
  {
    type: "recent",
    mode: 1,
    names: ["recentpasstaiko"],
    description: "View a player's most recent taiko pass on Inlayo's osu private server.",
    passes: true,
  },
  {
    type: "recent",
    mode: 2,
    names: ["recentpassctb"],
    description: "View a player's most recent catch pass on Inlayo's osu private server.",
    passes: true,
  },
  {
    type: "link",
    mode: 0,
    names: ["link"],
    description: "Link your Discord account to a username on Inlayo's osu private server.",
  },
  {
    type: "unlink",
    mode: 0,
    names: ["unlink"],
    description: "Remove your linked username from Inlayo's osu private server.",
  },
  {
    type: "mode",
    mode: 0,
    names: ["mode"],
    description: "Set your preferred game mode for osu! commands.",
  },
];

const commandByName = new Map(
  COMMANDS.flatMap((spec) => spec.names.map((name) => [name, spec])),
);
// Keep message-command aliases, but only expose each primary command in Discord's slash menu.
const slashCommandSpecs = COMMANDS.filter(
  (spec) => spec.names[0] === spec.type,
);
const commands = slashCommandSpecs.map((spec) => {
  const command = new SlashCommandBuilder()
    .setName(spec.type)
    .setDescription(spec.description);

  if (["profile", "top", "recent"].includes(spec.type)) {
    command.addStringOption((option) =>
      option
        .setName("username")
        .setDescription("Username on Inlayo's osu private server (optional if linked)")
        .setRequired(false),
    );
  } else if (spec.type === "link") {
    command.addStringOption((option) =>
      option
        .setName("username")
        .setDescription("Your username on Inlayo's osu private server")
        .setRequired(true),
    );
    command.addIntegerOption((option) =>
      addSupportedModeChoices(
        option.setName("mode").setDescription("Your preferred game mode"),
      ),
    );
  }

  if (spec.type === "mode") {
    command.addIntegerOption((option) =>
      addSupportedModeChoices(
        option
          .setName("mode")
          .setDescription("Your preferred game mode")
          .setRequired(true),
      ),
    );
  }

  if (["profile", "top", "recent"].includes(spec.type)) {
    command.addIntegerOption((option) =>
      addSupportedModeChoices(
        option.setName("mode").setDescription("Game mode"),
      ),
    );
  }

  if (spec.type === "top") {
    command.addIntegerOption((option) =>
      option
        .setName("limit")
        .setDescription("Number of scores to display (1-10)")
        .setMinValue(1)
        .setMaxValue(10),
    );
  }

  if (spec.type === "top" || spec.type === "recent") {
    command.addIntegerOption((option) =>
      option
        .setName("index")
        .setDescription("Score position to display (1-100)")
        .setMinValue(1)
        .setMaxValue(100),
    );
  }

  return command.toJSON();
});

function addSupportedModeChoices(option) {
  return option.addChoices(...SUPPORTED_MODES);
}

function getApiBaseUrl() {
  const configuredUrl = process.env.INLAYO_API_BASE;
  if (!configuredUrl) {
    throw new Error("INLAYO_API_BASE is not configured.");
  }

  const url = new URL(configuredUrl);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("INLAYO_API_BASE must use HTTP or HTTPS.");
  }

  const basePath = url.pathname.replace(/\/+$/, "");
  return `${url.origin}${basePath}/v2`;
}

function getServerUrls() {
  const apiUrl = new URL(process.env.INLAYO_API_BASE);
  const serverHost = apiUrl.hostname.replace(/^api\./i, "");
  const serverOrigin = `${apiUrl.protocol}//osu.${serverHost}${apiUrl.port ? `:${apiUrl.port}` : ""}`;

  return {
    profile: (playerId) => `${serverOrigin}/u/${playerId}`,
    score: (scoreId) => `${serverOrigin}/s/${scoreId}`,
    avatar: (playerId) =>
      `${apiUrl.protocol}//a.${serverHost}${apiUrl.port ? `:${apiUrl.port}` : ""}/${playerId}`,
    beatmap: (beatmapId) => `${serverOrigin}/b/${beatmapId}`,
    beatmapThumbnail: (beatmapsetId) =>
      `https://assets.ppy.sh/beatmaps/${beatmapsetId}/covers/list@2x.jpg`,
  };
}

function loadLinkedAccounts() {
  if (!fs.existsSync(ACCOUNT_FILE)) {
    return {};
  }

  const parsed = JSON.parse(fs.readFileSync(ACCOUNT_FILE, "utf8"));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Linked account data must be a JSON object.");
  }

  return parsed;
}

function getLinkedAccount(userId) {
  if (!userId) {
    return null;
  }

  const account = loadLinkedAccounts()[userId];
  if (typeof account === "string") {
    return account;
  }

  return typeof account?.username === "string" ? account.username : null;
}

function getPreferredMode(userId) {
  if (!userId) {
    return null;
  }

  const account = loadLinkedAccounts()[userId];
  const preferredMode =
    account && typeof account === "object" ? account.preferredMode : null;
  return SUPPORTED_MODE_VALUES.has(preferredMode) ? preferredMode : null;
}

function saveLinkedAccount(userId, username, preferredMode) {
  const accounts = loadLinkedAccounts();
  const currentAccount = accounts[userId];
  const currentPreferredMode =
    currentAccount && typeof currentAccount === "object"
      ? currentAccount.preferredMode
      : null;
  accounts[userId] = {
    username,
    preferredMode: SUPPORTED_MODE_VALUES.has(preferredMode)
      ? preferredMode
      : SUPPORTED_MODE_VALUES.has(currentPreferredMode)
        ? currentPreferredMode
        : 0,
  };
  writeLinkedAccounts(accounts);
}

function writeLinkedAccounts(accounts) {
  fs.mkdirSync(path.dirname(ACCOUNT_FILE), { recursive: true });

  const temporaryFile = `${ACCOUNT_FILE}.tmp`;
  fs.writeFileSync(temporaryFile, JSON.stringify(accounts, null, 2), "utf8");
  fs.renameSync(temporaryFile, ACCOUNT_FILE);
}

function removeLinkedAccount(userId) {
  const accounts = loadLinkedAccounts();
  if (!Object.hasOwn(accounts, userId)) {
    return false;
  }

  delete accounts[userId];
  writeLinkedAccounts(accounts);
  return true;
}

function getDiscordUserId(interaction) {
  return interaction.user?.id ?? interaction.member?.user?.id ?? null;
}

async function apiGet(path, params, timeout = API_TIMEOUT) {
  const response = await axios.get(`${getApiBaseUrl()}${path}`, {
    params,
    timeout,
  });
  const payload = response.data;

  if (payload?.status !== "success") {
    const error = new Error(payload?.error || "Unexpected Inlayo API response.");
    error.response = { status: response.status };
    throw error;
  }

  return payload.data;
}

async function getPlayer(username) {
  let player;
  try {
    player = await apiGet(
      `/players/${encodeURIComponent(username)}`,
      { key: "username" },
    );
  } catch (error) {
    if (error.response?.status !== 404 || !username.includes("_")) {
      throw error;
    }

    player = await apiGet(
      `/players/${encodeURIComponent(username.replace(/_/g, " "))}`,
      { key: "username" },
    );
  }

  if (!player || !Number.isInteger(player.id)) {
    throw new Error("Inlayo API returned an invalid player.");
  }

  return player;
}

async function getPlayerModeStats(playerId, mode) {
  return apiGet(`/players/${playerId}/stats/${mode}`);
}

async function getPlayerScores(
  playerId,
  mode,
  scope,
  limit,
  includeFailed,
  offset,
  timeout = API_TIMEOUT,
) {
  const scores = await apiGet(
    `/players/${playerId}/scores`,
    {
      scope,
      mode,
      limit,
      offset,
      include_failed: includeFailed,
      pp_only: scope === "best",
    },
    timeout,
  );

  if (!Array.isArray(scores)) {
    throw new Error("Inlayo API returned an invalid score list.");
  }

  return scores;
}

function getVanillaMode(mode) {
  return mode >= 4 && mode <= 6 ? mode - 4 : mode === 8 ? 0 : mode;
}

function parseMessageModeArguments(args, defaultMode) {
  const remainingArgs = [];
  let requestedBaseMode;
  let requestedVariant;

  for (const arg of args) {
    const token = arg.toLowerCase().replace(/^-+/, "");
    if (["vn", "vanilla"].includes(token)) {
      if (requestedVariant && requestedVariant !== "vn") {
        return { error: "Choose only one mode variant: `-vn`, `-rx`, or `-ap`." };
      }
      requestedVariant = "vn";
      continue;
    }
    if (["rx", "relax"].includes(token)) {
      if (requestedVariant && requestedVariant !== "rx") {
        return { error: "Choose only one mode variant: `-vn`, `-rx`, or `-ap`." };
      }
      requestedVariant = "rx";
      continue;
    }
    if (["ap", "autopilot"].includes(token)) {
      if (requestedVariant && requestedVariant !== "ap") {
        return { error: "Choose only one mode variant: `-vn`, `-rx`, or `-ap`." };
      }
      requestedVariant = "ap";
      continue;
    }

    const tokenMode = MODE_TOKENS.get(token);
    if (tokenMode === undefined) {
      remainingArgs.push(arg);
      continue;
    }

    const baseMode = getVanillaMode(tokenMode);
    if (requestedBaseMode !== undefined && requestedBaseMode !== baseMode) {
      return { error: "Choose only one game mode: `-std`, `-taiko`, `-catch`, or `-mania`." };
    }
    requestedBaseMode = baseMode;

    const tokenVariant = tokenMode >= 4 && tokenMode <= 6
      ? "rx"
      : tokenMode === 8
        ? "ap"
        : null;
    if (tokenVariant) {
      if (requestedVariant && requestedVariant !== tokenVariant) {
        return { error: "The mode and variant options conflict." };
      }
      requestedVariant = tokenVariant;
    }
  }

  if (requestedBaseMode === undefined && requestedVariant === undefined) {
    return { args: remainingArgs, mode: undefined };
  }

  const baseMode = requestedBaseMode ?? getVanillaMode(defaultMode ?? 0);
  let mode = baseMode;
  if (requestedVariant === "rx") {
    if (baseMode > 2) {
      return { error: "Relax mode is available for standard, taiko, and catch only." };
    }
    mode = baseMode + 4;
  } else if (requestedVariant === "ap") {
    if (baseMode !== 0) {
      return { error: "Autopilot mode is available for standard only." };
    }
    mode = 8;
  }

  return { args: remainingArgs, mode };
}

function getOption(interaction, name) {
  return interaction.data.options?.find((option) => option.name === name)
    ?.value;
}

function getModeName(mode) {
  return MODE_NAMES.get(mode) ?? "vn!std";
}

function getEmbedModeName(mode) {
  return EMBED_MODE_NAMES.get(mode) ?? getModeName(mode);
}

function getAccuracy(value) {
  const accuracy = Number(value);
  const percentage = accuracy <= 1 ? accuracy * 100 : accuracy;

  return `${percentage.toFixed(2)}%`;
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString("en-US");
}

function formatPlaytime(seconds) {
  const totalMinutes = Math.floor(Number(seconds || 0) / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

function formatMods(mods) {
  const value = Number(mods) || 0;
  const hasNightcore = (value & 512) === 512;
  const hasPerfect = (value & 16384) === 16384;
  const names = MODS.filter(([bit, name]) => {
    if ((value & bit) !== bit) {
      return false;
    }

    return !(hasNightcore && name === "DT") && !(hasPerfect && name === "SD");
  }).map(([, name]) => name);

  return names.length > 0 ? names.join("") : "NM";
}

function getScoreHitCounts(score, mode) {
  const countsByMode = {
    0: [score.n300, score.n100, score.n50, score.nmiss],
    1: [score.n300, score.n100, score.nmiss],
    2: [score.n300, score.n100, score.n50, score.nkatu, score.nmiss],
    3: [score.n300, score.n100, score.n50, score.ngeki, score.nkatu, score.nmiss],
  };

  return (countsByMode[mode] ?? countsByMode[0])
    .map((count) => String(Number(count) || 0))
    .join("/");
}

function getRecentModeLabel(mode) {
  const modeLabels = {
    0: "osu! Standard",
    1: "osu! Taiko",
    2: "osu! Catch",
    3: "osu! Mania",
    4: "osu! Relax Standard",
    5: "osu! Relax Taiko",
    6: "osu! Relax Catch",
    8: "osu! Autopilot Standard",
  };

  return modeLabels[mode] ?? getEmbedModeName(mode);
}

function createRecentScoreDescription(score, mode, beatmap, performance) {
  const hitCounts = getScoreHitCounts(score, mode);
  const totalLengthMs = Number(beatmap?.total_length) * 1000;
  const elapsedMs = Number(score.time_elapsed);
  const mapCompletion =
    Number(score.status) === 0 &&
    Number.isFinite(totalLengthMs) &&
    totalLengthMs > 0 &&
    Number.isFinite(elapsedMs)
      ? (elapsedMs / totalLengthMs) * 100
      : null;

  return [
    `▸ **${score.grade || "?"}${score.perfect ? " FC" : ""}** ▸ **${performance}** ▸ ${getAccuracy(score.acc)}`,
    `▸ ${formatNumber(score.score)} ▸ x${formatNumber(score.max_combo)}/${formatNumber(beatmap?.max_combo)} ▸ [${hitCounts}]`,
    ...(mapCompletion !== null && mapCompletion < 100
      ? [`▸ **Map Completion:** ${mapCompletion.toFixed(2)}%`]
      : []),
  ].join("\n");
}

function formatTimeAgo(value) {
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) {
    return null;
  }

  const seconds = Math.round((timestamp - Date.now()) / 1000);
  const units = [
    ["year", 60 * 60 * 24 * 365],
    ["month", 60 * 60 * 24 * 30],
    ["day", 60 * 60 * 24],
    ["hour", 60 * 60],
    ["minute", 60],
  ];
  const formatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

  for (const [unit, duration] of units) {
    if (Math.abs(seconds) >= duration) {
      return formatter.format(Math.round(seconds / duration), unit);
    }
  }

  return formatter.format(seconds, "second");
}

function formatJoinedDate(creationTime) {
  const timestamp = Number(creationTime);
  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    return "Join date unavailable";
  }

  return new Date(timestamp * 1000).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
  });
}

function getMapName(beatmap) {
  if (!beatmap) {
    return "Unknown beatmap";
  }

  return `${beatmap.artist} - ${beatmap.title} [${beatmap.version}]`;
}

function escapeMarkdown(value) {
  return value
    .replace(/([\\_*~`|])/g, "\\$1");
}

function createProfileEmbed(player, stats, mode) {
  const rank = stats.rank ? `#${formatNumber(stats.rank)}` : "Unranked";
  const countryRank = stats.country_rank
    ? `#${formatNumber(stats.country_rank)}`
    : "Unranked";
  const urls = getServerUrls();

  return new EmbedBuilder()
    .setColor(0xaaaaff)
    .setAuthor({
      name: `${getRecentModeLabel(mode)} Profile for ${player.name}`.slice(0, 256),
      url: urls.profile(player.id),
      iconURL: urls.avatar(player.id),
    })
    .setURL(urls.profile(player.id))
    .setDescription(
      [
        `▸ **${getEmbedModeName(mode)} Rank:** ${rank} · Country: ${countryRank}`,
        `▸ **${formatNumber(Math.round(stats.pp))}PP** · ${getAccuracy(stats.acc)}`,
        `▸ **Playcount:** ${formatNumber(stats.plays)} · ${formatPlaytime(stats.playtime)}`,
        `▸ **Max combo:** ${formatNumber(stats.max_combo)}x`,
        `▸ **Ranks:** XH ${formatNumber(stats.xh_count)} · X ${formatNumber(stats.x_count)} · SH ${formatNumber(stats.sh_count)} · S ${formatNumber(stats.s_count)} · A ${formatNumber(stats.a_count)}`,
        `▸ **Ranked score:** ${formatNumber(stats.rscore)} · **Total score:** ${formatNumber(stats.tscore)}`,
      ].join("\n"),
    )
    .setThumbnail(urls.avatar(player.id))
    .setFooter({
      text: `Inlayo's osu! private server · Joined ${formatJoinedDate(player.creation_time)}`,
    });
}

function createScoreEmbed(player, score, mode, scope, index = 1, attemptNum = 1) {
  const isRecent = scope === "recent";
  const urls = getServerUrls();
  const beatmap = score.beatmap;
  const pp = Number(score.pp);
  const scoreValue = Number(score.score);
  const mapName = getMapName(beatmap);
  const mods = formatMods(score.mods);
  const starRating = Number(beatmap?.diff);
  const performance =
    Number.isFinite(pp) && pp > 0
      ? `${pp.toFixed(2)}PP`
      : `${formatNumber(scoreValue)} score`;
  const recentMapName = beatmap
    ? `${beatmap.title} [${beatmap.version}]`
    : mapName;
  const recentTitle = `${recentMapName} +${mods}${Number.isFinite(starRating) ? ` [${starRating.toFixed(2)}★]` : ""}`;
  const footerText = isRecent
    ? `Try #${attemptNum} · Inlayo's osu! private server`
    : `Top #${index} · Inlayo's osu! private server`;

  const embed = new EmbedBuilder()
    .setColor(0xaaaaff)
    .setAuthor({
      name: recentTitle.slice(0, 256),
      url: beatmap
        ? urls.beatmap(beatmap.id)
        : urls.profile(player.id),
      iconURL: urls.avatar(player.id),
    })
    .setURL(
      beatmap
        ? urls.beatmap(beatmap.id)
        : urls.profile(player.id),
    )
    .setFooter({ text: footerText });

  const playedAt = new Date(score.play_time);
  if (!Number.isNaN(playedAt.getTime())) {
    embed.setTimestamp(playedAt);
  }

  embed.setDescription(
    createRecentScoreDescription(score, mode, beatmap, performance),
  );

  if (Number.isInteger(beatmap?.set_id) && beatmap.set_id > 0) {
    embed.setThumbnail(urls.beatmapThumbnail(beatmap.set_id));
  } else if (!isRecent) {
    embed.setThumbnail(urls.avatar(player.id));
  }

  return embed;
}

function createScoresEmbed(player, scores, mode, page, pageSize) {
  const urls = getServerUrls();
  const visibleScores = scores.slice(0, pageSize);
  const lines = visibleScores.map((score, index) => {
    const beatmap = score.beatmap;
    const mapName = getMapName(beatmap).slice(0, 180);
    const mapLink = beatmap
      ? `[${escapeMarkdown(mapName)}](${urls.beatmap(beatmap.id)})`
      : mapName;
    const pp = Number(score.pp);
    const scoreValue = Number(score.score);
    const performance =
      Number.isFinite(pp) && pp > 0
        ? `${pp.toFixed(2)}PP`
        : `${formatNumber(scoreValue)} score`;
    const number = page * pageSize + index + 1;
    const grade = `${score.grade || "?"}${score.perfect ? " FC" : ""}`;
    const hitCounts = getScoreHitCounts(score, mode);
    const starRating = Number(beatmap?.diff);

    return [
      `**#${number} ${mapLink}** +${formatMods(score.mods)}${Number.isFinite(starRating) ? ` · ${starRating.toFixed(2)}★` : ""}`,
      `▸ **${grade}** ▸ **${performance}** ▸ ${getAccuracy(score.acc)}\n▸ ${formatNumber(score.score)} ▸ x${formatNumber(score.max_combo)}/${formatNumber(beatmap?.max_combo)} ▸ [${hitCounts}]`,
    ].join("\n");
  });
  const embed = new EmbedBuilder()
    .setColor(0xaaaaff)
    .setAuthor({
      name: `${getRecentModeLabel(mode)} Top Plays for ${player.name}`.slice(0, 256),
      url: urls.profile(player.id),
      iconURL: urls.avatar(player.id),
    })
    .setURL(urls.profile(player.id))
    .setDescription(lines.join("\n").slice(0, 4096))
    .setFooter({
      text: `Page ${page + 1} · Inlayo's osu! private server`,
    })
    .setThumbnail(urls.avatar(player.id));

  return embed;
}

function createTopPaginationSession(player, mode, pageSize, ownerId, scores) {
  if (!ownerId) {
    return null;
  }

  const now = Date.now();
  for (const [id, session] of topPaginationSessions) {
    if (session.expiresAt <= now) {
      topPaginationSessions.delete(id);
    }
  }

  const id = crypto.randomBytes(12).toString("hex");
  topPaginationSessions.set(id, {
    ownerId,
    player: { id: player.id, name: player.name },
    mode,
    page: 0,
    pageSize,
    hasNext: true,
    pages: new Map([[0, scores.slice(0, pageSize)]]),
    expiresAt: now + TOP_SESSION_TTL,
  });

  return id;
}

function createTopPaginationComponents(sessionId, page, hasNext) {
  if (!sessionId || (page === 0 && !hasNext)) {
    return [];
  }

  return [
    new ActionRowBuilder()
      .addComponents(
        new ButtonBuilder()
          .setCustomId(`${TOP_COMPONENT_PREFIX}:${sessionId}:prev`)
          .setLabel("Previous")
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(page === 0),
        new ButtonBuilder()
          .setCustomId(`${TOP_COMPONENT_PREFIX}:${sessionId}:next`)
          .setLabel("Next")
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(!hasNext),
      )
      .toJSON(),
  ];
}

function createRecentPaginationSession(
  player,
  mode,
  ownerId,
  includeFailed,
  index,
  hasNext,
  score,
  attemptNum,
  mixedScores = null,
) {
  if (!ownerId) {
    return null;
  }

  const now = Date.now();
  for (const [id, session] of recentPaginationSessions) {
    if (session.expiresAt <= now) {
      recentPaginationSessions.delete(id);
    }
  }

  const id = crypto.randomBytes(12).toString("hex");
  recentPaginationSessions.set(id, {
    ownerId,
    player: { id: player.id, name: player.name },
    mode,
    includeFailed,
    index,
    hasNext,
    score,
    attemptNum,
    mixedScores,
    expiresAt: now + TOP_SESSION_TTL,
  });

  return id;
}

function createRecentPaginationComponents(sessionId, index, hasNext) {
  if (!sessionId || (index === 1 && !hasNext)) {
    return [];
  }

  return [
    new ActionRowBuilder()
      .addComponents(
        new ButtonBuilder()
          .setCustomId(`${RECENT_COMPONENT_PREFIX}:${sessionId}:prev`)
          .setLabel("Previous")
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(index === 1),
        new ButtonBuilder()
          .setCustomId(`${RECENT_COMPONENT_PREFIX}:${sessionId}:next`)
          .setLabel("Next")
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(!hasNext),
      )
      .toJSON(),
  ];
}

function getRecentPaginationSession(interaction) {
  const customId = interaction.data?.custom_id;
  if (typeof customId !== "string") {
    return { error: "This recent-score page is invalid or has expired." };
  }

  const match = customId.match(/^osu_recent:([a-f0-9]{24}):(prev|next)$/);
  if (!match) {
    return { error: "This recent-score page is invalid or has expired." };
  }

  const session = recentPaginationSessions.get(match[1]);
  if (!session || session.expiresAt <= Date.now()) {
    recentPaginationSessions.delete(match[1]);
    return { error: "This recent-score page has expired. Run the recent command again." };
  }

  const userId = getDiscordUserId(interaction);
  if (userId !== session.ownerId) {
    return { error: "Only the user who requested this recent score can change scores." };
  }

  if (
    (match[2] === "prev" && session.index === 1) ||
    (match[2] === "next" && !session.hasNext)
  ) {
    return { error: "There are no more recent scores in that direction." };
  }

  return { session, direction: match[2], sessionId: match[1] };
}

function getTopPaginationSession(interaction) {
  const customId = interaction.data?.custom_id;
  if (typeof customId !== "string") {
    return { error: "This top-score page is invalid or has expired." };
  }

  const match = customId.match(/^osu_top:([a-f0-9]{24}):(prev|next)$/);
  if (!match) {
    return { error: "This top-score page is invalid or has expired." };
  }

  const session = topPaginationSessions.get(match[1]);
  if (!session || session.expiresAt <= Date.now()) {
    topPaginationSessions.delete(match[1]);
    return { error: "This top-score page has expired. Run the top command again." };
  }

  const userId = getDiscordUserId(interaction);
  if (userId !== session.ownerId) {
    return { error: "Only the user who requested these top scores can change pages." };
  }

  if (
    (match[2] === "prev" && session.page === 0) ||
    (match[2] === "next" && !session.hasNext)
  ) {
    return { error: "There are no more top-score pages in that direction." };
  }

  return { session, direction: match[2] };
}

function getPublicErrorMessage(error) {
  const status = error.response?.status;

  if (status === 404) {
    return "Player or mode statistics were not found on Inlayo's osu private server.";
  }
  if (status === 422) {
    return "This game mode is not supported on Inlayo's osu private server.";
  }
  if (error.code === "ECONNABORTED") {
    return "Inlayo's osu private server timed out. Please try again later.";
  }
  if (error.message === "INLAYO_API_BASE is not configured.") {
    return "The bot operator must configure INLAYO_API_BASE.";
  }
  if (error.code === "ERR_INVALID_URL") {
    return "The bot operator configured an invalid API URL for Inlayo's osu private server.";
  }
  if (error.response) {
    return "Inlayo's osu private server could not process the request. Please try again later.";
  }
  if (error.request) {
    return "Could not connect to Inlayo's osu private server. Please check the API URL and server status.";
  }

  return "An error occurred while processing the command.";
}

function isSupportedCommand(interaction) {
  return commandByName.has(interaction?.data?.name);
}

async function executeCommand(interaction) {
  const commandName = interaction.data.name;
  const spec = commandByName.get(commandName);
  const discordUserId = getDiscordUserId(interaction);
  const requestedUsername = getOption(interaction, "username");

  if (spec.type === "link") {
    if (!discordUserId) {
      return { content: "Your Discord account could not be identified." };
    }

    const player = await getPlayer(requestedUsername);
    const preferredMode = getOption(interaction, "mode");
    saveLinkedAccount(discordUserId, player.name, preferredMode);
    const savedMode = getPreferredMode(discordUserId);
    return {
      content: `Linked your Discord account to **${player.name}** on Inlayo's osu private server with **${getModeName(savedMode)}** as your preferred mode. You can now use any command without a username.`,
    };
  }

  if (spec.type === "unlink") {
    if (!discordUserId) {
      return { content: "Your Discord account could not be identified." };
    }

    return {
      content: removeLinkedAccount(discordUserId)
        ? "Your account on Inlayo's osu private server has been unlinked."
        : "You do not have an account linked to Inlayo's osu private server.",
    };
  }

  if (spec.type === "mode") {
    if (!discordUserId) {
      return { content: "Your Discord account could not be identified." };
    }

    const username = getLinkedAccount(discordUserId);
    if (!username) {
      return {
        content:
          "Link your account on Inlayo's osu private server first with `!link <username>` or `/link`.",
      };
    }

    const preferredMode = getOption(interaction, "mode");
    saveLinkedAccount(discordUserId, username, preferredMode);
    return {
      content: `Your preferred game mode has been set to **${getModeName(preferredMode)}**.`,
    };
  }

  const username =
    requestedUsername ?? getLinkedAccount(discordUserId);
  if (!username) {
    return {
      content:
        "Link your account on Inlayo's osu private server first with `!link <username>` or `/link`.",
    };
  }

  const requestedMode = getOption(interaction, "mode");
  const mode =
    requestedMode ??
    (PREFERRED_MODE_COMMANDS.has(commandName)
      ? (getPreferredMode(discordUserId) ?? spec.mode)
      : spec.mode);
  const player = await getPlayer(username);

  if (spec.type === "profile") {
    const stats = await getPlayerModeStats(player.id, mode);

    return { embeds: [createProfileEmbed(player, stats, mode)] };
  }

  const scope = spec.type === "top" ? "best" : "recent";
  const index = getOption(interaction, "index");
  const pageSize =
    spec.type === "top" ? (getOption(interaction, "limit") ?? TOP_PAGE_SIZE) : 1;
  const limit =
    spec.type === "recent"
      ? (index ?? 50)
      : index !== undefined
        ? 1
        : pageSize;
  const offset = index === undefined ? 0 : index - 1;
  const includeFailed = scope === "recent" && !spec.passes;
  if (spec.type === "recent" && interaction.anyMode) {
    const scanLimit = Math.max(index ?? 1, 20);
    const modeScoreLists = await Promise.all(
      [...SUPPORTED_MODE_VALUES].map(async (scoreMode) => ({
        mode: scoreMode,
        scores: await getPlayerScores(
          player.id,
          scoreMode,
          "recent",
          scanLimit,
          includeFailed,
          0,
        ),
      })),
    );
    const chronologicalScores = modeScoreLists
      .flatMap(({ mode: scoreMode, scores }) =>
        scores.map((score) => ({ mode: scoreMode, score })),
      )
      .sort(
        (left, right) =>
          new Date(right.score.play_time).getTime() -
          new Date(left.score.play_time).getTime(),
      );
    const selected = chronologicalScores[offset];

    if (!selected) {
      return {
        content: `${player.name} has no recent plays on Inlayo's osu private server.`,
      };
    }

    let attemptNum = 1;
    if (selected.score.beatmap?.id) {
      for (let i = offset - 1; i >= 0; i -= 1) {
        const previous = chronologicalScores[i];
        if (
          previous.mode !== selected.mode ||
          previous.score.beatmap?.id !== selected.score.beatmap.id
        ) {
          break;
        }
        attemptNum += 1;
      }
    }

    const mixedScores = chronologicalScores.map(({ mode: scoreMode, score }) => ({
      mode: scoreMode,
      score,
    }));
    const sessionId = createRecentPaginationSession(
      player,
      selected.mode,
      discordUserId,
      includeFailed,
      offset + 1,
      offset + 1 < mixedScores.length,
      selected.score,
      attemptNum,
      mixedScores,
    );

    return {
      content: `**Recent ${getRecentModeLabel(selected.mode)} Play for ${player.name}:**`,
      embeds: [
        createScoreEmbed(
          player,
          selected.score,
          selected.mode,
          "recent",
          offset + 1,
          attemptNum,
        ),
      ],
      components: createRecentPaginationComponents(
        sessionId,
        offset + 1,
        offset + 1 < mixedScores.length,
      ),
    };
  }

  const scoresRequest = getPlayerScores(
    player.id,
    mode,
    scope,
    limit,
    includeFailed,
    spec.type === "recent" ? 0 : offset,
    spec.type === "top" ? SCORE_API_TIMEOUT : API_TIMEOUT,
  );
  const nextRecentScoresRequest =
    spec.type === "recent"
      ? getPlayerScores(
          player.id,
          mode,
          scope,
          1,
          includeFailed,
          offset + 1,
        )
      : null;
  const [scores, nextRecentScores] = await Promise.all([
    scoresRequest,
    nextRecentScoresRequest,
  ]);

  if (scores.length === 0 || (spec.type === "recent" && scores.length <= offset)) {
    return {
      content:
        spec.type === "recent"
          ? `${player.name} has no recent plays on Inlayo's osu private server.`
          : `${player.name} has no top plays on Inlayo's osu private server.`,
    };
  }

  if (spec.type === "recent") {
    const scoreIndex = offset + 1;
    const hasNext = nextRecentScores.length > 0;
    const selectedScore = scores[offset];
    let attemptNum = 1;
    if (selectedScore.beatmap?.id) {
      for (let i = offset; i >= 0; i -= 1) {
        if (scores[i]?.beatmap?.id !== selectedScore.beatmap.id) break;
        attemptNum += i === offset ? 0 : 1;
      }
    }
    const sessionId = createRecentPaginationSession(
      player,
      mode,
      discordUserId,
      includeFailed,
      scoreIndex,
      hasNext,
      selectedScore,
      attemptNum,
    );

    return {
      content: `**Recent ${getRecentModeLabel(mode)} Play for ${player.name}:**`,
      embeds: [createScoreEmbed(player, selectedScore, mode, scope, scoreIndex, attemptNum)],
      components: createRecentPaginationComponents(
        sessionId,
        scoreIndex,
        hasNext,
      ),
    };
  }

  if (index !== undefined) {
    return {
      content: `**Top ${getRecentModeLabel(mode)} Play #${offset + 1} for ${player.name}:**`,
      embeds: [
        createScoreEmbed(
          player,
          scores[0],
          mode,
          scope,
          index === undefined ? 1 : offset + 1,
        ),
      ],
    };
  }

  const hasNext = scores.length === pageSize;
  const sessionId = hasNext
    ? createTopPaginationSession(
        player,
        mode,
        pageSize,
        getDiscordUserId(interaction),
      scores,
    )
    : null;

  return {
    embeds: [createScoresEmbed(player, scores, mode, 0, pageSize)],
    components: createTopPaginationComponents(sessionId, 0, hasNext),
  };
}

async function handleInteraction(interaction) {
  try {
    return await executeCommand(interaction);
  } catch (error) {
    if (error.response || error.request) {
      console.error("Inlayo osu! API request failed:", error.message);
    } else if (
      error.message !== "INLAYO_API_BASE is not configured." &&
      error.code !== "ERR_INVALID_URL"
    ) {
      console.error("Failed to handle Inlayo osu! command:", error);
    }

    return { content: getPublicErrorMessage(error) };
  }
}

function isSupportedComponent(interaction) {
  const customId = interaction?.data?.custom_id;
  return interaction?.type === 3 &&
    typeof customId === "string" &&
    (customId.startsWith(`${TOP_COMPONENT_PREFIX}:`) ||
      customId.startsWith(`${RECENT_COMPONENT_PREFIX}:`));
}

function getComponentError(interaction) {
  const customId = interaction.data?.custom_id;
  const result = customId?.startsWith(`${RECENT_COMPONENT_PREFIX}:`)
    ? getRecentPaginationSession(interaction)
    : getTopPaginationSession(interaction);
  return result.error ?? null;
}

async function handleComponentInteraction(interaction) {
  if (
    interaction.data?.custom_id?.startsWith(`${RECENT_COMPONENT_PREFIX}:`)
  ) {
    return handleRecentComponentInteraction(interaction);
  }

  const result = getTopPaginationSession(interaction);
  if (result.error) {
    return { content: result.error, embeds: [], components: [] };
  }

  const { session, direction } = result;
  const page = session.page + (direction === "next" ? 1 : -1);
  try {
    let scores = session.pages.get(page);
    if (!scores) {
      scores = await getPlayerScores(
        session.player.id,
        session.mode,
        "best",
        session.pageSize,
        false,
        page * session.pageSize,
        SCORE_API_TIMEOUT,
      );
      session.pages.set(page, scores);
    }

    if (scores.length === 0) {
      session.hasNext = false;
      session.expiresAt = Date.now() + TOP_SESSION_TTL;
      const previousPage = page - 1;
      const previousScores = session.pages.get(previousPage) ?? [];
      session.page = previousPage;

      return {
        embeds: [
          createScoresEmbed(
            session.player,
            previousScores,
            session.mode,
            previousPage,
            session.pageSize,
          ),
        ],
        components: createTopPaginationComponents(
          interaction.data.custom_id.split(":")[1],
          previousPage,
          false,
        ),
      };
    }

    session.page = page;
    session.hasNext = scores.length === session.pageSize;
    session.expiresAt = Date.now() + TOP_SESSION_TTL;
    const sessionId = interaction.data.custom_id.split(":")[1];

    return {
      embeds: [
        createScoresEmbed(
          session.player,
          scores,
          session.mode,
          session.page,
          session.pageSize,
        ),
      ],
      components: createTopPaginationComponents(
        sessionId,
        session.page,
        session.hasNext,
      ),
    };
  } catch (error) {
    if (error.response || error.request) {
      console.error("Inlayo osu! API pagination request failed:", error.message);
    } else {
      console.error("Failed to handle Inlayo osu! top pagination:", error);
    }

    return {
      content: getPublicErrorMessage(error),
      embeds: [
        createScoresEmbed(
          session.player,
          session.pages.get(session.page) ?? [],
          session.mode,
          session.page,
          session.pageSize,
        ),
      ],
      components: createTopPaginationComponents(
        interaction.data.custom_id.split(":")[1],
        session.page,
        session.hasNext,
      ),
    };
  }
}

async function handleRecentComponentInteraction(interaction) {
  const result = getRecentPaginationSession(interaction);
  if (result.error) {
    return { content: result.error, embeds: [], components: [] };
  }

  const { session, direction, sessionId } = result;
  const index = session.index + (direction === "next" ? 1 : -1);

  try {
    if (session.mixedScores) {
      const selected = session.mixedScores[index - 1];
      if (!selected) {
        session.hasNext = direction === "next" ? false : session.hasNext;
        session.expiresAt = Date.now() + TOP_SESSION_TTL;
        return {
          content: "There are no more recent scores in that direction.",
          embeds: [
            createScoreEmbed(
              session.player,
              session.score,
              session.mode,
              "recent",
              session.index,
              session.attemptNum,
            ),
          ],
          components: createRecentPaginationComponents(
            sessionId,
            session.index,
            session.hasNext,
          ),
        };
      }

      let attemptNum = 1;
      if (selected.score.beatmap?.id) {
        for (let i = index - 2; i >= 0; i -= 1) {
          const previous = session.mixedScores[i];
          if (
            previous.mode !== selected.mode ||
            previous.score.beatmap?.id !== selected.score.beatmap.id
          ) {
            break;
          }
          attemptNum += 1;
        }
      }
      session.index = index;
      session.mode = selected.mode;
      session.score = selected.score;
      session.attemptNum = attemptNum;
      session.hasNext = index < session.mixedScores.length;
      session.expiresAt = Date.now() + TOP_SESSION_TTL;

      return {
        embeds: [
          createScoreEmbed(
            session.player,
            selected.score,
            selected.mode,
            "recent",
            index,
            session.attemptNum,
          ),
        ],
        components: createRecentPaginationComponents(
          sessionId,
          index,
          session.hasNext,
        ),
      };
    }

    const [scores, nextScores] = await Promise.all([
      getPlayerScores(
        session.player.id,
        session.mode,
        "recent",
        1,
        session.includeFailed,
        index - 1,
      ),
      getPlayerScores(
        session.player.id,
        session.mode,
        "recent",
        1,
        session.includeFailed,
        index,
      ),
    ]);

    if (scores.length === 0) {
      if (direction === "next") {
        session.hasNext = false;
      }
      session.expiresAt = Date.now() + TOP_SESSION_TTL;
      return {
        content: "There are no more recent scores in that direction.",
        embeds: [
          createScoreEmbed(
            session.player,
            session.score,
            session.mode,
            "recent",
            session.index,
          ),
        ],
        components: createRecentPaginationComponents(
          sessionId,
          session.index,
          session.hasNext,
        ),
      };
    }

    session.index = index;
    session.hasNext = nextScores.length > 0;
    session.attemptNum =
      scores[0].beatmap?.id === session.score.beatmap?.id
        ? Math.max(1, session.attemptNum + (direction === "next" ? 1 : -1))
        : 1;
    session.score = scores[0];
    session.expiresAt = Date.now() + TOP_SESSION_TTL;

    return {
      embeds: [
        createScoreEmbed(
          session.player,
          scores[0],
          session.mode,
          "recent",
          session.index,
          session.attemptNum,
        ),
      ],
      components: createRecentPaginationComponents(
        sessionId,
        session.index,
        session.hasNext,
      ),
    };
  } catch (error) {
    if (error.response || error.request) {
      console.error("Inlayo osu! recent pagination request failed:", error.message);
    } else {
      console.error("Failed to handle Inlayo osu! recent pagination:", error);
    }

    return {
      content: getPublicErrorMessage(error),
      embeds: [
        createScoreEmbed(
          session.player,
          session.score,
          session.mode,
          "recent",
          session.index,
        ),
      ],
      components: createRecentPaginationComponents(
        sessionId,
        session.index,
        session.hasNext,
      ),
    };
  }
}

async function handleMessage(message) {
  if (message.author.bot || !message.guild) {
    return;
  }

  const match = message.content.match(/^!([^\s]+)(?:\s+([\s\S]*))?$/);
  if (!match) {
    return;
  }

  const commandToken = match[1].toLowerCase();
  let commandName = commandToken;
  let index;
  let spec = commandByName.get(commandName);
  if (!spec) {
    const indexedCommand = commandToken.match(/^(.+?)(\d+)$/);
    if (indexedCommand) {
      commandName = indexedCommand[1];
      index = Number(indexedCommand[2]);
      spec = commandByName.get(commandName);
    }
  }
  if (!spec) {
    return;
  }

  let args = (match[2] ?? "").trim().split(/\s+/).filter(Boolean);
  if (spec.type === "recent" && /^\d+$/.test(args[0] ?? "")) {
    index ??= Number(args.shift());
  }
  let mode;
  const defaultMode = PREFERRED_MODE_COMMANDS.has(commandName)
    ? (getPreferredMode(message.author.id) ?? spec.mode)
    : spec.mode;
  if (["profile", "top", "recent"].includes(spec.type)) {
    const parsedModeArgs = parseMessageModeArguments(args, defaultMode);
    if (parsedModeArgs.error) {
      await message.reply(parsedModeArgs.error);
      return;
    }
    args = parsedModeArgs.args;
    mode = parsedModeArgs.mode;
  } else if (spec.type === "mode" && args.length > 0) {
    const requestedMode = MODE_TOKENS.get(args[args.length - 1].toLowerCase());
    if (requestedMode !== undefined) {
      mode = requestedMode;
      args.pop();
    }
  }
  if (spec.type === "link" && args.length > 1) {
    const requestedMode = MODE_TOKENS.get(args[args.length - 1].toLowerCase());
    if (requestedMode !== undefined) {
      mode = requestedMode;
      args.pop();
    }
  }
  if (spec.type === "mode" && mode === undefined) {
    await message.reply("Usage: `!mode <preferred mode>`");
    return;
  }
  if (index !== undefined && (!Number.isInteger(index) || index < 1 || index > 100)) {
    await message.reply("Score position must be between 1 and 100.");
    return;
  }
  const username = args.join(" ");
  if (
    (spec.type === "link" && !username) ||
    (spec.type !== "link" &&
      spec.type !== "unlink" &&
      !username &&
      !getLinkedAccount(message.author.id))
  ) {
    await message.reply(
      spec.type === "link"
        ? "Usage: `!link <username on Inlayo's osu private server> [preferred mode]`"
        : "Link your account on Inlayo's osu private server first with `!link <username>` or `/link`.",
    );
    return;
  }

  const interaction = {
    user: { id: message.author.id },
    anyMode: spec.type === "recent" && commandName === "rs" && mode === undefined,
    data: {
      name: commandName,
      options: [
        ...(username ? [{ name: "username", value: username }] : []),
        ...(mode !== undefined ? [{ name: "mode", value: mode }] : []),
        ...(index ? [{ name: "index", value: index }] : []),
      ],
    },
  };
  const payload = await handleInteraction(interaction);
  await message.reply(payload);
}

function isPrivateCommand(interaction) {
  const spec = commandByName.get(interaction?.data?.name);
  return ["link", "unlink", "mode"].includes(spec?.type);
}

async function registerCommands(applicationId, additionalCommands = []) {
  const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);
  const guildId = process.env.DISCORD_GUILD_ID;
  const route = guildId
    ? Routes.applicationGuildCommands(applicationId, guildId)
    : Routes.applicationCommands(applicationId);

  await rest.put(route, { body: [...commands, ...additionalCommands] });
  console.log(
    `Registered Inlayo osu! slash commands${guildId ? ` for guild ${guildId}` : ""}.`,
  );
}

async function editOriginalResponse(interaction, payload) {
  await axios.patch(
    `https://discord.com/api/v10/webhooks/${interaction.application_id}/${interaction.token}/messages/@original`,
    payload,
    { timeout: API_TIMEOUT },
  );
}

module.exports = {
  getComponentError,
  handleComponentInteraction,
  editOriginalResponse,
  handleMessage,
  handleInteraction,
  isSupportedComponent,
  isSupportedCommand,
  isPrivateCommand,
  registerCommands,
};
