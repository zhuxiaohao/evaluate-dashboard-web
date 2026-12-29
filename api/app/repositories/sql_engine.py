"""纯 Python 动态 SQL 渲染引擎（无 XML 文件读取、无 ElementTree 依赖，参数全部走 %(__pN)s 安全绑定）。"""
from __future__ import annotations

import re
from typing import Any

from .. import db

_PLACEHOLDER_RE = re.compile(r"#\{([^}]+)\}")
_DOLLAR_RE = re.compile(r"\$\{([^}]+)\}")
_IDENT_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_.]*$")
_OGNL_PATH_RE = re.compile(r"(?<![\w.'\"])([A-Za-z_]\w*)((?:\.[A-Za-z_]\w*)+)\b(?!\s*\()")


def _ognl_to_python(expr: str) -> str:
    """将受限条件表达式转成等价 Python 表达式（a.b.c -> a['b']['c']）。"""
    e = expr.strip()
    e = _OGNL_PATH_RE.sub(
        lambda m: m.group(1) + "".join(f"[{p!r}]" for p in m.group(2).split(".")[1:]), e
    )
    e = re.sub(r"\bnull\b", "None", e)
    e = re.sub(r"\btrue\b", "True", e)
    e = re.sub(r"\bfalse\b", "False", e)
    e = re.sub(r"\.size\(\)", ".__len__()", e)
    e = re.sub(r"\.length\(\)", ".__len__()", e)
    e = re.sub(r"\.isEmpty\(\)", ".__len__() == 0", e)
    e = re.sub(r"\s+and\s+", " and ", e)
    e = re.sub(r"\s+or\s+", " or ", e)
    if "?" in e and ":" in e:
        q = e.find("?")
        c = e.rfind(":")
        if c > q:
            cond = e[:q].strip()
            left, right = e[q + 1 : c].strip(), e[c + 1 :].strip()
            e = f"(({left}) if ({cond}) else ({right}))"
    return e


def _eval_expr(expr: str, ctx: dict[str, Any]) -> Any:
    py = _ognl_to_python(expr)
    try:
        return eval(py, {"__builtins__": {}}, ctx)  # noqa: S307 - 仅执行受控内置表达式
    except (KeyError, TypeError, AttributeError, ZeroDivisionError, NameError):
        return None


def _lookup(path: str, ctx: dict[str, Any]) -> Any:
    path = path.split(",", 1)[0].strip()
    if path.startswith("#"):
        path = path[1:]
    parts = path.split(".")
    val: Any = ctx.get(parts[0])
    for part in parts[1:]:
        if isinstance(val, dict):
            val = val.get(part)
        else:
            val = getattr(val, part, None)
    return val


def _strip_leading_logic(sql: str) -> str:
    return re.sub(r"^\s*(?:AND|OR)\b", "", sql.strip(), flags=re.IGNORECASE)


def _strip_trailing_comma(sql: str) -> str:
    return re.sub(r",\s*$", "", sql.strip())


class SqlRegistry:
    """纯 Python SQL 注册与参数化渲染器。"""

    def __init__(self) -> None:
        self.fragments: dict[str, Any] = {}
        self.statements: dict[str, Any] = {}

    def register(self, fragments: dict[str, Any], statements: dict[str, Any]) -> None:
        self.fragments.update(fragments)
        self.statements.update(statements)

    def _bind_text(self, text: str, ctx: dict[str, Any], params: dict[str, Any], seq: list[int]) -> str:
        if not text:
            return ""
        if "${" in text:
            def sub_dollar(m: re.Match) -> str:
                val = _lookup(m.group(1).strip(), ctx)
                if val is None:
                    return ""
                s = str(val)
                if not _IDENT_RE.fullmatch(s):
                    raise ValueError(f"Unsafe SQL identifier for ${{{m.group(1).strip()}}}")
                return s
            text = _DOLLAR_RE.sub(sub_dollar, text)
        if "#{" in text:
            def sub_placeholder(m: re.Match) -> str:
                val = _lookup(m.group(1).strip(), ctx)
                pname = f"__p{seq[0]}"
                seq[0] += 1
                params[pname] = val
                return f"%({pname})s"
            text = _PLACEHOLDER_RE.sub(sub_placeholder, text)
        return text

    def _render(self, node: Any, ctx: dict[str, Any], params: dict[str, Any], seq: list[int]) -> str:
        if isinstance(node, str):
            return self._bind_text(node, ctx, params, seq)
        if isinstance(node, list):
            return "".join(self._render(item, ctx, params, seq) for item in node)
        if not isinstance(node, tuple):
            return ""
        kind = node[0]
        if kind == "if":
            return self._render(node[2], ctx, params, seq) if _eval_expr(node[1], ctx) else ""
        if kind == "choose":
            for branch_kind, test, body in node[1]:
                if branch_kind == "when":
                    if _eval_expr(test, ctx):
                        return self._render(body, ctx, params, seq)
                elif branch_kind == "otherwise":
                    return self._render(body, ctx, params, seq)
            return ""
        if kind == "foreach":
            meta, body_ast = node[1], node[2]
            coll = _lookup(meta["collection"], ctx)
            if not isinstance(coll, (list, tuple, set)) or not coll:
                return ""
            item_name = meta["item"]
            index_name = meta["index"]
            parts = []
            for idx, val in enumerate(coll):
                local = dict(ctx)
                local[item_name] = val
                if index_name:
                    local[index_name] = idx
                parts.append(self._render(body_ast, local, params, seq))
            return meta["open"] + meta["separator"].join(parts) + meta["close"]
        if kind == "include":
            refid, props = node[1], node[2]
            frag = self.fragments.get(refid) or self.fragments.get(refid.split(".")[-1])
            if frag is None:
                return ""
            local = dict(ctx)
            local.update(props)
            return self._render(frag, local, params, seq)
        if kind == "bind":
            ctx[node[1]] = _eval_expr(node[2], ctx)
            return ""
        if kind == "where":
            lead = _strip_leading_logic(self._render(node[1], ctx, params, seq))
            return " WHERE " + lead if lead else ""
        if kind == "set":
            tail = _strip_trailing_comma(self._render(node[1], ctx, params, seq))
            return " SET " + tail if tail else ""
        if kind == "group":
            return self._render(node[1], ctx, params, seq)
        return ""

    def build(self, statement_id: str, params: dict[str, Any] | None = None) -> tuple[str, dict[str, Any]]:
        ast = self.statements.get(statement_id) or self.statements.get(statement_id.split(".")[-1])
        if ast is None:
            raise KeyError(f"SQL statement not found: {statement_id}")
        ctx: dict[str, Any] = dict(params or {})
        bound: dict[str, Any] = {}
        seq = [0]
        sql = self._render(ast, ctx, bound, seq)
        sql = re.sub(r"\s+", " ", sql).strip()
        return sql, bound

    def query(self, statement_id: str, params: dict[str, Any] | None = None, pool: str = "ro") -> list[dict]:
        sql, bound = self.build(statement_id, params)
        return db.query(sql, bound, pool=pool)

    def query_one(self, statement_id: str, params: dict[str, Any] | None = None, pool: str = "ro") -> dict | None:
        rows = self.query(statement_id, params, pool=pool)
        return rows[0] if rows else None

    def scalar(self, statement_id: str, params: dict[str, Any] | None = None, default: Any = 0, pool: str = "ro") -> Any:
        row = self.query_one(statement_id, params, pool=pool)
        if not row:
            return default
        v = next(iter(row.values()))
        return default if v is None else v

    def execute(self, statement_id: str, params: dict[str, Any] | None = None, pool: str = "rw") -> int:
        sql, bound = self.build(statement_id, params)
        return db.execute(sql, bound, pool=pool)
