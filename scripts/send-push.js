// GitHub Actions에서 30분마다 실행돼요. schedule.json에서 지금 시간대(한국 시간)에 맞는 알림을 찾아 보내요.
const fs = require("fs");
const path = require("path");

const force = process.env.FORCE === "true";
const sched = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "schedule.json"), "utf8"));

const kst = new Date(Date.now() + 9 * 3600 * 1000);
const nowMin = kst.getUTCHours() * 60 + kst.getUTCMinutes();
const slot = Math.floor(nowMin / 30) * 30;
const day = kst.getUTCDay();
const toMin = t => { const [h, m] = String(t).split(":").map(Number); return h * 60 + m; };

const due = force
  ? [{ title: "테스트 알림", body: "알림이 잘 도착했어요!" }]
  : (sched.notifications || []).filter(n =>
      n.on === true &&
      (!Array.isArray(n.days) || n.days.includes(day)) &&
      toMin(n.time) >= slot && toMin(n.time) < slot + 30);

console.log(`한국 시간 ${String(kst.getUTCHours()).padStart(2, "0")}:${String(kst.getUTCMinutes()).padStart(2, "0")} · 보낼 알림 ${due.length}개`);
if (!due.length) process.exit(0);

const missing = ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "PUSH_SUBSCRIPTION"].filter(k => !process.env[k]);
if (missing.length) { console.error("GitHub Secrets에 없는 값: " + missing.join(", ")); process.exit(1); }

const webpush = require("web-push");
webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:bangbang@example.com", process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);

let sub;
try { sub = JSON.parse(process.env.PUSH_SUBSCRIPTION); }
catch (e) { console.error("PUSH_SUBSCRIPTION이 올바른 구독 정보가 아니에요. 앱에서 다시 복사해 주세요."); process.exit(1); }

(async () => {
  for (const n of due) {
    try {
      await webpush.sendNotification(sub, JSON.stringify({ title: n.title, body: n.body }), { TTL: 3600 });
      console.log("보냄: " + n.title);
    } catch (e) {
      console.error("보내기 실패 (" + e.statusCode + "): " + (e.body || e.message));
      if (e.statusCode === 404 || e.statusCode === 410) console.error("구독이 만료됐어요. 앱 > 기록 > '구독 정보 다시 받기' 후 PUSH_SUBSCRIPTION을 바꿔 주세요.");
      process.exitCode = 1;
    }
  }
})();
