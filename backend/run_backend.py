"""Desktop entrypoint: runs the SmartStudy AI API as a self-contained process.

Used by the Electron shell (and by PyInstaller, which bundles this file into
`smartstudy-backend.exe`). It adds two things the plain uvicorn command cannot
do in a packaged app:

* a token-protected, local-only `/api/desktop/shutdown` route so the desktop
  shell can stop the server gracefully (finishing requests, flushing SQLite);
* a parent-process watchdog, so the backend never outlives the app if Electron
  is killed from Task Manager.
"""
from __future__ import annotations

import argparse
import hmac
import os
import sys
import threading
import time


def _ensure_import_path() -> None:
    base = getattr(sys, "_MEIPASS", None) if getattr(sys, "frozen", False) else None
    if not base:
        base = os.path.dirname(os.path.abspath(__file__))
    if base not in sys.path:
        sys.path.insert(0, base)


def _watch_parent(pid: int, server) -> None:
    """Exit when the desktop shell process disappears (Windows only)."""
    if os.name != "nt" or pid <= 0:
        return
    try:
        import ctypes

        SYNCHRONIZE = 0x00100000
        INFINITE = 0xFFFFFFFF
        kernel32 = ctypes.windll.kernel32
        handle = kernel32.OpenProcess(SYNCHRONIZE, False, pid)
        if not handle:
            return
        kernel32.WaitForSingleObject(handle, INFINITE)
        server.should_exit = True
    except Exception:  # pragma: no cover - defensive only
        return


def main() -> int:
    parser = argparse.ArgumentParser(description="SmartStudy AI backend")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=int(os.getenv("SMARTSTUDY_PORT", "8000")))
    parser.add_argument("--data-dir", default=os.getenv("SMARTSTUDY_DATA_DIR", ""))
    parser.add_argument("--static-dir", default=os.getenv("SMARTSTUDY_STATIC_DIR", ""))
    parser.add_argument("--parent-pid", type=int, default=0)
    parser.add_argument("--shutdown-token", default=os.getenv("SMARTSTUDY_SHUTDOWN_TOKEN", ""))
    args = parser.parse_args()

    # Configuration is read at import time, so the environment is set first.
    if args.data_dir:
        os.environ["SMARTSTUDY_DATA_DIR"] = os.path.abspath(args.data_dir)
    if args.static_dir:
        os.environ["SMARTSTUDY_STATIC_DIR"] = os.path.abspath(args.static_dir)
    if args.shutdown_token:
        os.environ["SMARTSTUDY_SHUTDOWN_TOKEN"] = args.shutdown_token
    os.environ.setdefault("SMARTSTUDY_DESKTOP", "1")

    _ensure_import_path()

    import uvicorn
    from fastapi import Header, HTTPException

    from app.config import DATA_DIR, STATIC_DIR
    from app.main import app

    config = uvicorn.Config(
        app,
        host=args.host,
        port=args.port,
        log_level="info",
        access_log=False,
        loop="asyncio",
        http="h11",
        lifespan="on",
    )
    server = uvicorn.Server(config)
    token = args.shutdown_token

    if token:

        @app.post("/api/desktop/shutdown", include_in_schema=False)
        async def desktop_shutdown(x_smartstudy_token: str = Header(default="")):
            if not hmac.compare_digest(x_smartstudy_token, token):
                raise HTTPException(status_code=403, detail="Invalid shutdown token")

            def _stop() -> None:
                time.sleep(0.15)
                server.should_exit = True

            threading.Thread(target=_stop, daemon=True).start()
            return {"ok": True}

    if args.parent_pid:
        threading.Thread(target=_watch_parent, args=(args.parent_pid, server), daemon=True).start()

    print(
        f"[smartstudy] data={DATA_DIR} static={STATIC_DIR} "
        f"listening on http://{args.host}:{args.port}",
        flush=True,
    )
    server.run()
    print("[smartstudy] backend stopped", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
