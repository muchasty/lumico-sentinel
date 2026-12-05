"""Builds strings.json + translations/*.json from tools/i18n_keys.py and tools/i18n_langs/*.py."""
import importlib.util, json, pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parent
INT = ROOT.parent / "custom_components" / "lumico_sentinel"
sys.path.insert(0, str(ROOT))
from i18n_keys import KEYS
LITERAL = {"LUMICO Sentinel", "ID"}
LEGACY = {"Text or {en: ..., pl: ...}.": 32}

T = {}
for f in sorted((ROOT / "i18n_langs").glob("*.py")):
    spec = importlib.util.spec_from_file_location(f.stem, f); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
    T.update(m.T)

src = json.loads((INT / "strings.json").read_text())
def index_of(v):
    if v in LEGACY: return LEGACY[v]
    return KEYS.index(v)

def build(node, lang):
    if isinstance(node, dict):
        return {k: build(v, lang) for k, v in node.items()}
    if node in LITERAL:
        return node
    i = index_of(node)
    return KEYS[i] if lang == "en" else T[lang][i]

errors = []
for lang, vals in T.items():
    if len(vals) != len(KEYS):
        errors.append(f"{lang}: {len(vals)} strings, expected {len(KEYS)}")
    for i, (k, v) in enumerate(zip(KEYS, vals)):
        if ("{detail}" in k) != ("{detail}" in v): errors.append(f"{lang}[{i}] placeholder mismatch")
        if "×N" in k and "×N" not in v: errors.append(f"{lang}[{i}] missing ×N")
        if "/local/lumico_sentinel/filter.jpg" in k and "/local/lumico_sentinel/filter.jpg" not in v: errors.append(f"{lang}[{i}] path")
        if re.search(r"\{(?!detail\})", v): errors.append(f"{lang}[{i}] stray brace: {v}")
if errors:
    print("\n".join(errors)); sys.exit(1)

en = build(src, "en")
(INT / "strings.json").write_text(json.dumps(en, ensure_ascii=False, indent=2) + "\n")
out = INT / "translations"
(out / "en.json").write_text(json.dumps(en, ensure_ascii=False, indent=2) + "\n")
for lang in T:
    (out / f"{lang}.json").write_text(json.dumps(build(src, lang), ensure_ascii=False, indent=2) + "\n")
print("languages:", ["en", *sorted(T)], len(T) + 1)
