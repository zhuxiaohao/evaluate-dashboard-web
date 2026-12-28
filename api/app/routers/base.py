"""支持 Java 风格 @GetMapping({"/x", "/x/open"}) 双路径声明的 APIRouter。"""
from __future__ import annotations

from fastapi import APIRouter


class DualPathRouter(APIRouter):
    def _add(self, path, endpoint, method: str, **kwargs):
        paths = path if isinstance(path, (list, tuple)) else [path]
        for p in paths:
            self.add_api_route(p, endpoint, methods=[method], **kwargs)
        return endpoint

    def get(self, path, **kwargs):
        def deco(fn):
            return self._add(path, fn, "GET", **kwargs)
        return deco

    def post(self, path, **kwargs):
        def deco(fn):
            return self._add(path, fn, "POST", **kwargs)
        return deco

    def put(self, path, **kwargs):
        def deco(fn):
            return self._add(path, fn, "PUT", **kwargs)
        return deco

    def delete(self, path, **kwargs):
        def deco(fn):
            return self._add(path, fn, "DELETE", **kwargs)
        return deco
