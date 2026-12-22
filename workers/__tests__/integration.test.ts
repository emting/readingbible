// 以真實 SQLite 執行正式 schema 與種子資料（僅記憶體，不連任何雲端 D1）
import { describe, expect, it } from 'vitest';
import app from '../app';
import { signSessionToken } from '../auth';
import { makeDb } from './sqliteD1';
import plan from '../../src/data/reading_plan_119.json';
import books from '../../src/data/bible_books_meta.json';

const SECRET = 'local-test-secret-only-0123456789';

function keysOf(value: unknown, out = new Set<string>()): Set<string> {
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (!Array.isArray(value)) out.add(k);
      keysOf(v, out);
    }
  }
  return out;
}

const FORBIDDEN = /missed|last_login|last_active|last_seen|rank|behind|unread|completed|progress|read_count|total_count/i;

describe('119 天計畫完整性', () => {
  it('66 卷 1,189 章，依序、無重複、無遺漏', () => {
    expect(books.books).toHaveLength(66);
    expect(books.books.reduce((n, b) => n + b.chapter_count, 0)).toBe(1189);
    let next = 1;
    for (const b of books.books) {
      expect(b.start_chapter_id).toBe(next);
      next += b.chapter_count;
    }
    expect(plan.days).toHaveLength(119);
    expect(plan.companion_days).toBe(14);
    const all = Array.from({ length: 1189 }, (_, i) => i + 1);
    expect(plan.days.flatMap((d) => d.chapter_ids)).toEqual(all);
    expect(plan.days.flatMap((d) => [...d.morning_chapters, ...d.evening_chapters])).toEqual(all);
  });
});

describe('群組端點隱私（組長與組員）', async () => {
  const { raw, d1 } = makeDb();
  const env = { DB: d1, AUTH_JWT_SECRET: SECRET } as any;
  const users = raw
    .prepare(
      `SELECT u.user_id, u.role FROM users u JOIN team_memberships m
       ON m.user_id = u.user_id AND m.status = 'active' WHERE u.is_active = 1`
    )
    .all() as { user_id: string; role: string }[];
  const leader = users.find((u) => u.role === 'leader')!;
  const member = users.find((u) => u.role === 'member')!;

  const call = async (userId: string, path: string, body?: unknown) =>
    app.request(
      path,
      {
        method: body ? 'POST' : 'GET',
        headers: {
          Authorization: `Bearer ${await signSessionToken(userId, SECRET)}`,
          'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
      },
      env
    );

  for (const [label, actor] of [['組長', leader], ['組員', member]] as const) {
    it(`${label}呼叫所有群組端點都拿不到個人進度欄位`, async () => {
      const post = await call(actor.user_id, '/api/team/shares', {
        share_type: 'companion', visibility: 'team', content: '一起讀',
      });
      expect(post.status).toBe(201);
      const posted = (await post.json()) as any;
      const responses = [
        await call(actor.user_id, '/api/team/feed'),
        await call(actor.user_id, '/api/team/milestones'),
        await call(actor.user_id, `/api/team/shares/${posted.share.share_id}/replies`, { content: '加油' }),
        await call(actor.user_id, '/api/care/requests', {}),
        await call(actor.user_id, '/api/leader/companion-center'),
      ];
      const expected = [200, 200, 201, 201, actor.role === 'leader' ? 200 : 403];
      expect(responses.map((r) => r.status)).toEqual(expected);
      for (const body of [posted, ...(await Promise.all(responses.map((r) => r.json())))]) {
        expect([...keysOf(body)].filter((k) => FORBIDDEN.test(k))).toEqual([]);
      }
    });
  }

  it('里程碑只回傳整百加總', async () => {
    const body = (await (await call(member.user_id, '/api/team/milestones')).json()) as any;
    expect(Object.keys(body).sort()).toEqual(['chapters_read_together', 'group_name', 'message']);
    expect((body.chapters_read_together ?? 0) % 100).toBe(0);
  });

  it('資料表沒有上線時間欄位', () => {
    const ddl = raw.prepare('SELECT sql FROM sqlite_master WHERE type = ?').all('table');
    expect(JSON.stringify(ddl.map((r: any) => r.sql.replace(/--.*$/gm, '')))).not.toMatch(/last_(login|active|seen)/);
  });
});
