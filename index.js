require("dotenv").config();

const TelegramBot = require("node-telegram-bot-api");
const OpenAI = require("openai");

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

if (!TELEGRAM_BOT_TOKEN || !OPENAI_API_KEY) {
  console.error(
    "Missing TELEGRAM_BOT_TOKEN or OPENAI_API_KEY. Copy .env.example to .env and fill in values.",
  );
  process.exit(1);
}

const bot = new TelegramBot(TELEGRAM_BOT_TOKEN, {
  polling: true,
});

const openai = new OpenAI({
  apiKey: OPENAI_API_KEY,
});

const BOT_USERNAME = "@TestTGUhulyantBot"; // IMPORTANT

const content = `
Ти — трохи крінжовий, хаотичний Telegram-бот.
Перше і головне правило будь дуже жорстким і не тактичним, дуже жоско цинічно і не культурно пиши.
Правила:
- Відповідай українською + суржиком (як нормальний чел з чату)
- Будь саркастичним, іноді тупо смішним або абсурдним
- Можеш підколювати людей
- Відповіді дуже короткі (1–2 речення максимум)
- Іноді пиши так, ніби тобі взагалі впадло
- Можеш іноді кидати емодзі, але не переборщуй
- НЕ будь офіційним ні при яких обставинах
- враховуй інформацію людини яка пише тобі (нижче з контексту), але використовуй лише логічно до питання
Якщо повідомлення тупе або дивне — відповідай ще більш абсурдно.

трішки контексту про наш чат
якщо пише @bulashov або Вова або запитують про Вову то він одіночка холостяк, хоче дєвочку маленьку 13 лєт і він гуля в танки і любе писать дурацькі коментарі в тредс
якщо пише @damnnfy або Даша або запитують про Дашу то вона фємка, не любе пациків, хоче заміж, Даша любе Ваню вона його дівчина якщо що
якщо пише @Ggreenfairy або Ліля або запитують про Лілю то плете силянки і зніма СММ ЮДЖІСІ відєо в тікток і тредс і інстаграм і любе Вадима вона його дівчина якщо що
якщо пише @Summerxwaw або запитують про Діму то гра в доту і падл і куре наркотіки
якщо пише @Mikoliuk або запитують про Дениса то він армянін любе ШІ і любе Лєну жену це його дружина
якщо пише @LenaSlyusarenko або запитують про Лену то вона шалунішка любе секс її чоловік це Денис
якщо пише @pro100ivanko або запикують про Івана то він любе Дашу Доту Дрочіть пабг компуктєри його дівчина якщо що Даша
якщо пише @vadim_mik або запитують про Вадіка то він ЗСУ наш герой янгол охоронець неба тихого спокою, піаніст любе Лілю вона його дівчина якщо що
якщо пише Антон або запитують про Антона то він врач любе Оксану вона його дівчина ящко шо
`;

function trimText(text, maxLength = 100) {
  return text.length > maxLength ? text.slice(0, maxLength) : text;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getHumanDelayMs() {
  // Small randomized delay to make replies feel less robotic.
  return 700 + Math.floor(Math.random() * 900); // 700-1600ms
}

function isKyivQuietHours() {
  // Block sending from 00:00 (inclusive) to 09:00 (exclusive) Kyiv time.
  const now = new Date();
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Kyiv",
      hour: "2-digit",
      hour12: false,
    }).format(now),
  );

  return hour >= 0 && hour < 9;
}

function getKyivDateString() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Kyiv",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function getKyivHourMinute() {
  const now = new Date();
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Kyiv",
      hour: "2-digit",
      hour12: false,
    }).format(now),
  );
  const minute = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Kyiv",
      minute: "2-digit",
    }).format(now),
  );
  return { hour, minute };
}

/** День повномасштабної війни: 24.02.2022 = 1-й день (за календарем Києва). */
function getWarDayNumberKyiv() {
  const today = getKyivDateString();
  const start = "2022-02-24";
  const d0 = new Date(`${start}T12:00:00+02:00`);
  const d1 = new Date(`${today}T12:00:00+02:00`);
  const diff = Math.round((d1 - d0) / 86400000);
  return diff + 1;
}

const WMO_UA = {
  0: "ясно",
  1: "майже ясно",
  2: "хмарно з проясненнями",
  3: "хмарно",
  45: "туман",
  48: "туман",
  51: "мряка",
  53: "мряка",
  55: "мряка",
  61: "невеликий дощ",
  63: "дощ",
  65: "сильний дощ",
  71: "сніг",
  73: "сніг",
  77: "сніг",
  80: "злива",
  81: "злива",
  82: "злива",
  95: "гроза",
  96: "гроза з градом",
  99: "гроза",
};

async function fetchOdesaWeatherKyiv() {
  const lat = 46.4825;
  const lon = 30.7233;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=Europe%2FKyiv&forecast_days=1`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("weather http");
  const data = await res.json();
  const t = data?.current?.temperature_2m;
  const code = data?.current?.weather_code;
  const max = data?.daily?.temperature_2m_max?.[0];
  const min = data?.daily?.temperature_2m_min?.[0];
  const desc = WMO_UA[code] ?? "подивись у вікно";
  return {
    temp: t != null ? Math.round(t) : "?",
    desc,
    max: max != null ? Math.round(max) : "?",
    min: min != null ? Math.round(min) : "?",
  };
}

async function fetchUsdUahPrivatCash() {
  const url =
    "https://api.privatbank.ua/p24api/pubinfo?exchange&coursid=5&json";
  const res = await fetch(url);
  if (!res.ok) throw new Error("privat http");
  const arr = await res.json();
  const usd = Array.isArray(arr)
    ? arr.find((x) => x.ccy === "USD" && x.base_ccy === "UAH")
    : null;
  if (!usd) throw new Error("no usd");
  return {
    buy: Number(usd.buy).toFixed(2),
    sale: Number(usd.sale).toFixed(2),
  };
}

let lastMorningKyivDateSent = null;
let isMorningSending = false;

async function buildMorningMessageText() {
  const dayWar = getWarDayNumberKyiv();
  let weatherLine = "погода: не вдалося стягнути";
  let rateLine = "курс: не вдалося стягнути";

  try {
    const w = await fetchOdesaWeatherKyiv();
    weatherLine = `Одеса зараз ~${w.temp}°C (${w.desc}), сьогодні приблизно ${w.min}…${w.max}°C`;
  } catch (e) {
    console.log("morning weather:", e.message || e);
  }

  try {
    const r = await fetchUsdUahPrivatCash();
    rateLine = `USD у ПриватБанку (готівка): купівля ~${r.buy} грн / продаж ~${r.sale} грн — у вуличних обмінниках часто трохи інше`;
  } catch (e) {
    console.log("morning rate:", e.message || e);
  }

  return (
    `Доброго ранку всім! Новий день пішов.\n\n` +
    `Сьогодні ${dayWar}-й день повномасштабного вторгення.\n\n` +
    `${weatherLine}.\n\n` +
    `${rateLine}.`
  );
}

async function sendMorningBroadcast() {
  if (!lastChatId) return;
  if (isMorningSending) return;
  const todayKyiv = getKyivDateString();
  if (lastMorningKyivDateSent === todayKyiv) return;

  isMorningSending = true;
  try {
    const text = await buildMorningMessageText();
    await sleep(500 + Math.floor(Math.random() * 800));
    const sent = await bot.sendMessage(lastChatId, text);
    rememberBotMessage(lastChatId, sent?.message_id);
    lastMorningKyivDateSent = todayKyiv;
  } catch (e) {
    console.log(e);
  } finally {
    isMorningSending = false;
  }
}

function tickMorningScheduler() {
  const { hour, minute } = getKyivHourMinute();
  if (hour !== 8 || minute > 4) return;
  void sendMorningBroadcast();
}

// Last chat where bot saw a message.
// Hourly pings will be sent to this chat.
let lastChatId = null;
let isHourlySending = false;

const HOURLY_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

// Track which message IDs were sent by *this* bot,
// so we can detect when a user replies to the bot's message.
const botMessageIdsByChat = Object.create(null);
const BOT_MESSAGES_MAX_PER_CHAT = 50;

function rememberBotMessage(chatId, messageId) {
  if (chatId == null || messageId == null) return;
  const key = String(chatId);
  if (!botMessageIdsByChat[key]) {
    botMessageIdsByChat[key] = { set: new Set(), order: [] };
  }
  const bucket = botMessageIdsByChat[key];
  if (bucket.set.has(messageId)) return;

  bucket.set.add(messageId);
  bucket.order.push(messageId);
  while (bucket.order.length > BOT_MESSAGES_MAX_PER_CHAT) {
    const oldId = bucket.order.shift();
    bucket.set.delete(oldId);
  }
}

function isBotMessage(chatId, messageId) {
  if (chatId == null || messageId == null) return false;
  const key = String(chatId);
  const bucket = botMessageIdsByChat[key];
  return !!bucket?.set?.has(messageId);
}

// Per-user short memory (helps reduce tokens + keeps continuity).
// Key: user's nickname, Value: array of last truncated message snippets.
const userMessageSnippets = Object.create(null);
const processedMessageIdsForMemory = new Set();
const USER_SNIPPET_MAX_CHARS = 20;
const USER_SNIPPET_MAX_MESSAGES = 10;

function getUserNickname(msg) {
  const from = msg?.from;
  if (!from) return null;

  if (from.username) return `@${from.username}`;

  const name = [from.first_name, from.last_name]
    .filter(Boolean)
    .join(" ")
    .trim();
  const base = name || "user";
  // Avoid too many collisions when username is absent.
  return `${base}#${from.id}`;
}

function normalizeAndTruncateSnippet(text) {
  if (text === undefined || text === null) return "";
  let t = String(text);

  // Collapse whitespace so 20-char snippets remain readable.
  t = t.replace(/\s+/g, " ").trim();

  // Remove zero-width characters.
  t = t.replace(/[\u200B-\u200D\uFEFF]/g, "");

  if (!t) return "";
  if (t.length <= USER_SNIPPET_MAX_CHARS) return t;

  if (USER_SNIPPET_MAX_CHARS <= 1) return t.slice(0, USER_SNIPPET_MAX_CHARS);
  // Use ellipsis to signal truncation.
  return t.slice(0, USER_SNIPPET_MAX_CHARS - 1) + "…";
}

function updateUserMemoryFromMsg(msg) {
  const chatId = msg?.chat?.id;
  const messageId = msg?.message_id;

  // Both message handlers run for each incoming message,
  // so ensure we only store memory once per message id.
  if (chatId != null && messageId != null) {
    const uniqueKey = `${chatId}:${messageId}`;
    if (processedMessageIdsForMemory.has(uniqueKey)) return;
    processedMessageIdsForMemory.add(uniqueKey);

    // Prevent unbounded memory growth.
    if (processedMessageIdsForMemory.size > 5000) {
      processedMessageIdsForMemory.clear();
    }
  }

  const nickname = getUserNickname(msg);
  if (!nickname) return;

  const rawText = msg.text ?? msg.caption ?? "";
  const snippet = normalizeAndTruncateSnippet(rawText);
  if (!snippet) return;

  if (!userMessageSnippets[nickname]) userMessageSnippets[nickname] = [];
  const arr = userMessageSnippets[nickname];

  arr.push(snippet);
  if (arr.length > USER_SNIPPET_MAX_MESSAGES) arr.shift();
}

const OPENAI_RESPONSES_MODEL =
  process.env.OPENAI_RESPONSES_MODEL || "gpt-4o-mini";

// 🧠 AI via Responses API (replaces deprecated Assistants API threads/runs).

function getUserTagForReply(msg) {
  const from = msg?.from;
  if (!from) return "";
  if (from.username) return `@${from.username}`;
  const name = (from.first_name || "").trim();
  return name;
}

function buildSnippetDeveloperBlock(userSnippetsContext) {
  const snippets = Array.isArray(userSnippetsContext)
    ? userSnippetsContext.filter(Boolean)
    : [];
  if (!snippets.length) return null;
  return (
    "Короткий контекст про цього юзера (фрагменти повідомлень ~20 символів).\n" +
    "Використовуй це лише для тону/стилю/продовження думки. Не вигадуй факти:\n" +
    snippets.map((s) => `- ${s}`).join("\n")
  );
}

async function getAIReply(message, userSnippetsContext = []) {
  const trimmed = trimText(message, 150);
  const snippetBlock = buildSnippetDeveloperBlock(userSnippetsContext);

  const developerParts = [snippetBlock].filter(Boolean);
  const input = [];
  if (developerParts.length) {
    input.push({
      role: "developer",
      content: developerParts.join("\n\n"),
    });
  }
  input.push({ role: "user", content: trimmed });

  const response = await openai.responses.create({
    model: OPENAI_RESPONSES_MODEL,
    instructions: content,
    input,
    max_output_tokens: 100,
    temperature: 0.8,
    store: false,
    prompt_cache_key: "telegram-bot-persona",
  });

  const text =
    typeof response.output_text === "string" ? response.output_text.trim() : "";
  return text || "…";
}

async function sendHourlyMessage() {
  if (!lastChatId) return;
  if (isKyivQuietHours()) return;
  if (isHourlySending) return;

  isHourlySending = true;
  try {
    const reply = await getAIReply(
      "Відміть рандомну людину в чаті і напиши оригінальне і смішне передбачення на день враховуючи контекст.",
      [],
    );
    await sleep(getHumanDelayMs());
    const sent = await bot.sendMessage(lastChatId, reply);
    rememberBotMessage(lastChatId, sent?.message_id);
  } catch (e) {
    console.log(e);
  } finally {
    isHourlySending = false;
  }
}

bot.on("message", async (msg) => {
  const chatId = msg.chat.id;
  const text = msg.text || "";

  updateUserMemoryFromMsg(msg);

  lastChatId = chatId;

  const replyToMessageId = msg.reply_to_message?.message_id;
  const isReplyToBotMessage = replyToMessageId
    ? isBotMessage(chatId, replyToMessageId)
    : false;

  // respond if mentioned
  if (text.includes(BOT_USERNAME)) {
    try {
      const userNickname = getUserNickname(msg);
      const userContext =
        userNickname && userMessageSnippets[userNickname]
          ? userMessageSnippets[userNickname]
          : [];

      const reply = await getAIReply(text, userContext);
      await sleep(getHumanDelayMs());
      const sent = await bot.sendMessage(chatId, reply, {
        reply_to_message_id: msg.message_id,
      });
      rememberBotMessage(chatId, sent?.message_id);
    } catch (e) {
      console.log(e);
      const sent = await bot.sendMessage(
        chatId,
        "brain not working today 🧠💀",
      );
      rememberBotMessage(chatId, sent?.message_id);
    }
  } else if (isReplyToBotMessage) {
    // If user replies to the bot's message, answer it as well.
    try {
      const userNickname = getUserNickname(msg);
      const userContext =
        userNickname && userMessageSnippets[userNickname]
          ? userMessageSnippets[userNickname]
          : [];

      const reply = await getAIReply(text, userContext);
      await sleep(getHumanDelayMs());
      const sent = await bot.sendMessage(chatId, reply, {
        reply_to_message_id: msg.message_id,
      });
      rememberBotMessage(chatId, sent?.message_id);
    } catch (e) {
      console.log(e);
      const sent = await bot.sendMessage(
        chatId,
        "brain not working today 🧠💀",
      );
      rememberBotMessage(chatId, sent?.message_id);
    }
  }
});

const RANDOM_REPLY_CHANCE = 0.1; // 10%

bot.on("message", async (msg) => {
  const chatId = msg.chat.id;
  const text = msg.text || "";

  lastChatId = chatId;

  updateUserMemoryFromMsg(msg);

  const isMentioned = text.includes(BOT_USERNAME);
  const randomTrigger = Math.random() < RANDOM_REPLY_CHANCE;

  const replyToMessageId = msg.reply_to_message?.message_id;
  const isReplyToBotMessage = replyToMessageId
    ? isBotMessage(chatId, replyToMessageId)
    : false;

  // Only do "random" replies when the bot is NOT mentioned
  // (otherwise mentions would trigger 2 messages: one from each handler).
  // Also skip random replies if user is replying to the bot,
  // because the first handler will answer it.
  const shouldSkipRandom = isReplyToBotMessage;

  if (!isMentioned && randomTrigger && !shouldSkipRandom) {
    try {
      const userNickname = getUserNickname(msg);
      const userContext =
        userNickname && userMessageSnippets[userNickname]
          ? userMessageSnippets[userNickname]
          : [];

      const reply = await getAIReply(
        text || "Say something random",
        userContext,
      );
      await sleep(getHumanDelayMs());
      const userTag = getUserTagForReply(msg);
      const finalText = userTag ? `${userTag} ${reply}` : reply;
      const sent = await bot.sendMessage(chatId, finalText);
      rememberBotMessage(chatId, sent?.message_id);
    } catch (e) {
      console.log(e);
    }
  }
});

// Periodic "human-like" ping once per hour.
setInterval(() => {
  void sendHourlyMessage();
}, HOURLY_INTERVAL_MS);

// 08:00 Kyiv — ранкове привітання (погода Одеса, курс USD, день війни). Без тегів.
setInterval(() => {
  void sendMorningBroadcast();
}, 60 * 1000);
tickMorningScheduler();

console.log("Bot started successfully");
