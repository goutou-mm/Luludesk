#!/usr/bin/env python3
"""Push local commits over the GitHub Git Data API.

The git transport to github.com:443 fails in this environment (the proxy
answers 502 / Empty reply) while api.github.com stays reachable. This walks
the commits between origin/main and HEAD and recreates each one remotely.

Trees are built with base_tree so only the paths a commit actually changed are
uploaded; everything else references the tree already on the remote. Commit
SHAs differ from the local ones because the committer identity is not
reproduced, but content, messages, authors, dates and order are identical.
"""
import base64
import json
import subprocess
import sys
import urllib.error
import urllib.request

OWNER, REPO = "goutou-mm", "Luludesk"
API = f"https://api.github.com/repos/{OWNER}/{REPO}"


def token():
    out = subprocess.run(
        ["git", "credential", "fill"],
        input="protocol=https\nhost=github.com\n\n",
        capture_output=True, text=True, check=True,
    ).stdout
    for line in out.splitlines():
        if line.startswith("password="):
            return line.split("=", 1)[1]
    raise SystemExit("no credential found")


HEADERS = {
    "User-Agent": "Luludesk-Pusher",
    "Accept": "application/vnd.github+json",
    "Authorization": f"Bearer {token()}",
}


def call(method, path, payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    headers = dict(HEADERS)
    if data:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(API + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            body = r.read().decode()
            return json.loads(body) if body else {}
    except urllib.error.HTTPError as e:
        raise SystemExit(f"{method} {path} -> {e.code}: {e.read().decode()[:500]}")


def git(*args, binary=False):
    out = subprocess.run(["git", *args], capture_output=True, check=True).stdout
    return out if binary else out.decode()


blob_cache = {}


def upload_blob(sha):
    if sha in blob_cache:
        return blob_cache[sha]
    data = git("cat-file", "-p", sha, binary=True)
    res = call("POST", "/git/blobs",
               {"content": base64.b64encode(data).decode(), "encoding": "base64"})
    blob_cache[sha] = res["sha"]
    return res["sha"]


def build_tree(base_tree, local_commit):
    """base_tree = the parent commit's remote tree; only changed paths are sent."""
    entries = []
    for line in git("diff-tree", "-r", "--no-commit-id", "--name-status",
                    local_commit).splitlines():
        if not line.strip():
            continue
        status, path = line.split("\t", 1)
        if status.startswith("D"):
            entries.append({"path": path, "mode": "100644", "type": "blob",
                            "sha": None})
            continue
        mode = git("ls-tree", local_commit, "--", path).split()[0]
        blob = git("rev-parse", f"{local_commit}:{path}").strip()
        entries.append({"path": path, "mode": mode, "type": "blob",
                        "sha": upload_blob(blob)})
    return call("POST", "/git/trees",
                {"base_tree": base_tree, "tree": entries})["sha"]


def main():
    remote_base = call("GET", "/git/ref/heads/main")["object"]["sha"]
    base = git("rev-parse", "origin/main").strip()
    if remote_base != base:
        # A previous API push rewrote history, so the local origin/main ref no
        # longer exists locally. Fall back to the last commit whose content is
        # already on the remote and re-push only what follows it.
        print(f"local origin/main {base[:7]} != remote {remote_base[:7]}; "
              f"re-basing onto the remote tip")
        remote_tree = call("GET", f"/git/commits/{remote_base}")["tree"]["sha"]
        base = None
        for local in git("rev-list", "--reverse", "HEAD").split():
            if git("rev-parse", f"{local}^{{tree}}").strip() == remote_tree:
                base = local
                break
        if base is None:
            raise SystemExit("no local commit matches the remote tree; refusing")
    revs = git("rev-list", "--reverse", f"{base}..HEAD").split()

    print(f"base    {base[:7]}")
    print(f"commits {len(revs)}")

    parent = remote_base
    parent_tree = call("GET", f"/git/commits/{remote_base}")["tree"]["sha"]
    for local in revs:
        subject = git("log", "-1", "--format=%s", local).strip()
        body = git("log", "-1", "--format=%b", local).strip()
        author = git("log", "-1", "--format=%an|%ae", local).strip().split("|")
        date = git("log", "-1", "--format=%aI", local).strip()

        tree = build_tree(parent_tree, local)
        message = subject + ("\n\n" + body if body else "")
        new = call("POST", "/git/commits", {
            "message": message,
            "tree": tree,
            "parents": [parent],
            "author": {"name": author[0], "email": author[1], "date": date},
        })["sha"]
        print(f"  {local[:7]} -> {new[:7]}  {subject}")
        parent, parent_tree = new, tree

    call("PATCH", "/git/refs/heads/main", {"sha": parent, "force": False})
    print(f"\nmain -> {parent}")
    print(f"blobs uploaded {len(blob_cache)}")


if __name__ == "__main__":
    main()
