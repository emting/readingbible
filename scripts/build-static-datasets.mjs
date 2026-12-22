import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const HTML_PATH = path.join(ROOT, 'public/assets/aistudio/____________1__936987f0.html');

// 1. 從互動原型 HTML 提取原始正典資料、17 週主題與 119 則每日觀察引導
const htmlContent = fs.readFileSync(HTML_PATH, 'utf8');
const match = htmlContent.match(/const \{books,codes,counts,weeks,focus\}=(\{[\s\S]*?\});/);
if (!match) {
  throw new Error('無法在互動原型 HTML 中找到資料區塊。');
}

const source = JSON.parse(match[1]);
const { books, codes, counts, weeks: rawWeeks, focus: rawFocus } = source;

if (books.length !== 66 || codes.length !== 66 || counts.length !== 66) {
  throw new Error(`書卷數量異常：books=${books.length}, codes=${codes.length}, counts=${counts.length}`);
}
if (rawWeeks.length !== 17) {
  throw new Error(`每週主題數量異常：${rawWeeks.length}`);
}
if (rawFocus.length !== 119) {
  throw new Error(`每日觀察引導數量異常：${rawFocus.length}`);
}

// 2. 建立聖經 66 卷章節索引映射表（chapter_id 定義為 1..1189）
const booksMeta = [];
const allChapters = [];
let currentChapterId = 1;

for (let i = 0; i < books.length; i++) {
  const bookName = books[i];
  const bookCode = codes[i];
  const chapterCount = counts[i];
  const testament = i < 39 ? 'OT' : 'NT';
  const unit = bookName === '詩篇' ? '篇' : '章';
  const startChapterId = currentChapterId;
  const endChapterId = currentChapterId + chapterCount - 1;

  booksMeta.push({
    book_id: i + 1,
    book_name: bookName,
    book_code: bookCode,
    testament,
    chapter_count: chapterCount,
    start_chapter_id: startChapterId,
    end_chapter_id: endChapterId,
    unit,
  });

  for (let ch = 1; ch <= chapterCount; ch++) {
    allChapters.push({
      chapter_id: currentChapterId,
      book_id: i + 1,
      book_name: bookName,
      book_code: bookCode,
      testament,
      chapter_number: ch,
      unit,
    });
    currentChapterId++;
  }
}

const otChapters = booksMeta
  .filter((b) => b.testament === 'OT')
  .reduce((sum, b) => sum + b.chapter_count, 0);
const ntChapters = booksMeta
  .filter((b) => b.testament === 'NT')
  .reduce((sum, b) => sum + b.chapter_count, 0);

if (allChapters.length !== 1189 || otChapters !== 929 || ntChapters !== 260) {
  throw new Error(`總章數驗證失敗：total=${allChapters.length}, OT=${otChapters}, NT=${ntChapters}`);
}

// 輔助函式：將連續 chapter_id 陣列格式化為台灣教會慣用經文範圍（如「創世記 1–10 章」、「撒迦利亞書 10–14 章、瑪拉基書 1–4 章、馬太福音 1 章」）
function formatDisplayRange(chapterIds) {
  const runs = [];
  for (const cid of chapterIds) {
    const ch = allChapters[cid - 1];
    const last = runs[runs.length - 1];
    if (last && last.book_id === ch.book_id && last.end === ch.chapter_number - 1) {
      last.end = ch.chapter_number;
    } else {
      runs.push({
        book_id: ch.book_id,
        book_name: ch.book_name,
        unit: ch.unit,
        start: ch.chapter_number,
        end: ch.chapter_number,
      });
    }
  }
  return runs
    .map((r) =>
      r.start === r.end
        ? `${r.book_name} ${r.start} ${r.unit}`
        : `${r.book_name} ${r.start}–${r.end} ${r.unit}`
    )
    .join('、');
}

// 3. 依聖經章節實際篇幅最佳化「早/晚雙段切分」與溫馨提示
//    原則：絕不改變當日 chapter_ids 總範圍，僅微調 morning_count（預設 5）以平衡早晚閱讀負擔
const PACE_OPTIMIZATIONS = {
  11: {
    morningCount: 4,
    pace_note: '利未記 13–14 章潔淨條例篇幅較長（合計 116 節），已調整為早 4 章、晚 6 章，平衡早晚閱讀負擔。',
  },
  13: {
    morningCount: 4,
    pace_note: '民數記 7 章共 89 節為聖經次長章節（十二支派獻禮），已調整為早 4 章、晚 6 章，建議可搭配音訊輕鬆聽讀。',
  },
  15: {
    morningCount: 6,
    pace_note: '民數記 26、31、33 章（數點人口與曠野行程）篇幅較長，已調整為早 6 章、晚 4 章以平均閱讀節奏。',
  },
  19: {
    morningCount: 4,
    pace_note: '申命記 28 章（68 節）與 32 章（摩西之歌，52 節）篇幅較長，已調整為早 4 章、晚 6 章，讓早晚節奏更從容。',
  },
  30: {
    morningCount: 6,
    pace_note: '列王紀上 8 章（所羅門獻殿禱告）共 66 節且 7 章亦較長，已調整為早 6 章、晚 4 章，讓晚間能靜心細讀獻殿禱告。',
  },
  35: {
    morningCount: 4,
    pace_note: '歷代志上 6 章利未人家譜長達 81 節，已調整為早 4 章、晚 6 章；讀家譜時可用聽讀方式流暢走過，不必逐名停頓。',
  },
  42: {
    morningCount: 6,
    pace_note: '尼希米記 7 章歸回名單長達 73 節，已調整為早 6 章、晚 4 章，讓晚間讀名單時更有餘裕。',
  },
  50: {
    morningCount: 6,
    pace_note: '詩篇 13–17 篇篇幅簡短，而 18 篇（大衛讚美詩）共 50 節，已調整為早 6 篇、晚 4 篇以平衡早晚份量。',
  },
  52: {
    morningCount: 4,
    pace_note: '詩篇 37 篇共 40 節且前段較集中，已調整為早 4 篇、晚 6 篇，讓早晚閱讀時間更均衡。',
  },
  55: {
    morningCount: 6,
    pace_note: '詩篇 63–67 篇多為短詩，68–69 篇篇幅較長（各逾 35 節），已調整為早 6 篇、晚 4 篇以平衡早晚份量。',
  },
  56: {
    morningCount: 5,
    pace_note: '詩篇 78 篇長達 72 節（回顧以色列歷史的長詩），維持早晚各 5 篇，晚間可分段慢慢聽讀。',
  },
  57: {
    morningCount: 6,
    pace_note: '詩篇 89 篇共 52 節，已微調為早 6 篇、晚 4 篇，讓晚間能從容體會大衛之約的禱告。',
  },
  59: {
    morningCount: 4,
    pace_note: '詩篇 104–107 篇皆為長篇頌讚與歷史詩（合計逾 170 節），已調整為早 4 篇、晚 6 篇，平均分配早晚份量。',
  },
  60: {
    morningCount: 6,
    pace_note: '本日包含聖經最長章節「詩篇 119 篇」（176 節）與最短章節「詩篇 117 篇」（2 節），已調整為早 6 篇（詩篇 113–118 篇）、晚 4 篇（詩篇 119–122 篇）；詩篇 119 篇建議分多次慢慢讀，讀完整篇再勾記。',
  },
  61: {
    morningCount: 6,
    pace_note: '本日多為極短的上行之詩（詩篇 123–131 篇每篇僅 3–8 節），已微調為早 6 篇、晚 4 篇以平衡詩篇 132 篇，全天閱讀非常輕快。',
  },
  80: {
    morningCount: 5,
    pace_note: '耶利米書 51 章（64 節）與耶利米哀歌 3 章（66 節）篇幅較長，維持早晚各 5 章，晚間讀哀歌時可放慢步調停駐默想。',
  },
  82: {
    morningCount: 6,
    pace_note: '以西結書 16 章長達 63 節，已調整為早 6 章、晚 4 章，讓晚間有充裕時間閱讀長篇比喻。',
  },
  96: {
    morningCount: 5,
    pace_note: '馬太福音 26–27 章（受難敘事）分別長達 75 節與 66 節，維持早晚各 5 章，建議放慢速度或分次聆聽。',
  },
  98: {
    morningCount: 4,
    pace_note: '本日包含馬可福音 14 章（72 節）與新約最長的路加福音 1 章（80 節），已調整為早 4 章、晚 6 章，建議搭配有聲聖經輕鬆分段聆聽。',
  },
};

// 4. 產生 119 天每日讀經計畫
const days = [];
for (let dayNum = 1; dayNum <= 119; dayNum++) {
  const weekNum = Math.ceil(dayNum / 7);
  const startIdx = (dayNum - 1) * 10;
  const endIdx = dayNum === 119 ? 1189 : dayNum * 10;
  const slice = allChapters.slice(startIdx, endIdx);
  const chapterIds = slice.map((c) => c.chapter_id);

  const opt = PACE_OPTIMIZATIONS[dayNum];
  const morningCount = opt ? opt.morningCount : 5;
  const morningChapters = chapterIds.slice(0, morningCount);
  const eveningChapters = chapterIds.slice(morningCount);

  days.push({
    day_number: dayNum,
    week_number: weekNum,
    chapter_ids: chapterIds,
    display_range: formatDisplayRange(chapterIds),
    morning_chapters: morningChapters,
    evening_chapters: eveningChapters,
    observation_prompt: rawFocus[dayNum - 1],
    pace_note: opt ? opt.pace_note : null,
  });
}

// 5. 產生 17 週每週分享主題
const weeks = rawWeeks.map(([theme, prompt], idx) => {
  const weekNum = idx + 1;
  const dayStart = (weekNum - 1) * 7 + 1;
  const dayEnd = weekNum * 7;
  const firstChapterId = days[dayStart - 1].chapter_ids[0];
  const lastDayChapters = days[dayEnd - 1].chapter_ids;
  const lastChapterId = lastDayChapters[lastDayChapters.length - 1];
  const firstCh = allChapters[firstChapterId - 1];
  const lastCh = allChapters[lastChapterId - 1];

  return {
    week_number: weekNum,
    week_theme: theme,
    weekly_topic: prompt,
    day_start: dayStart,
    day_end: dayEnd,
    display_range: `${firstCh.book_name} ${firstCh.chapter_number} ${firstCh.unit} 至 ${lastCh.book_name} ${lastCh.chapter_number} ${lastCh.unit}`,
  };
});

// 6. 嚴格自動化驗證（防呆紅線檢查）
const seenIds = new Set();
let expectedId = 1;

if (weeks.length !== 17) throw new Error('週數必須為 17 週');
if (days.length !== 119) throw new Error('天數必須為 119 天');

for (const day of days) {
  const expectedLen = day.day_number === 119 ? 9 : 10;
  if (day.chapter_ids.length !== expectedLen) {
    throw new Error(`第 ${day.day_number} 天章數錯誤：${day.chapter_ids.length}`);
  }
  const merged = [...day.morning_chapters, ...day.evening_chapters];
  if (merged.length !== day.chapter_ids.length) {
    throw new Error(`第 ${day.day_number} 天早晚切分總數不符`);
  }
  if (day.morning_chapters.length === 0 || day.evening_chapters.length === 0) {
    throw new Error(`第 ${day.day_number} 天早或晚段不可為空`);
  }
  for (let i = 0; i < day.chapter_ids.length; i++) {
    const cid = day.chapter_ids[i];
    if (cid !== merged[i]) {
      throw new Error(`第 ${day.day_number} 天早晚合併順序與 chapter_ids 不符`);
    }
    if (cid !== expectedId) {
      throw new Error(`章節順序中斷：預期 ${expectedId}，實際 ${cid}`);
    }
    if (seenIds.has(cid)) {
      throw new Error(`發現重複章節：${cid}`);
    }
    seenIds.add(cid);
    expectedId++;
  }
  if (!day.observation_prompt || day.observation_prompt.trim().length === 0) {
    throw new Error(`第 ${day.day_number} 天缺少每日觀察引導`);
  }
}

if (seenIds.size !== 1189 || expectedId !== 1190) {
  throw new Error(`最終覆蓋檢查失敗：seen=${seenIds.size}, next=${expectedId}`);
}

// 驗證規格書五大驗算點
const checkDay = (d) => days[d - 1];
console.log('=== 規格書關鍵驗算點 ===');
console.log('Day 1  :', checkDay(1).display_range, '| ids:', checkDay(1).chapter_ids[0], '..', checkDay(1).chapter_ids.at(-1));
console.log('Day 12 :', checkDay(12).display_range, '| ids:', checkDay(12).chapter_ids[0], '..', checkDay(12).chapter_ids.at(-1));
console.log('Day 60 :', checkDay(60).display_range, '| 早/晚:', checkDay(60).morning_chapters.length, '/', checkDay(60).evening_chapters.length);
console.log('Day 93 :', checkDay(93).display_range, '| OT末=929, NT首=930:', checkDay(93).chapter_ids.includes(929) && checkDay(93).chapter_ids.includes(930));
console.log('Day 119:', checkDay(119).display_range, '| len:', checkDay(119).chapter_ids.length, '| last id:', checkDay(119).chapter_ids.at(-1));

const bibleBooksMetaOutput = {
  version: '1.0.0',
  canon: 'protestant_66',
  total_books: 66,
  total_chapters: 1189,
  old_testament_chapters: 929,
  new_testament_chapters: 260,
  books: booksMeta,
};

const readingPlan119Output = {
  plan_id: 'a131_bible_119_v1',
  version: '1.0.0',
  title: '讀經樂｜一起走完全本聖經',
  cohort_trial: 'A131 新瓶裝新酒',
  total_days: 119,
  companion_days: 14,
  total_weeks: 17,
  total_chapters: 1189,
  weeks,
  days,
};

for (const dir of [path.join(ROOT, 'src/data'), path.join(ROOT, 'public/data')]) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'bible_books_meta.json'),
    JSON.stringify(bibleBooksMetaOutput, null, 2) + '\n',
    'utf8'
  );
  fs.writeFileSync(
    path.join(dir, 'reading_plan_119.json'),
    JSON.stringify(readingPlan119Output, null, 2) + '\n',
    'utf8'
  );
}

console.log('✅ 已成功生成並驗證 bible_books_meta.json（66 卷）與 reading_plan_119.json（17 週、119 天、1,189 章）');
console.log(`✅ 共最佳化 ${Object.keys(PACE_OPTIMIZATIONS).length} 天早晚切分與篇幅提醒`);
