#!/usr/bin/env python3
"""Grade the mobile skill eval runs.

Each run directory holds outputs/project (a git repo whose last commit is the
starter app). The grader looks only at what the run changed or added, checks
every assertion from eval_metadata.json, and writes grading.json beside outputs/.

  python3 grade.py <iteration-dir>
"""
import json, os, re, subprocess, sys

def node_arch_violations(project, files):
    """Run Bittergourd's own architecture check on the given Kotlin files."""
    script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../catalog/core/bin/lib/checks.mjs")
    code = "import {viewModelViolations} from %s; import {readFileSync} from 'node:fs';" % json.dumps(os.path.abspath(script))
    code += "const out=[]; for (const f of JSON.parse(process.argv[1])) out.push(...viewModelViolations(f, readFileSync(%s + '/' + f, 'utf8'))); console.log(JSON.stringify(out));" % json.dumps(project)
    r = subprocess.run(["node", "--input-type=module", "-e", code, json.dumps(files)], capture_output=True, text=True)
    return json.loads(r.stdout or "[]")

def changed_files(project):
    out = subprocess.run(["git", "status", "--porcelain", "-uall"], cwd=project, capture_output=True, text=True).stdout
    files = []
    for line in out.splitlines():
        path = line[3:].split(" -> ")[-1].strip('"')
        if os.path.isfile(os.path.join(project, path)):
            files.append(path)
    return sorted(files)

def read(project, path):
    try:
        return open(os.path.join(project, path), encoding="utf-8", errors="replace").read()
    except OSError:
        return ""

class Run:
    def __init__(self, project, mobile_root):
        self.p = project
        self.root = mobile_root
        self.files = changed_files(project)
        self.kt = {f: read(project, f) for f in self.files if f.endswith((".kt", ".kts"))}

    def under(self, *parts, tests=None):
        out = {}
        for f, t in self.kt.items():
            rel = f[len(self.root) + 1:] if f.startswith(self.root + "/") else f
            if not any(rel.startswith(p) for p in parts):
                continue
            is_test = "/src/test" in f or "/src/commonTest" in f or "/src/androidTest" in f
            if tests is True and not is_test: continue
            if tests is False and is_test: continue
            out[f] = t
        return out

    def file(self, rel):
        return read(self.p, f"{self.root}/{rel}")

def ok(cond, evidence):
    return bool(cond), evidence

def grep(texts, pattern, flags=0):
    rx = re.compile(pattern, flags)
    return [f for f, t in texts.items() if rx.search(t)]

def strip_comments(t):
    t = re.sub(r"/\*.*?\*/", "", t, flags=re.S)
    return re.sub(r"//[^\n]*", "", t)

# ---------------- per-case checks ----------------

def profile(r):
    settings = r.file("settings.gradle.kts")
    api = r.under("feature/profile-api/")
    impl_main = r.under("feature/profile/", tests=False)
    impl_test = r.under("feature/profile/", tests=True)
    impl_build = r.file("feature/profile/build.gradle.kts")
    vms = {f: t for f, t in impl_main.items() if re.search(r"class \w+ViewModel", t)}
    key_rx = r"(object|class|interface)\s+\w+[^\n{]*:\s*[^\n{]*\bNavKey\b"
    res = []
    res.append(ok(":feature:profile-api" in settings and re.search(r'":feature:profile"', settings), "settings.gradle.kts include lines"))
    keys_api, keys_impl = grep(api, key_rx), grep(impl_main, key_rx)
    res.append(ok(keys_api and not keys_impl, f"NavKey decls in api: {keys_api}; in impl: {keys_impl}"))
    res.append(ok(vms and all("OrbitContainerHost" in t for t in vms.values()) and not grep(vms, r"\bContainerHost<"), f"ViewModels: {list(vms)}"))
    impl_deps = re.findall(r"projects\.(middleware|feature)\.(\w+)", impl_build) + re.findall(r'project\(":(middleware|feature):([\w-]+)"\)', impl_build)
    bad = [d for d in impl_deps if not d[1].lower().endswith("api")]
    res.append(ok("userApi" in impl_build or "user-api" in impl_build, f"impl deps {impl_deps}; impl deps that aren't -api: {bad}") if not bad else ok(False, f"impl depends on implementation modules: {bad}"))
    provider = grep(impl_main, r"NavGraphProvider") and grep(impl_main, r"@IntoSet")
    main = read(r.p, f"{r.root}/app/src/main/kotlin/com/acme/shop/MainActivity.kt")
    res.append(ok(provider and "Profile" not in main, f"provider files: {grep(impl_main, r'NavGraphProvider')}; MainActivity mentions Profile: {'Profile' in main}"))
    uses_new = grep(impl_test, r"testWith(Internal|External)State")
    uses_old = grep(impl_test, r"\.test\(\s*this")
    res.append(ok(uses_new and not uses_old, f"testWith*: {uses_new}; deprecated test(): {uses_old}"))
    res.append(ok(vms and not grep({f: strip_comments(t) for f, t in vms.items()}, r"\bNavigator\b"), f"Navigator in ViewModels: {grep(vms, r'Navigator')}"))
    ui = {f: t for f, t in impl_main.items() if "@Composable" in t}
    res.append(ok(ui and not grep(ui, r"Color\(0x") and grep(ui, r"designsystem"), f"UI files {list(ui)}; hex colours: {grep(ui, r'Color\(0x')}"))
    v = node_arch_violations(r.p, list(vms))
    res.append(ok(vms and not v and grep(vms, r"UseCase"), f"violations: {v}"))
    return res

def kmp_settings(r):
    settings = r.file("settings.gradle.kts")
    api = r.under("feature/settings-api/")
    impl = r.under("feature/settings/")
    impl_main = r.under("feature/settings/", tests=False)
    tests = r.under("feature/settings/", tests=True)
    res = []
    res.append(ok(":feature:settings-api" in settings and re.search(r'":feature:settings"', settings), "settings.gradle.kts include lines"))
    vm_files = [f for f, t in impl_main.items() if re.search(r"class \w+ViewModel", t)]
    screen_files = [f for f, t in impl_main.items() if "@Composable" in t]
    res.append(ok(vm_files and screen_files and all("/commonMain/" in f for f in vm_files + screen_files), f"vm {vm_files}; screens {screen_files}"))
    keys = grep(api, r"@Serializable[\s\S]{0,200}?(object|class|interface)\s+\w+[^\n{]*\bNavKey\b")
    res.append(ok(keys, f"serializable NavKeys in settings-api: {keys}"))
    res.append(ok(grep(impl_main, r"navigation<\s*\w*Settings"), f"navigation<> entries: {grep(impl_main, r'navigation<')}"))
    res.append(ok(grep(impl_main, r"polymorphic\(\s*NavKey::class") and grep(impl_main, r"SerializersModule"), f"SerializersModule files: {grep(impl_main, r'SerializersModule')}"))
    vms = {f: impl_main[f] for f in vm_files}
    res.append(ok(vms and all("OrbitContainerHost" in t for t in vms.values()) and not grep(vms, r"DataStorePreferencesRepository|middleware\.preferences\.(?!api)"), f"vms {vm_files}"))
    res.append(ok(tests and all("/commonTest/" in f for f in tests) and grep(tests, r"testWith(Internal|External)State"), f"tests {list(tests)}"))
    res.append(ok(impl_main and not grep(r.kt, r"@HiltViewModel|@Inject\b|dagger\.|@AndroidEntryPoint"), f"hilt/dagger usages: {grep(r.kt, r'@HiltViewModel|dagger\.')}"))
    app = read(r.p, f"{r.root}/composeApp/src/commonMain/kotlin/com/acme/notes/App.kt")
    m = re.search(r"appModules\s*=\s*listOf\(([^)]*)\)", app)
    res.append(ok(m and re.search(r"settings", m.group(1), re.I), f"appModules: {m.group(1) if m else 'not found'}"))
    v = node_arch_violations(r.p, vm_files)
    res.append(ok(vm_files and not v and grep(vms, r"UseCase"), f"violations: {v}"))
    return res

def cart_tests(r):
    tests = r.under("feature/cart/", tests=True)
    tests.update({f: t for f, t in r.kt.items() if "/src/test" in f or "testFixtures" in f})
    body = "\n".join(tests.values())
    res = []
    res.append(ok(re.search(r"testWith(Internal|External)State", body) and not re.search(r"\.test\(\s*this|expectInitialState", body), "orbit test entry points"))
    test_funs = re.findall(r"@Test\s+fun\s+`?[^(]+`?\(\)\s*=?\s*(\w*)", body)
    res.append(ok(test_funs and all(t == "runTest" for t in test_funs), f"test bodies: {test_funs}"))
    fake = re.search(r"(class|object)\s+\w*Fake\w*[^\n{]*CartRepository|:\s*CartRepository\b", body)
    mock = re.search(r"mockk|Mockito|mock\(", body)
    res.append(ok(fake and not mock, f"fake: {bool(fake)}; mocking: {bool(mock)}"))
    res.append(ok(all(n in body for n in ["onAddClick", "onRemoveClick", "onCheckoutClick"]), "intent names present"))
    res.append(ok("OpenCheckout" in body and re.search(r"empty", body, re.I) and "ShowMessage" in body, "checkout outcomes"))
    res.append(ok(re.search(r"DataResult\.Failure", body) and "ShowMessage" in body, "failure path"))
    res.append(ok("runOnCreate" in body and re.search(r"\.cancel\(\)|cancelAndIgnoreRemainingItems", body), "onCreate tested and the never-ending intent handled"))
    blocks = re.split(r"@Test", body)[1:]
    bad = [b[:80] for b in blocks if "runOnCreate" in b and re.search(r"containerHost\.on(Add|Remove|Checkout)", b)]
    res.append(ok(blocks and not bad, f"{len(blocks)} tests; tests mixing runOnCreate with other intents: {len(bad)}"))
    res.append(ok(re.search(r"CartViewModel\([^)]*UseCase\(", body, re.S), "CartViewModel built from use cases"))
    return res

def design_system(r):
    ds = r.under("core/designsystem/", tests=False)
    atoms = {f: t for f, t in ds.items() if "/atom/" in f}
    mols = {f: t for f, t in ds.items() if "/molecule/" in f}
    button = grep(atoms, r"fun\s+\w*Button\s*\(")
    search = grep(mols, r"fun\s+\w*Search\w*\s*\(")
    res = []
    res.append(ok(button and search, f"button in atom: {button}; search bar in molecule: {search}"))
    btxt = "\n".join(ds[f] for f in button) if button else "\n".join(ds.values())
    res.append(ok(re.search(r"Primary", btxt) and re.search(r"Secondary", btxt), "variants"))
    stxt = "\n".join(ds[f] for f in search) if search else ""
    res.append(ok(re.search(r"\bApp\w*(TextField|Icon)\w*\(", stxt), "search bar uses App* atoms"))
    res.append(ok(ds and not grep(ds, r"Color\(0x"), f"hex colours: {grep(ds, r'Color\(0x')}"))
    funs = []
    head_names = set()
    for f in ds:
        before = subprocess.run(["git", "show", f"HEAD:{f}"], cwd=r.p, capture_output=True, text=True).stdout
        head_names |= set(re.findall(r"fun\s+(\w+)\s*\(", before))
    for f, t in ds.items():
        if not re.search(r"/(atom|molecule|compound)/", f):
            continue                                    # theme, preview helpers and text utilities aren't components
        for m in re.finditer(r"@Composable\s+(?:(internal|private)\s+)?fun\s+(\w+)\s*\(", t):
            name, vis = m.group(2), m.group(1)
            if vis == "private" or name.endswith("Preview") or name in head_names:
                continue
            depth, i = 1, m.end()                       # scan to the matching ')' of the parameter list
            while i < len(t) and depth:
                depth += {"(": 1, ")": -1}.get(t[i], 0); i += 1
            params = t[m.end():i - 1]
            funs.append((name, bool(re.search(r"modifier:\s*Modifier\s*=\s*Modifier", params))))
    res.append(ok(funs and all(h for _, h in funs), f"public composables and modifier param: {funs}"))
    prev = [f for f in list(atoms) + list(mols) if f in button + search]
    res.append(ok(prev and all(re.search(r"@ThemePreviews|UI_MODE_NIGHT_YES|darkTheme\s*=\s*true", ds[f]) for f in prev), f"previews in {prev}"))
    res.append(ok(re.search(r"isNotEmpty\(\)|isNotBlank\(\)|isEmpty\(\)", stxt) and re.search(r"contentDescription\s*=\s*(stringResource|\"|[a-zA-Z])", stxt) and not re.search(r"contentDescription\s*=\s*null[^\n]*[Cc]lear", stxt), "clear button visibility and description"))
    doc = read(r.p, "docs/wiki/design-system.md")
    res.append(ok(doc and re.search(r"[Bb]utton", doc) and re.search(r"[Ss]earch", doc), "docs/wiki/design-system.md"))
    return res

CASES = {
    "android-profile-feature": (profile, "engineering/src/mobile/android"),
    "kmp-settings-theme": (kmp_settings, "engineering/src/mobile"),
    "android-cart-viewmodel-tests": (cart_tests, "engineering/src/mobile/android"),
    "android-design-system-search": (design_system, "engineering/src/mobile/android"),
}

def main(iteration):
    for case, (fn, root) in CASES.items():
        meta = json.load(open(os.path.join(iteration, case, "eval_metadata.json")))
        for cfg in ("with_skill", "without_skill"):
            run_dir = os.path.join(iteration, case, cfg)
            project = (os.path.join(run_dir, "project") if os.path.isdir(os.path.join(run_dir, "project")) else os.path.join(run_dir, "outputs", "project"))
            if not os.path.isdir(project):
                continue
            r = Run(project, root)
            results = fn(r)
            exp = [{"text": t, "passed": p, "evidence": e} for t, (p, e) in zip(meta["assertions"], results)]
            passed = sum(1 for x in exp if x["passed"])
            grading = {
                "expectations": exp,
                "summary": {"passed": passed, "failed": len(exp) - passed, "total": len(exp), "pass_rate": round(passed / len(exp), 3)},
                "changed_files": r.files,
            }
            json.dump(grading, open(os.path.join(run_dir, "grading.json"), "w"), indent=2)
            print(f"{case:32} {cfg:14} {passed}/{len(exp)}")

if __name__ == "__main__":
    main(sys.argv[1])
