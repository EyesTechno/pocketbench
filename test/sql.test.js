import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { sql } from "../tools/index.js";
import { meaning } from "../tools/sql-read.js";
import { repeatableRandom } from "./helpers.js";

const run = (text, indent = "2", letters = "upper") => sql.run({ text, indent, letters });

const WAYS = ["2", "4", "tab", "none"].flatMap((indent) =>
  ["upper", "lower", "keep"].map((letters) => [indent, letters]),
);

const QUERIES = [
  sql.fields[0].example,
  "select 1",
  "select 1;",
  "select a,b from t;select c from u;",
  "select * from (select id, row_number() over (partition by kind order by at desc) as n from logs) x where n = 1",
  "with recursive n(i) as (select 1 union all select i + 1 from n where i < 10) select i from n where i " +
    "between 2 and 8 and i % 2 = 0",
  "with a as (select 1 as x), b as (select 2 as y) select x, y from a cross join b",
  "select case when a > 1 then 'x' when a < 0 then case b when 1 then 'y' else 'z' end else null end as k from t",
  "insert into t (a, b) values (1, 'x'), (2, 'it''s') on conflict (a) do update set b = excluded.b returning *",
  "update t set a = 1, b = b + 1 where id in (select id from u where c is not null)",
  "delete from t where a = 1 or b = 2 and not exists (select 1 from u where u.id = t.id)",
  "create table t (id integer primary key, name text not null default 'a,b', price numeric(10, 2) check " +
    "(price > 0), foreign key (id) references u (id) on delete set null)",
  "select a - -1, a- -1, -a, 3 - 2, a -(-b), +1 from t",
  "select data->'a'->>'b', data #>> '{a,b}', tags @> array['x'], id::text, a[1], b[1:2] from t where data ? 'k'",
  "select [Order ID], [a b].[c d] from [my table] where [x] = N'ñ'",
  "select `a b`, `c``d` from `t` where x <=> null",
  "select 'a -- b', 'a /* b */', \"c;d\" from t where e = $1 and f = :name and g = @p and h = ? and i = {{ var('x') }}",
  "do $$ begin perform 1; select 'x'; end $$; select $tag$ it's $$ here $tag$",
  "select a is distinct from b, extract(year from at), substring(x from 1 for 2), at at time zone 'UTC' from t",
  "select date '2026-01-01', interval '1 day', 1e-5, .5, 0xFF, 1_000 from dual",
  "select count(*) filter (where a = 1), array_agg(b order by c), sum(d) over w from t window w as (order by " +
    "e rows between 1 preceding and current row)",
  "select group_concat(distinct a order by b separator ', ') from t for update",
  "alter table t add column c timestamp with time zone default now()",
  "select a from t left outer join u using (id) natural join v cross join w right join x on x.id = t.id and " +
    "x.k = 1 or x.z = 2",
  "select a from t union select b from u intersect select c from v order by 1 limit 5 offset 2",
  "merge into t using s on t.id = s.id when matched then update set a = s.a when not matched then insert " +
    "(id, a) values (s.id, s.a)",
  'select user.order, t.select, limit_a, "from" from user',
];

test("never changes what a database reads", () => {
  for (const text of QUERIES) {
    for (const [indent, letters] of WAYS) {
      assert.deepEqual(meaning(run(text, indent, letters)), meaning(text), `${indent} ${letters}: ${text}`);
    }
  }
});

test("gives the same when it is used on its own result", () => {
  for (const text of QUERIES) {
    for (const [indent, letters] of WAYS) {
      const once = run(text, indent, letters);
      assert.equal(run(once, indent, letters), once, text);
    }
  }
});

test("goes from one line to several and back", () => {
  for (const text of QUERIES) assert.equal(run(run(text, "none")), run(text), text);
});

test("SQLite gives the same rows", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(
    "create table users (id integer primary key, name text, country text, created_at text); create table " +
      "orders (id integer primary key, user_id int, total real, status text)",
  );
  for (let i = 1; i <= 40; i++) {
    db.prepare("insert into users values (?, ?, ?, ?)").run(
      i,
      `it's ${i}`,
      ["ES", "IE", "FR"][i % 3],
      `2026-0${1 + (i % 9)}-01`,
    );
    for (let k = 0; k < i % 7; k++) {
      db.prepare("insert into orders (user_id, total, status) values (?, ?, ?)").run(
        i,
        i * k - 3,
        ["paid", "sent", "lost"][k % 3],
      );
    }
  }
  const queries = [
    sql.fields[0].example,
    QUERIES[5],
    QUERIES[6],
    "select id, total - -1 as a, total- -1 as b, -total as c, 5 -(-total) as d, total*-1 as e from orders " +
      "where total between -2 and 90 and (status = 'paid' or status <> 'lost') order by id",
    "select name || ' -- ' || country as x, case when id > 20 then 'a' when id < 5 then case country when " +
      "'ES' then 'b' else 'c' end else null end as k from users -- the end\norder by id",
    "select u.id, (select count(*) from orders o where o.user_id = u.id /* all */ and o.total > 0) as n, " +
      "sum(id) over (partition by country order by id rows between 1 preceding and current row) as s from " +
      "users u where exists (select 1 from orders where user_id = u.id) order by 1",
    "select country, count(*) filter (where id > 9) from users group by country having count(*) > 1 union " +
      "all select 'x', 1 order by 1, 2",
  ];
  for (const text of queries) {
    const all = (query) => db.prepare(query).all().map(Object.values);
    const rows = all(text);
    assert.ok(rows.length, text);
    for (const [indent, letters] of WAYS) {
      assert.deepEqual(all(run(text, indent, letters)), rows, `${indent} ${letters}: ${text}`);
    }
  }
  db.close();
});

test("random pieces stay as they were", () => {
  const parts = [
    "select",
    "from",
    "where",
    "and",
    "or",
    "between",
    "case",
    "when",
    "end",
    "(",
    ")",
    ",",
    ";",
    "a",
    "b.c",
    "'x''y'",
    '"q"',
    "1",
    "-",
    "+",
    "*",
    "::",
    "->>",
    "=",
    "not",
    "in",
    "join",
    "left",
    "on",
    "order by",
    "group by",
    "with",
    "as",
    "union",
    "is distinct from",
    "set",
    "values",
    "[",
    "]",
    ".",
    "-- c\n",
    "/* d */",
    "\n",
    "limit",
    "?",
    "@",
    "~",
    "!",
    "|",
    "/",
    "<",
    ">",
    ":",
    "$1",
    "null",
  ];
  const next = repeatableRandom(7);
  let made = 0;
  const refused = [];
  // Most pieces have a space after them.
  const pick = () => parts[next(parts.length)] + (next(3) ? " " : "");
  for (let i = 0; i < 20000; i++) {
    const text = Array.from({ length: 1 + (i % 14) }, pick).join("");
    if (!text.trim()) continue;
    for (const indent of ["2", "none"]) {
      let out;
      try {
        out = run(text, indent, "keep");
      } catch (error) {
        assert.match(error.message, /not closed|without changing/, `${error.stack}\n${JSON.stringify(text)}`);
        if (/without/.test(error.message)) refused.push(text);
        continue;
      }
      made++;
      assert.deepEqual(meaning(out), meaning(text), JSON.stringify([text, out]));
    }
  }
  assert.ok(made > 5000, `${made}`);
  // These pieces make no sense together, so a few cannot be put in order. It has to say so and not change them.
  assert.ok(refused.length < made / 200, `${refused.length} of ${made}`);
});

test("keeps every comment", () => {
  const text = "-- first\nselect a, -- the name\n  b /* two\nlines */ from t # not mysql\nwhere a = 1 -- last";
  for (const [indent, letters] of WAYS) {
    const out = run(text.replace(" # not mysql", ""), indent, letters);
    for (const part of ["first", "the name", "two\nlines", "last"]) assert.ok(out.includes(part), `${indent}: ${out}`);
  }
  assert.equal(run("select 1 -- a */ b\n, 2", "none"), "SELECT 1 /* a * / b */, 2");
});

test("reads the comments that start with #", () => {
  const text = "#standardSQL\n-- Sales\n#legacy\nselect a from b; # the end\nselect c\n# more\nfrom #sales";
  assert.equal(
    run(text),
    "#standardSQL\n-- Sales\n#legacy\nSELECT a\nFROM b; # the end\n\nSELECT c\n  # more\nFROM #sales",
  );
  const start = "/* standardSQL */ /* Sales */ /* legacy */ SELECT a FROM b; /* the end */ SELECT c /* more */";
  assert.equal(run(text, "none"), `${start} FROM #sales`);
  assert.equal(run("config { a: 1 }\n#standardSQL\nselect 1"), "config { a: 1 }\n#standardSQL\nSELECT 1");
  assert.equal(run("select a, # the name\nb"), "SELECT\n  a, # the name\n  b");
  assert.equal(run("begin\n#it's (new\nselect 1", "none"), "begin /* it's (new */ SELECT 1");
});

test("leaves the ends of a command alone on their line", () => {
  assert.equal(
    run("use sales\nGO\nselect a,b from c;\ngo 5 -- five times\nselect d\nGO"),
    "use sales\nGO\n\nSELECT\n  a,\n  b\nFROM c;\ngo 5 -- five times\n\nSELECT d\nGO",
  );
  assert.equal(run("select a from b\n/\nselect c from d\n/\n", "none"), "SELECT a FROM b\n/\nSELECT c FROM d\n/");
  assert.equal(run("select a\n/\nb, (c\n/\nd)"), "SELECT a\n/\n\nb, (c / d)");
});

test("follows the DELIMITER of MySQL", () => {
  for (const end of ["$$", "//", ";;"]) {
    const text = `delimiter ${end}\ncreate procedure p() begin select 1; end${end}\nDELIMITER ;\ncall p();`;
    const start = `delimiter ${end}\n\nCREATE procedure p() begin\nSELECT 1;\n\nEND\n${end}\nDELIMITER ;\n\n`;
    assert.equal(run(text), `${start}call p();`);
    assert.equal(run(run(text)), run(text));
  }
});

test("keeps the texts of Oracle with other quotes", () => {
  const texts = ["q'[it's  a]'", "Q'{it's  a}'", "nq'(it's  a)'", "q'<it's  a>'", "q'!it's  a!'", "q'|a'b  'c|'"];
  for (const text of texts) {
    assert.equal(run(`select ${text} from dual`), `SELECT ${text}\nFROM dual`);
    assert.equal(run(`select ${text}, 'b  c' from dual`, "none"), `SELECT ${text}, 'b  c' FROM dual`);
  }
});

test("keeps the texts of MySQL and BigQuery", () => {
  const texts = [
    String.raw`'it\'s  a', 'it\'s  b'`,
    String.raw`'\'', '  \''`,
    String.raw`"say \"a  b\""`,
    String.raw`r"\d  \"+"`,
    String.raw`br'\'  '`,
    '"""a  "b" -- c  """',
    "'''it's  a -- b  '''",
    String.raw`'''a  b''', 'it\'s'`,
    'U&"a  b"',
    String.raw`'C:\', 'D:\'`,
  ];
  for (const text of texts) {
    assert.equal(run(`select f(${text}) from t`), `SELECT f(${text})\nFROM t`);
    assert.equal(run(`select f(${text}) from t`, "none"), `SELECT f(${text}) FROM t`);
  }
  for (const quote of ['"""', "'''"]) {
    const text = `${quote}\n  let a  = "b" + 'c';\n  -- d\n${quote}`;
    assert.ok(run(`select f(${text})`).includes(text));
  }
});

test("reads the comments that have others inside", () => {
  assert.equal(run("select 1 /* a /* from b */ from c */ from d"), "SELECT 1 /* a /* from b */ from c */\nFROM d");
  // In MySQL and others, the first end closes it.
  assert.equal(run("select 1 /* a /* b */ from c"), "SELECT 1 /* a /* b */\nFROM c");
  assert.equal(run("select 1 -- a /* b\n, 2", "none"), "SELECT 1 /* a / * b */, 2");
});

test("reads the CASE of a procedure", () => {
  const text =
    "case a when 1 then if b then set c = 1; end if; else set c = case when d then 2 end; end case; select 1";
  const commands = [
    "CASE a WHEN 1 THEN if b THEN SET c = 1;",
    "END if;",
    "ELSE SET c = CASE WHEN d THEN 2 END;",
    "END CASE;",
    "SELECT 1",
  ];
  assert.equal(run(text), commands.join("\n\n"));
  assert.equal(run(run(text, "none")), run(text));
});

test("keeps CREATE OR REPLACE together", () => {
  for (const start of [
    "CREATE OR replace VIEW v AS",
    "INSERT OR ignore INTO t",
    "UPDATE OR ignore t",
    "CREATE trigger c BEFORE INSERT OR UPDATE OR DELETE ON t",
  ]) {
    assert.equal(run(start), start);
  }
});

test("writes a query as people do", () => {
  assert.equal(
    run(sql.fields[0].example),
    `SELECT
  u.id,
  u.name,
  count(o.id) AS orders,
  sum(o.total) AS spent
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
  AND o.status IN ('paid', 'sent')
WHERE u.created_at >= '2026-01-01'
  AND (u.country = 'ES' OR u.country = 'IE')
GROUP BY
  u.id,
  u.name
HAVING count(o.id) > 3
ORDER BY spent DESC
LIMIT 10;`,
  );
});

test("puts a list of several lines in one", () => {
  const list = "SELECT ['a', 'b'][SAFE_OFFSET(0)] FROM UNNEST([1, 2])";
  assert.equal(run(list, "none"), list);
  assert.equal(run(list.replaceAll(", ", ",\n  "), "none"), list);
  const typed = run("select array<int64>[\n1]", "none");
  assert.equal(run(typed, "none"), typed);
});

test("keeps the names in brackets", () => {
  for (const name of ["[<user-name, sysname, ada>]", "[a  b]", "[a[]]b]", "[a]]b]"]) {
    assert.equal(run(`GRANT ALL ON SCHEMA::${name} TO ${name}`), `GRANT ALL ON SCHEMA::${name} TO ${name}`);
  }
});

test("keeps the numbers whole", () => {
  const same = (text) => assert.equal(run(text), text);
  same("ALTER DATABASE sales MODIFY FILE (NAME = logs, MAXSIZE = 100MB)");
  same("CREATE INDEX names ON people(name) STORAGE (INITIAL 256K NEXT 1M)");
  for (const number of ["1.000_1", "1_000_000.5", "0xFF", ".5e-3", "1.5E10"]) same(`SELECT ${number}`);
  same("FOR i IN 1..10 LOOP");
  same("DROP TABLE sales..orders");
  same("SET bind = 10.0.0.1");
});

test("keeps the operators whole", () => {
  const operators =
    "+= -= *= /= %= &= |= ^= ** |> !< !> !! @? ^@ &< &> |>> &<| <<| -|- ?- ?# ?|| <#> <+> <% %> #- === @#@";
  for (const operator of operators.split(" ")) {
    assert.equal(run(`SELECT a ${operator} b`), `SELECT a ${operator} b`);
    assert.equal(run(`SELECT a ${operator} b`, "none"), `SELECT a ${operator} b`);
  }
  assert.equal(run("SELECT a=-1, b=@c, d>=?, e=%s", "none"), "SELECT a = -1, b = @c, d >= ?, e = %s");
  assert.equal(run("SELECT 1 WHERE price <@limit", "none"), "SELECT 1 WHERE price <@limit");
});

test("keeps together what is only an operator together", () => {
  // data# can also be a name of Oracle, so these stay as they were.
  for (const value of ["data#>>'{a,b}'", "data#>array['x']", "data#-'{a}'", "serial#>5", "data:name.last::int"]) {
    assert.equal(run(`SELECT ${value}\nFROM t`), `SELECT ${value}\nFROM t`);
  }
  assert.equal(run("SELECT serial#--the number\nFROM t"), "SELECT serial# --the number\nFROM t");
  assert.equal(run("SELECT data #>>'{a}'\nFROM t"), "SELECT data #>> '{a}'\nFROM t");
  assert.equal(run("WHERE MATCH(a-(b)->c<-(d)-e)"), "WHERE MATCH(a - (b) -> c <- (d) - e)");
});

test("keeps the letters of the names that are also words of SQL", () => {
  const same = (text) => assert.equal(run(text, "none"), text);
  same("SELECT -7 AS offset, a AS Left FROM b ORDER BY offset");
  same("SELECT full.id FROM default.users AS full JOIN t ON full.id = t.id");
  same("SELECT any(price) FROM view (SELECT 1) format Null");
  same("CREATE TABLE a (b Int8, index c d type set (2)) engine = Join (e)");
  assert.equal(run("select 1 as Values, 2", "none", "lower"), "select 1 as Values, 2");
  // These are not names.
  same("SELECT a FROM t WHERE b = ANY (SELECT 1) AND c LIKE ANY ('x')");
  same("CREATE TABLE a AS TABLE b");
  same("CREATE VIEW a AS WITH b AS (SELECT 1) SELECT 2");
  same("CREATE rule a AS ON DELETE to b do nothing");
});

test("keeps the hints of Oracle", () => {
  assert.equal(run("select --+ index(t)\na from t", "none"), "SELECT /*+ index(t) */ a FROM t");
  assert.equal(run("select -- + a sum\na from t", "none"), "SELECT /* + a sum */ a FROM t");
});

test("leaves the commands of psql and of the MySQL client on their line", () => {
  assert.equal(
    run("\\connect sales\nselect 1 \\gset a_\nselect 2"),
    "\\connect sales\n\nSELECT 1\n\\gset a_\n\nSELECT 2",
  );
  assert.equal(run("select 1\\G\nselect 2", "none"), "SELECT 1\n\\G\nSELECT 2");
  // A \ in a text is not one of them.
  assert.equal(run(String.raw`select 'it\'s' from t`, "none"), String.raw`SELECT 'it\'s' FROM t`);
});

test("does not touch the templates of dbt", () => {
  const long = `{{ config(tags=[${"'not true', ".repeat(100)}], a=not True) }}`;
  assert.equal(run(`${long}\nselect 1`), `${long}\nSELECT 1`);
  const comment = "{# it's   from (here #}";
  for (const indent of ["2", "none"]) assert.ok(run(`${comment}\nselect 1`, indent).startsWith(comment));
});

test("reads the comments of MySQL after a value", () => {
  assert.equal(run("select a, b # the name\nfrom t"), "SELECT\n  a,\n  b # the name\nFROM t");
  assert.equal(run("select a, b #the name\nfrom t", "none"), "SELECT a, b /* the name */ FROM t");
  // With one word it can also be an operator of PostgreSQL.
  assert.equal(run("select a # name\nfrom t"), "SELECT a # name\nFROM t");
  assert.throws(() => run("select a # name\nfrom t", "none"), /comment of MySQL or an operator of PostgreSQL/);
  assert.equal(run("select a # b as c from t", "none"), "SELECT a # b AS c FROM t");
  assert.equal(run("select t.a # t.b from t"), "SELECT t.a # t.b\nFROM t");
  assert.equal(run("select a from b\n#the end\nwhere c"), "SELECT a\nFROM b\n  #the end\nWHERE c");
  assert.equal(run("merge #sales target using b", "none"), "merge #sales target USING b");
});

test("keeps the accounts of MySQL together", () => {
  for (const account of ["'ada'@'localhost'", "ada@localhost", "`ada`@`%`", "ada@127.0.0.1", "'ada'@'%'"]) {
    assert.equal(run(`GRANT USAGE TO ${account}`), `GRANT USAGE TO ${account}`);
  }
});

test("says what is wrong", () => {
  assert.throws(() => run(" "), /Paste a query/);
  assert.throws(() => run("select 'a"), /not closed/);
  assert.throws(() => run("select (1"), /parenthesis/);
  assert.throws(() => run("select 1)"), /parenthesis/);
  assert.throws(() => run("copy t (a) from stdin;\n1\tselect  from\n\\.\n"), /are not SQL/);
  assert.throws(() => run("x".repeat(300001)), /too long/);
});

test("reads the longest text, also when nothing in it has an end", () => {
  run(`${sql.fields[0].example}\n`.repeat(700));
  run(`select ${"(".repeat(150)}1${")".repeat(150)}`);
  assert.throws(() => run(`select ${"(".repeat(3000)}1${")".repeat(3000)}`), /too many parentheses/);
  for (const part of ["{{", "$a$ ", "{% ", "{# ", "${", "[a", "(", "case ", "/", "-", "'' ", "/* /* */ "]) {
    try {
      run(part.repeat(Math.floor(299000 / part.length)));
    } catch (error) {
      assert.ok(error.text, `${part} ${error.stack}`);
    }
  }
});
