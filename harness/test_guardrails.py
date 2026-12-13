"""Run with python3 harness/test_guardrails.py after installing Gitleaks."""

import os
import shutil
import subprocess
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]


class Guardrails(unittest.TestCase):
    def run_in_repo(self, *args: str, ok: bool = True) -> str:
        result = subprocess.run(
            args,
            cwd=self.repo,
            env=self.env,
            capture_output=True,
            text=True,
            timeout=20,
        )
        output = result.stdout + result.stderr
        self.assertEqual(result.returncode == 0, ok, output)
        return output

    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.repo = Path(temp.name) / "checkout"
        self.repo.mkdir()
        self.env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
        self.env["GIT_CONFIG_GLOBAL"] = os.devnull
        self.run_in_repo("git", "init", "-q")
        self.checks = self.repo / "harness/checks"
        self.checks.mkdir(parents=True)
        shutil.copy2(ROOT / "harness/check", self.repo / "harness")
        for check in (ROOT / "harness/checks").iterdir():
            if check.is_file():
                target = self.checks / check.name
                target.write_text("#!/bin/sh\nexit 0\n")
                target.chmod(0o755)
        shutil.copy2(ROOT / "harness/checks/00-boundaries", self.checks)
        (self.repo / ".local").mkdir()
        shutil.copy2(ROOT / ".local/gitleaks", self.repo / ".local")
        self.run_in_repo("git", "add", "-f", "harness")

    def test_staged_secret_is_redacted_even_after_working_copy_is_fixed(self):
        token = "ghp_" + "aBc1D9xY2" * 4
        path = self.repo / "settings.txt"
        path.write_text(f'api_key = "{token}"\n')
        self.run_in_repo("git", "add", "settings.txt")
        path.write_text("safe\n")
        output = self.run_in_repo("./harness/check", "--pre-commit", ok=False)
        self.assertNotIn(token, output)
        self.assertIn("index: settings.txt:1 (github-pat)", output)
        self.run_in_repo("git", "add", "settings.txt")
        self.run_in_repo("./harness/check", "--pre-commit")

    def test_untracked_credential_only_blocks_full_check(self):
        (self.repo / "new.txt").write_text("api_key = ghp_" + "aBc1D9xY2" * 4)
        self.run_in_repo("./harness/check", "--pre-commit")
        output = self.run_in_repo("./harness/check", ok=False)
        self.assertIn("working tree: new.txt:1", output)

    def test_links(self):
        link = self.repo / "alias"
        link.symlink_to("harness/check")
        self.run_in_repo("./harness/check")
        for dest in ("/tmp", "../outside", "alias", "missing"):
            with self.subTest(dest=dest):
                link.unlink()
                link.symlink_to(dest)
                self.assertIn("symlink: alias", self.run_in_repo("./harness/check", ok=False))

    def test_staged_link_checked_independently(self):
        link = self.repo / "alias"
        link.symlink_to("/tmp")
        self.run_in_repo("git", "add", "alias")
        link.unlink()
        self.assertIn(
            "Absolute symlink", self.run_in_repo("./harness/check", "--pre-commit", ok=False)
        )

    def test_check_integrity(self):
        check = self.checks / "20-style"
        check.chmod(0o644)
        self.assertIn("non-executable", self.run_in_repo("./harness/check", ok=False))
        check.unlink()
        self.assertIn("Missing", self.run_in_repo("./harness/check", ok=False))
        check.symlink_to("10-git")
        self.assertIn("linked", self.run_in_repo("./harness/check", ok=False))

    def test_staged_deletion(self):
        self.run_in_repo("git", "rm", "--cached", "-f", "harness/checks/20-style")
        self.assertIn("20-style", self.run_in_repo("./harness/check", "--pre-commit", ok=False))

    def test_unregistered_check_never_runs(self):
        extra = self.checks / "99-unknown"
        extra.write_text("#!/bin/sh\ntouch unexpected\n")
        extra.chmod(0o755)
        self.assertIn("Unregistered", self.run_in_repo("./harness/check", ok=False))
        self.assertFalse((self.repo / "unexpected").exists())


if __name__ == "__main__":
    unittest.main()
