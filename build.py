"""Собирает docs/index.html — один файл со шрифтами, стилями, QR-библиотекой и 3D-сценой (three.js).

npm install                                   # один раз: three, esbuild, qrcode-generator
python3 build.py --bot https://t.me/имя_бота  # ссылка на вашего бота
"""
import argparse
import pathlib
import re
import shutil
import subprocess

ROOT = pathlib.Path(__file__).parent
# Martian Mono (OFL): вариативный шрифт, подмножества и диапазоны как в Google Fonts
FONT_SUBSETS = {
    "cyrillic-ext": "U+0460-052F, U+1C80-1C8A, U+20B4, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F",
    "cyrillic": "U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116",
    "latin-ext": "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    "latin": "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
}


def font_css() -> str:
    out = []
    for name, urange in FONT_SUBSETS.items():
        data = "".join((ROOT / "assets" / "fonts" / f"martian-{name}.woff2.b64").read_text().split())
        out.append(
            "@font-face{font-family:'Martian Mono';font-style:normal;font-weight:100 800;"
            "font-stretch:75% 112.5%;font-display:swap;"
            f"src:url(data:font/woff2;base64,{data}) format('woff2');unicode-range:{urange};}}"
        )
    return "".join(out)


def scene_js() -> str:
    local = ROOT / "node_modules" / ".bin" / "esbuild"
    esbuild = str(local) if local.exists() else shutil.which("esbuild")
    if not esbuild:
        raise SystemExit("нет esbuild: выполните npm install в папке проекта")
    js = subprocess.run(
        [esbuild, str(ROOT / "src" / "scene.js"), "--bundle", "--minify", "--format=iife",
         "--legal-comments=none", "--target=es2019,safari14"],
        check=True, capture_output=True, text=True, cwd=ROOT,
    ).stdout
    if "</script" in js:
        raise SystemExit("в сборке сцены встретилась строка </script")
    return js


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--bot", default="https://t.me/nasmenu_bot")
    args = ap.parse_args()
    if not re.fullmatch(r"https://t\.me/[A-Za-z0-9_]{4,64}", args.bot):
        raise SystemExit("--bot должен быть ссылкой вида https://t.me/имя_бота")
    html = (ROOT / "src" / "index.html").read_text()
    qrlib = (ROOT / "node_modules" / "qrcode-generator" / "qrcode.js").read_text()
    qrlib = re.sub(r"(?m)^\s*//.*$", "", qrlib)
    parts = {
        "/*__FONTS__*/": font_css(),
        "/*__CSS__*/": (ROOT / "src" / "style.css").read_text(),
        "/*__QRLIB__*/": qrlib,
        "/*__JS__*/": (ROOT / "src" / "app.js").read_text(),
        "/*__SCENE__*/": scene_js(),
        "__BOT_URL__": args.bot,
    }
    for key, value in parts.items():
        html = html.replace(key, value)
    out = ROOT / "docs" / "index.html"
    out.parent.mkdir(exist_ok=True)
    out.write_text(html)
    print(f"{out} {out.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
