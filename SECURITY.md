# Security

Report vulnerabilities privately through GitHub's "Report a vulnerability" on this repository.

The extension runs Bazel, Docker or `wsl.exe` on your workspace, which executes build files and
the Rattle compiler. Upstream states Rattle is not security audited and its build and test scripts
are for trusted input only, so these commands are disabled in untrusted workspaces. Do not enable
them for code you do not trust. The extension makes no network requests of its own.
