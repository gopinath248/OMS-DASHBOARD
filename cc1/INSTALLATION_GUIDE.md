# Smart CP installation guide

## Requirements

- 64-bit Windows with administrator access.
- A local PostgreSQL 17.10 or later 17.x service listening on `127.0.0.1:5432`, or permission to install PostgreSQL 17.10.
- Network access to the official EDB installer if PostgreSQL must be installed.

The Smart CP installer includes the production Node.js runtime and the Smart CP frontend/backend. The destination computer does not need Node.js, pnpm, npm, or VS Code.

## Install

1. Run `SmartCP_Setup.exe` as an administrator.
2. Enter a product key only if one was provided. The current version does not validate or retain it; see [PRODUCT_KEY_STATUS.md](./PRODUCT_KEY_STATUS.md).
3. If PostgreSQL is missing, the official EDB installer opens. Select PostgreSQL Server and Command Line Tools only, leave pgAdmin and StackBuilder unselected, use port `5432`, and set a PostgreSQL administrator password.
4. Enter the PostgreSQL administrator credentials when Smart CP setup asks.
5. Enter or confirm the dedicated Smart CP database password. If the database does not already contain a Super Admin, setup securely asks for the initial Super Admin credentials. Existing Admin accounts are preserved and are not promoted.
6. Setup verifies database initialization and starts the Smart CP Windows service.
7. Leave “Launch Smart CP” selected to open the app in the default browser.

Smart CP listens only on `127.0.0.1:5000`; it is not exposed to other computers on the network.

## Initial Super Admin

The installer creates the first Super Admin only when `smart_cp` has no existing Super Admin. The username and password are provided to the backend bootstrap process through temporary server-side environment variables, hashed before storage, and removed from the setup process afterward. They are not saved in the Windows service configuration. Re-running setup does not overwrite an existing Super Admin.

For a non-installer deployment, set `SUPER_ADMIN_USERNAME` and `SUPER_ADMIN_PASSWORD` in the backend process environment for its first startup. `SUPER_ADMIN_FULL_NAME` and `SUPER_ADMIN_EMAIL` are optional. The password must be at least 8 characters and contain uppercase and lowercase letters, a number, and a symbol. The bootstrap does nothing if a Super Admin already exists; remove the bootstrap variables from the persistent service configuration after the first successful startup.

## Data locations

- Application binaries: `C:\Program Files\Smart CP`
- Protected settings, logs, backups, and uploads: `C:\ProgramData\Smart CP`
- Service log: `C:\ProgramData\Smart CP\logs\smartcp-service.log`

Database configuration is protected with machine-scope Windows DPAPI. The application uses the `smart_cp_app` database account, not the PostgreSQL administrator account.

## Existing databases and backups

If `smart_cp` already exists, setup creates and verifies a custom-format backup under `C:\ProgramData\Smart CP\backups` before running the idempotent schema initialization. Existing users and rows are not seeded, reset, or replaced.

Optional restore is offered only when creating a new empty database, requires an explicit confirmation, and accepts PostgreSQL custom-format `.dump` or `.backup` files. Setup never restores over an existing `smart_cp` database. See [DATABASE_CONFIGURATION.md](./DATABASE_CONFIGURATION.md).

## Troubleshooting

- PostgreSQL installer signature or download failure: retry with internet access and verify the EDB installer source.
- Port `5432` is busy: identify the service using it before continuing; setup does not install a duplicate database service.
- PostgreSQL credential failure: re-enter the PostgreSQL administrator username/password.
- Smart CP health check failure: inspect the service log and confirm the PostgreSQL service is running.
- App unavailable after setup: run `services.msc`, check **Smart CP**, and open the health endpoint `http://127.0.0.1:5000/api/health`.

For database-specific recovery, see [POSTGRESQL_SETUP.md](./POSTGRESQL_SETUP.md) and [DATABASE_CONFIGURATION.md](./DATABASE_CONFIGURATION.md).
