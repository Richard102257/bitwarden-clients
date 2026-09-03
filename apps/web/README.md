# Bitwarden Web App

<p align="center">
    <img src="https://raw.githubusercontent.com/bitwarden/brand/main/screenshots/web-vault.png" alt="" width="600" height="358" />
</p>
<p align="center">
    The Bitwarden web project is an Angular application that powers the web vault (https://vault.bitwarden.com/).
</p>
<p align="center">
  <a href="https://github.com/bitwarden/clients/actions/workflows/build-web.yml?query=branch:main" target="_blank">
    <img src="https://github.com/bitwarden/clients/actions/workflows/build-web.yml/badge.svg?branch=main" alt="Github Workflow build on main" />
  </a>
  <a href="https://crowdin.com/project/bitwarden-web" target="_blank">
    <img src="https://d322cqt584bo4o.cloudfront.net/bitwarden-web/localized.svg" alt="Crowdin" />
  </a>
  <a href="https://hub.docker.com/u/bitwarden/" target="_blank">
    <img src="https://img.shields.io/docker/pulls/bitwarden/web.svg" alt="DockerHub" />
  </a>
</p>

## Documentation

Please refer to the [Web vault section](https://contributing.bitwarden.com/getting-started/clients/web-vault/) of the [Contributing Documentation](https://contributing.bitwarden.com/) for build instructions, recommended tooling, code style tips, and lots of other great information to get you started.

## JinVault self-hosted frontend deployment

From the repository root on macOS, the following script builds the self-hosted
frontend, commits and pushes the frontend changes on `master`, and deploys the
static files to the Linux VP server through the `yiqifa` jump host:

```bash
scripts/deploy-jinvault-frontend.sh "feat(web): update frontend"
```

The script deploys only `/opt/jinvault/web-vault`; it does not compile, replace,
or restart the backend and never reads database, admin-token, or SMTP
credentials. See `scripts/deploy-jinvault-frontend.sh --help` for connection
and path overrides.
