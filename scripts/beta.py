"""Build standalone beta ZIPs from a clean export of the current commit."""
import hashlib
import json
import os
import subprocess
import tempfile
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

VERSION = "v0.1.0-beta.1"
TARGETS = ("linux-amd64", "darwin-arm64", "windows-amd64")
ROOT = Path(__file__).resolve().parents[1]


def output(*args):
    return subprocess.check_output(args, text=True).strip()


def notices():
    goroot = Path(output("go", "env", "GOROOT"))
    license_path = goroot / "LICENSE"
    if not license_path.exists():
        # Some packaged toolchains ship the Go license only under vendor.
        license_path = goroot / "src/vendor/golang.org/x/net/LICENSE"
    sections = [output("go", "version"), license_path.read_text()]
    template = "{{with .Module}}{{if not .Main}}{{.Path}} {{.Version}} {{.Dir}}{{end}}{{end}}"
    modules = output("go", "list", "-deps", "-f", template, "./cmd/codego")
    for line in sorted(set(modules.splitlines())):
        name, version, directory = line.split(" ", 2)
        sections.extend([f"{name} {version}", (Path(directory) / "LICENSE").read_text()])

    packages = json.loads(Path("web/static/dist/.vite/licenses.json").read_text())
    for package in packages:
        name = package["name"]
        text = package.get("text")
        if name == "fastdom" and not text:
            text = Path("web/node_modules/fastdom/README.md").read_text().partition("## License")[2]
        if not text:
            raise ValueError(f"Missing license for {name}")
        sections.extend([f"{name} {package['version']}", text])
    sections.append(Path("web/node_modules/es-toolkit/NOTICE").read_text())
    sections.append(Path("web/node_modules/tailwindcss/LICENSE").read_text())
    return "\n\n".join(sections).encode()


def package(target, commit, common, destination):
    suffix = ".exe" if target.startswith("windows") else ""
    executable = "codego" + suffix
    binary = Path(f"dist/codego-{target}{suffix}").read_bytes()
    metadata = (f"CodeGo {VERSION}\nPlatform {target}\nCommit {commit}\n"
                f"SHA256 {hashlib.sha256(binary).hexdigest()}  {executable}\n")
    stem = f"codego-{VERSION}-{target}"
    path = destination / (stem + ".zip")
    entries = {**common, executable: binary, "BUILD.txt": metadata.encode()}
    with ZipFile(path, "w") as archive:
        for name, data in sorted(entries.items()):
            entry = ZipInfo(f"{stem}/{name}")
            entry.create_system = 3
            entry.external_attr = (0o100755 if name == executable else 0o100644) << 16
            archive.writestr(entry, data, compress_type=ZIP_DEFLATED)
    return f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}\n"


def main():
    os.chdir(ROOT)
    commit = output("git", "rev-parse", "HEAD")
    subprocess.run(["git", "diff", "--exit-code", "--quiet", commit, "--"], check=True)
    destination = ROOT / "dist" / VERSION
    destination.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        export = Path(temp) / "source.zip"
        subprocess.run(["git", "archive", "--format=zip", "-o", export, commit], check=True)
        with ZipFile(export) as archive:
            archive.extractall(temp)
        os.chdir(temp)
        subprocess.run(["npm", "ci", "--prefix", "web", "--no-audit"], check=True)
        flags = f"-buildvcs=false -ldflags=-X=main.releaseVersion={VERSION}"
        subprocess.run(["make", "release", "RELEASE_FLAGS=" + flags], check=True)

        common = {"README.md": Path("BETA.md").read_bytes(),
                  "THIRD-PARTY-NOTICES.txt": notices()}
        for name in ("docs/mapping-format.md", "docs/ai-prompt.md", "schema/codego.schema.json"):
            common[name] = Path(name).read_bytes()
        for path in Path("examples").glob("*/*"):
            if path.is_file():
                common[str(path)] = path.read_bytes()
        for folder, targets in [(destination, TARGETS[:1]), (destination / "smoke-test", TARGETS[1:])]:
            folder.mkdir(exist_ok=True)
            checksums = [package(t, commit, common, folder) for t in targets]
            (folder / "SHA256SUMS").write_text("".join(checksums))
        os.chdir(ROOT)
    print(f"Packaged {commit} in {destination}")


if __name__ == "__main__":
    main()
